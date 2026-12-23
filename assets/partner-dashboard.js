(function () {
  var $ = function (id) { return document.getElementById(id); };
  var slotsFor = (window.DOC_DEFS && window.DOC_DEFS.slotsFor) || function () { return []; };
  var expandSlots = (window.DOC_DEFS && window.DOC_DEFS.expandSlots) || function (d) { return d; };
  var MAX_BYTES = 20 * 1024 * 1024;
  var OK_TYPES = { "application/pdf": 1, "image/jpeg": 1, "image/png": 1, "image/webp": 1, "image/gif": 1 };
  var EXT_TYPES = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

  var me = null;
  var lastOrders = [];
  var myAgreement = null;        // working agreement the admin asked this partner to read and confirm (or the accepted copy)
  var agLater = false;           // "Remind me later" was pressed on this page load
  var myFleet = { company: { documents: [] }, other: { documents: [] }, contract: { documents: [] }, vehicles: [], drivers: [] };
  var PAGE_SIZE = 20;
  var ordersPage = 1;
  var financePage = 1;
  var lastInvoice = null;
  var lastInvoiceDoc = null;
  var trialEnded = false;
  var lastReferrals = { accountId: null, bonusByCurrency: {}, referredPartners: [] };
  var STAGES = [
    { key: "on_the_way" },
    { key: "arrived" },
    { key: "in_car" },
    { key: "dropped_off" },
  ];
  var STAGE_I18N_KEY = {
    on_the_way: "stage_on_the_way", arrived: "stage_arrived",
    in_car: "stage_in_car", dropped_off: "stage_dropped_off",
  };
  function stageLabel(key) { return window.I18N ? I18N.t(STAGE_I18N_KEY[key]) : key; }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function fmtDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso.replace(" ", "T") + "Z");
      return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear() + ", " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    } catch (e) { return iso; }
  }
  function fmtDay(d) {
    if (!d) return "";
    try {
      var dt = new Date(d);
      return pad2(dt.getDate()) + "/" + pad2(dt.getMonth() + 1) + "/" + dt.getFullYear();
    } catch (e) { return d; }
  }
  function copyBtnHtml(value) {
    if (value == null || value === "") return "";
    return '<button type="button" class="copy-btn" data-copy="' + esc(value) + '" title="Copy">' +
      '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="1.5"/><path d="M4.5 12.5V5A1.5 1.5 0 0 1 6 3.5h7"/></svg>' +
      "</button>";
  }
  async function handleCopyClick(btn) {
    var val = btn.getAttribute("data-copy") || "";
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
      } else {
        var ta = document.createElement("textarea");
        ta.value = val; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      }
      var prevHtml = btn.innerHTML;
      btn.classList.add("copied");
      btn.innerHTML = '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 8 14.5 16 5.5"/></svg>';
      setTimeout(function () { btn.classList.remove("copied"); btn.innerHTML = prevHtml; }, 1200);
    } catch (e) { /* clipboard unavailable; ignore */ }
  }
  function typeFor(f) {
    if (OK_TYPES[f.type]) return f.type;
    var m = /\.([a-z0-9]+)$/i.exec(f.name || "");
    return m ? (EXT_TYPES[m[1].toLowerCase()] || null) : null;
  }
  function badge(status) {
    return '<span class="badge badge-' + esc(status) + '">' + esc(status) + "</span>";
  }
  // A completed order that was cancelled shortly before pickup but is still paid.
  function lateCancelTag() {
    return '<span class="badge" style="background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-ink);">' +
      esc(window.I18N ? I18N.t("late_cancel_badge") : "Late cancellation") + "</span>";
  }
  // Orange marker for a special ride (the admin asked for a named driver and vehicle).
  function specialTag(o) {
    return o && o.specialRide ? ' <span class="sp-badge">' + esc(window.I18N ? I18N.t("sp_badge") : "Special ride") + "</span>" : "";
  }
  function orderBadge(o) {
    return o.status === "completed" && o.lateCancel ? lateCancelTag() : badge(o.status);
  }
  // Pickup/dropoff addresses are free-text, so these just hand them to Google
  // Maps as a search / directions query — no geocoding or map embed on our
  // side, just a link out.
  function mapsSearchUrl(address) {
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address || "");
  }
  function mapsRouteUrl(pickup, dropoff) {
    return "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(pickup || "") +
      "&destination=" + encodeURIComponent(dropoff || "");
  }
  function addressLinkHtml(address) {
    if (!address) return "";
    return '<a href="' + esc(mapsSearchUrl(address)) + '" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline;text-decoration-color:var(--line-strong);">' + esc(address) + "</a>";
  }

  async function api(path, opts) {
    var res = await fetch(path, Object.assign({ headers: opts && opts.json ? { "Content-Type": "application/json" } : undefined }, opts || {}));
    if (res.status === 401) { window.location.href = "/login.html"; throw new Error("unauthorized"); }
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) { var err = new Error(data.error || "request_failed"); err.data = data; throw err; }
    return data;
  }

  /* ---------- tabs ----------
     Switching tabs always resets whatever detail view was left open (an open
     order, an open vehicle/driver card) back to that tab's main/list screen,
     and silently re-fetches that tab's data in the background — no visible
     reload or spinner, and it never overwrites a field the user is actively
     typing in (see refreshMeSilently). */
  function resetPanelDetailViews() {
    closeOrderDetail();
    closeVehicleForm();
    closeDriverForm();
    closeInvoiceModal();
  }
  function refreshTabDataSilently(tabKey) {
    if (tabKey === "orders" || tabKey === "finance" || tabKey === "today") loadOrders(true).catch(function () {});
    if (tabKey === "finance") loadInvoice().catch(function () {});
    if (tabKey === "fleet" || tabKey === "company" || tabKey === "contract") loadFleet().catch(function () {});
    if (tabKey === "contract") loadAgreement(false).catch(function () {});
    if (tabKey === "company" || tabKey === "account" || tabKey === "ridepool") refreshMeSilently().catch(function () {});
    if (tabKey === "referrals") loadReferrals().catch(function () {});
    if (tabKey === "pricelist" || tabKey === "orders") loadPriceList().catch(function () {});
  }
  $("mainTabs").querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $("mainTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
      document.querySelectorAll(".panel").forEach(function (p) { p.classList.toggle("active", p.id === "panel-" + tab.getAttribute("data-tab")); });
      resetPanelDetailViews();
      refreshTabDataSilently(tab.getAttribute("data-tab"));
    });
  });

  /* ---------- order sub-tabs (New / Accepted / Completed) ---------- */
  var orderTab = "new";
  $("orderTabs").querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $("orderTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
      orderTab = tab.getAttribute("data-order-tab");
      ordersPage = 1;
      renderOrders(lastOrders);
    });
  });
  $("fDateFrom").addEventListener("change", function () { ordersPage = 1; renderOrders(lastOrders); });
  $("fDateTo").addEventListener("change", function () { ordersPage = 1; renderOrders(lastOrders); });
  $("fSort").addEventListener("change", function () { ordersPage = 1; renderOrders(lastOrders); });

  /* ---------- pagination (shared helper, see assets/paginate.js) ---------- */
  function pagerLabels() {
    return window.I18N
      ? { prevLabel: I18N.t("pager_prev"), nextLabel: I18N.t("pager_next"), pageLabel: I18N.t("pager_label") }
      : { prevLabel: "← Prev", nextLabel: "Next →", pageLabel: "Page {page} of {pages}" };
  }
  function wirePagerContainer(containerId, getPage, setPage, rerender) {
    var el = $(containerId);
    if (!el || el.__wired) return;
    el.__wired = true;
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-pager-prev]")) { setPage(Math.max(1, getPage() - 1)); rerender(); }
      else if (e.target.closest("[data-pager-next]")) { setPage(getPage() + 1); rerender(); }
    });
  }
  wirePagerContainer("ordersPager", function () { return ordersPage; }, function (p) { ordersPage = p; }, function () { renderOrders(lastOrders); });
  wirePagerContainer("financePager", function () { return financePage; }, function (p) { financePage = p; }, function () { renderFinance(lastOrders); });

  /* ---------- account / nav ---------- */
  var acctAirportPicker = null;
  var acctCityCombo = null;
  var acctLastCity = null;

  function fmtShortDate(d) {
    if (!d) return "";
    return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear();
  }
  function renderTrial(startedAt, forceEnded) {
    // Defensive on purpose: this is a secondary display, and must never be
    // able to take down the rest of the account/orders/fleet rendering if
    // something here is missing or unexpected (e.g. mid-rollout of a schema
    // change on the server).
    try {
      if (!window.TrialInfo || !$("trialCard") || !$("trialChip")) return;
      var info = TrialInfo.compute(startedAt, forceEnded);
      // Once the trial has ended, the partner stops seeing this altogether —
      // no "Ended" state lingering on their own dashboard. The admin side
      // still shows it (so the admin can track who's past their trial).
      if (info.state === "not_started" || info.state === "ended") {
        $("trialCard").hidden = true;
        $("trialChip").hidden = true;
        return;
      }
      $("trialCard").hidden = false;
      $("trialDayLabel").textContent = "Day " + info.dayNumber + " / " + TrialInfo.TRIAL_DAYS;
      $("trialBadge").innerHTML = '<span class="badge badge-' + info.state + '">' +
        info.daysLeft + " day" + (info.daysLeft === 1 ? "" : "s") + " left</span>";
      var pct = Math.max(0, Math.min(100, Math.round((info.dayNumber / TrialInfo.TRIAL_DAYS) * 100)));
      var fill = $("trialBarFill");
      fill.style.width = pct + "%";
      fill.className = "trial-bar-fill" + (info.state === "ending" ? " ending" : "");
      $("trialStartDate").textContent = fmtShortDate(info.start);
      $("trialEndDate").textContent = fmtShortDate(info.end);

      $("trialChip").hidden = false;
      $("trialChip").className = "trial-chip" + (info.state === "ending" ? " ending" : "");
      $("trialChip").textContent = "Trial: " + info.daysLeft + "d left";
    } catch (e) { /* never let a trial-display glitch blank the rest of the dashboard */ }
  }

  /* ---------- ride pool ----------
     Visual mock only, for now: locally generated "available" ride requests
     shaped from the partner's own service city/country and covered airports,
     with a live-looking, periodically changing count. Nothing here is a real
     order or comes from the server — the cards are intentionally
     non-interactive (no click handler anywhere on a row), and the trial-lock
     overlay/blur only reflects the partner's trial state: shown while the
     trial is running, removed once it has ended (real trial end, or the
     admin's testing-only simulate-ended override). The cards stay
     non-interactive either way until the real matching/booking logic is built. */
  var RP_HOTEL_WORDS = ["Grand", "Royal", "Central", "Riviera", "Marina", "Plaza", "Palace", "Garden", "Seaside", "Metropol"];
  var RP_PLACE_WORDS = ["Hotel", "Resort", "Suites", "Inn", "Residence"];
  var rpTimer = null;
  var rpCount = 0;
  // The pool always shows the volume partners get once the trial is over, so
  // they can see during the trial what to expect afterwards.
  function rpRollCount() { return rpRandomInt(35, 60); }

  function rpRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function rpRandomInt(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }

  function rpAirportsForMe() {
    var all = (window.AIRPORTS_BY_COUNTRY && me && window.AIRPORTS_BY_COUNTRY[me.country]) || [];
    if (!all.length) return [];
    var codes = (me && me.airports) || [];
    if (!codes.length) return all;
    var picked = all.filter(function (a) { return codes.indexOf(a[0]) !== -1; });
    return picked.length ? picked : all;
  }

  function rpLandmarkName(city) {
    return rpRandom(RP_HOTEL_WORDS) + " " + rpRandom(RP_PLACE_WORDS) + (city ? ", " + city : "");
  }

  // Minimum number of the partner's own completed orders (with a usable price)
  // before we start sampling the pool's prices from their real history — below
  // that, a couple of real values would repeat too obviously, so we fall back
  // to the fixed default range instead.
  var RP_MIN_PRICE_HISTORY = 3;
  var RP_DEFAULT_CURRENCIES = ["EUR", "USD", "GBP"];

  function rpPriceSample() {
    var pool = lastOrders.filter(function (o) {
      var p = parseFloat(o.price);
      return o.status === "completed" && o.price != null && o.price !== "" && !isNaN(p) && p > 0;
    });
    if (pool.length < RP_MIN_PRICE_HISTORY) {
      return { price: rpRandomInt(28, 190), currency: (me && me.country === "CH") ? "CHF" : rpRandom(RP_DEFAULT_CURRENCIES) };
    }
    var sample = rpRandom(pool);
    var base = parseFloat(sample.price);
    var jitter = 0.82 + Math.random() * 0.36; // real price, roughly ±18%
    var price = Math.max(1, Math.round(base * jitter));
    return { price: price, currency: sample.currency || "EUR" };
  }

  function rpGenerateTrip() {
    var airports = rpAirportsForMe();
    var city = (me && me.serviceCity) || (airports[0] && airports[0][2]) || "the city";
    var vehicles = (window.VEHICLE_TYPES && window.VEHICLE_TYPES.length) ? window.VEHICLE_TYPES : ["Sedan"];
    var airport = airports.length ? rpRandom(airports) : null;
    var airportLabel = airport ? (airport[1] + " (" + airport[0] + ")") : "the airport";
    var toAirport = Math.random() < 0.5;
    var from = toAirport ? rpLandmarkName(city) : airportLabel;
    var to = toAirport ? airportLabel : rpLandmarkName(city);
    var d = new Date();
    d.setDate(d.getDate() + rpRandomInt(0, 6));
    var priced = rpPriceSample();
    return {
      from: from, to: to,
      date: fmtDay(d), time: pad2(rpRandomInt(5, 22)) + ":" + rpRandom(["00", "15", "30", "45"]),
      vehicle: rpRandom(vehicles), pax: rpRandomInt(1, 6),
      price: priced.price, currency: priced.currency,
    };
  }

  function rpRowHtml(t) {
    return '<div class="rp-row">' +
      '<div class="rp-row-top">' +
        '<div><span class="rp-pulse-dot"></span><span class="rp-row-route">' + esc(t.from) + " &rarr; " + esc(t.to) + "</span>" +
        '<div class="rp-row-meta">' + esc(t.date) + " &middot; " + esc(t.time) + " &middot; " + esc(t.vehicle) + " &middot; " + t.pax + " pax</div></div>" +
        '<div class="rp-row-price">' + t.price + " " + esc(t.currency) + "</div>" +
      "</div>" +
    "</div>";
  }

  function rpRenderList(n) {
    if (!$("ridePoolList")) return;
    var rows = [];
    for (var i = 0; i < n; i++) rows.push(rpGenerateTrip());
    $("ridePoolList").innerHTML = rows.map(rpRowHtml).join("");
  }

  function rpSetBadge(n) {
    var el = $("ridePoolTabBadge");
    if (!el) return;
    el.textContent = String(n);
    el.classList.add("bump");
    setTimeout(function () { el.classList.remove("bump"); }, 220);
  }

  // Shows/hides the trial-lock overlay and blur on the ride pool list. The
  // cards themselves have no click handler either way — this only controls
  // whether they're legible or hidden behind the "locked during your trial"
  // notice.
  function rpSetUnlocked(unlocked) {
    var wrap = $("ridePoolWrap");
    if (!wrap) return;
    wrap.classList.toggle("unlocked", !!unlocked);
  }

  function initRidePool() {
    if (!$("ridePoolList") || rpTimer) return;
    rpCount = rpRollCount();
    rpRenderList(rpCount);
    rpSetBadge(rpCount);
    rpTimer = setInterval(function () {
      rpCount = rpRollCount();
      rpRenderList(rpCount);
      rpSetBadge(rpCount);
    }, 300000);
  }

  async function loadMe() {
    var data = await api("/api/partner/me");
    me = data.partner;

    if (window.I18N) {
      I18N.setLang(me.language || "en");
      I18N.apply(document);
      I18N.renderLangSwitcher("acctLang", async function (lang) {
        try {
          await api("/api/partner/account-update", { method: "POST", json: true, body: JSON.stringify({ language: lang }) });
          me.language = lang;
        } catch (e) { /* language still applies locally even if the save fails */ }
      });
      renderOrders(lastOrders);
      renderFinance(lastOrders);
    }

    renderTrial(me.trialStartedAt, me.trialSimulateEnded);
    try {
      var rpInfo = window.TrialInfo ? TrialInfo.compute(me.trialStartedAt, me.trialSimulateEnded) : { state: "not_started" };
      rpSetUnlocked(rpInfo.state === "ended");
    } catch (e) { /* never let this block the rest of loadMe */ }
    initRidePool();

    $("whoCompany").textContent = me.companyName;
    $("acctId").textContent = me.accountId || "—";
    $("acctEmail").textContent = me.email;
    $("acctCompany").textContent = me.companyName;
    $("acctCountry").textContent = me.countryName || me.country;
    if ($("coCompanyName")) $("coCompanyName").value = me.companyName || "";
    if ($("whoAvatar")) $("whoAvatar").textContent = (me.companyName || "?").trim().charAt(0).toUpperCase() || "?";
    if ($("whoCompanyFoot")) $("whoCompanyFoot").textContent = me.companyName;
    $("acctStatus").innerHTML = badge(me.status);
    $("acctSince").textContent = fmtDate(me.createdAt);
    $("pendingBanner").hidden = me.status === "active";

    $("acctPhone").value = me.phone || "";
    acctLastCity = me.serviceCity || null;

    if (document.activeElement !== $("payHolder")) $("payHolder").value = me.payAccountHolder || "";
    if (document.activeElement !== $("payBank")) $("payBank").value = me.payBankName || "";
    if (document.activeElement !== $("payAccount")) $("payAccount").value = me.payAccountNumber || "";
    if (document.activeElement !== $("paySwift")) $("paySwift").value = me.paySwift || "";
    if (document.activeElement !== $("payCurrency")) $("payCurrency").value = me.payCurrency || "";
    updateDocAlerts();
    renderInvoiceCard();

    if (window.AirportPicker && $("acctAirports")) {
      acctAirportPicker = window.AirportPicker.create($("acctAirports"), {
        country: me.country,
        city: acctLastCity,
        selected: me.airports || [],
      });
    }
    if (window.Combobox && $("acctCityCombo")) {
      var cities = window.citiesForCountry ? window.citiesForCountry(me.country) : [];
      acctCityCombo = window.Combobox.create($("acctCityCombo"), {
        items: cities.map(function (c) { return [c, c]; }),
        placeholder: "Start typing a city…",
        allowFreeText: true,
        value: acctLastCity,
        onChange: function (city) {
          // The initial value we just passed in also fires this — ignore that
          // "no-op" sync so we don't wipe out the airports we just loaded.
          if (city === acctLastCity) return;
          acctLastCity = city;
          if (acctAirportPicker) acctAirportPicker.setCity(city || null);
        },
      });
    }
  }

  // Lightweight background refresh used when switching to the Company/Account
  // tabs: re-reads /api/partner/me and updates the display-only bits (status,
  // trial chip, pending banner) plus company name/phone, but skips any field
  // the user is actively typing in right now, and never touches the airport
  // picker / city combobox (those aren't live-shared data, and rebuilding them
  // mid-edit would wipe out an in-progress selection).
  async function refreshMeSilently() {
    var data = await api("/api/partner/me");
    var fresh = data.partner;
    if (!fresh || !me) return;

    me.status = fresh.status;
    me.trialStartedAt = fresh.trialStartedAt;
    me.trialSimulateEnded = fresh.trialSimulateEnded;
    renderTrial(me.trialStartedAt, me.trialSimulateEnded);
    try {
      var rpInfo = window.TrialInfo ? TrialInfo.compute(me.trialStartedAt, me.trialSimulateEnded) : { state: "not_started" };
      rpSetUnlocked(rpInfo.state === "ended");
    } catch (e) { /* never let this block the rest of refreshMeSilently */ }
    $("acctStatus").innerHTML = badge(fresh.status);
    $("pendingBanner").hidden = fresh.status === "active";

    if (document.activeElement !== $("coCompanyName")) {
      me.companyName = fresh.companyName;
      if ($("coCompanyName")) $("coCompanyName").value = fresh.companyName || "";
      $("whoCompany").textContent = fresh.companyName;
      $("acctCompany").textContent = fresh.companyName;
      if ($("whoCompanyFoot")) $("whoCompanyFoot").textContent = fresh.companyName;
      if ($("whoAvatar")) $("whoAvatar").textContent = (fresh.companyName || "?").trim().charAt(0).toUpperCase() || "?";
    }
    if (document.activeElement !== $("acctPhone")) {
      me.phone = fresh.phone;
      $("acctPhone").value = fresh.phone || "";
    }
  }

  $("logoutBtn").addEventListener("click", async function () {
    try { await fetch("/api/logout", { method: "POST" }); } catch (e) {}
    window.location.href = "/login.html";
  });

  $("acctSaveBtn").addEventListener("click", async function () {
    var phone = $("acctPhone").value.trim();
    var statusEl = $("acctStatus2");
    if (!phone) {
      statusEl.textContent = "Enter a contact phone number.";
      statusEl.className = "status err";
      return;
    }
    $("acctSaveBtn").disabled = true;
    statusEl.textContent = "";
    statusEl.className = "status";
    try {
      var airports = acctAirportPicker ? acctAirportPicker.getSelected() : (me.airports || []);
      var serviceCity = acctCityCombo ? (acctCityCombo.getValue() || "") : (me.serviceCity || "");
      await api("/api/partner/account-update", { method: "POST", json: true, body: JSON.stringify({ phone: phone, airports: airports, serviceCity: serviceCity }) });
      me.phone = phone;
      me.airports = airports;
      me.serviceCity = serviceCity;
      acctLastCity = serviceCity || null;
      statusEl.textContent = "Saved.";
      statusEl.className = "status ok";
    } catch (e) {
      statusEl.textContent = "Something went wrong. Please try again.";
      statusEl.className = "status err";
    } finally {
      $("acctSaveBtn").disabled = false;
    }
  });

  $("paySaveBtn").addEventListener("click", async function () {
    var statusEl = $("payStatus");
    var payload = {
      payAccountHolder: $("payHolder").value.trim(),
      payBankName: $("payBank").value.trim(),
      payAccountNumber: $("payAccount").value.trim(),
      paySwift: $("paySwift").value.trim(),
      payCurrency: $("payCurrency").value.trim(),
    };
    this.disabled = true;
    statusEl.textContent = "";
    statusEl.className = "status";
    try {
      await api("/api/partner/billing-update", { method: "POST", json: true, body: JSON.stringify(payload) });
      Object.assign(me, payload);
      updateDocAlerts();
      renderInvoiceCard();
      statusEl.textContent = window.I18N ? I18N.t("saved_label") : "Saved.";
      statusEl.className = "status ok";
    } catch (e) {
      statusEl.textContent = "Something went wrong. Please try again.";
      statusEl.className = "status err";
    } finally {
      this.disabled = false;
    }
  });

  $("coSaveBtn").addEventListener("click", async function () {
    var name = $("coCompanyName").value.trim();
    var statusEl = $("coStatus");
    if (!name) {
      statusEl.textContent = "Enter a company name.";
      statusEl.className = "status err";
      return;
    }
    $("coSaveBtn").disabled = true;
    statusEl.textContent = "";
    statusEl.className = "status";
    try {
      await api("/api/partner/account-update", { method: "POST", json: true, body: JSON.stringify({ companyName: name }) });
      me.companyName = name;
      $("whoCompany").textContent = name;
      $("acctCompany").textContent = name;
      statusEl.textContent = "Saved.";
      statusEl.className = "status ok";
    } catch (e) {
      statusEl.textContent = "Something went wrong. Please try again.";
      statusEl.className = "status err";
    } finally {
      $("coSaveBtn").disabled = false;
    }
  });

  /* ---------- orders ---------- */
  var lastClosedCount = 0;
  async function loadOrders(silent) {
    if (!silent) {
      $("ordersStatus").textContent = "Loading…";
      $("ordersStatus").className = "status";
    }
    try {
      var data = await api("/api/partner/orders");
      lastOrders = data.orders || [];
      lastClosedCount = data.declinedCount || 0;
      renderOrders(lastOrders);
      renderFinance(lastOrders);
      renderToday(lastOrders);
    } catch (e) {
      if (silent) return;
      $("ordersStatus").textContent = "Could not load orders.";
      $("ordersStatus").className = "status err";
    }
  }
  var STATUS_FOR_TAB = { new: "offered", accepted: "accepted", completed: "completed" };
  var EMPTY_MESSAGE_KEY = { new: "empty_new", accepted: "empty_accepted", completed: "empty_completed" };
  function emptyMessage(tab) { return window.I18N ? I18N.t(EMPTY_MESSAGE_KEY[tab]) : ""; }

  function updateTabCounts(allOrders) {
    var newCount = allOrders.filter(function (o) { return o.status === "offered"; }).length;
    var acceptedCount = allOrders.filter(function (o) { return o.status === "accepted"; }).length;
    var completedCount = allOrders.filter(function (o) { return o.status === "completed"; }).length;
    $("countNew").textContent = newCount || "";
    $("countAccepted").textContent = acceptedCount || "";
    if ($("countCompleted")) $("countCompleted").textContent = completedCount || "";
    if ($("statNew")) $("statNew").textContent = newCount;
    if ($("statAccepted")) $("statAccepted").textContent = acceptedCount;
    if ($("statCompleted")) $("statCompleted").textContent = completedCount;
    if ($("statClosed")) $("statClosed").textContent = lastClosedCount;
  }

  // Until the trial is over an order can't be declined; the partner asks for a change instead.
  function inTrial() {
    if (!me || !window.TrialInfo) return false;
    // Applies from the very first order (trial not started yet) until the trial has ended.
    return TrialInfo.compute(me.trialStartedAt, me.trialSimulateEnded).state !== "ended";
  }
  function declineBtnHtml(o) {
    return inTrial()
      ? '<button type="button" class="minibtn decline" data-request-change="' + o.id + '" data-currency="' + esc(o.currency || "") + '">' + esc(I18N.t("rq_btn")) + "</button>"
      : '<button type="button" class="minibtn decline" data-decline="' + o.id + '">' + esc(I18N.t("btn_decline")) + "</button>";
  }
  var rqOrderId = null, rqDone = false;
  // The form has a "what" select; the price box or the comment box shows under it.
  function rqSync() {
    var w = $("rqWhat").value;
    $("rqPriceRow").style.display = w === "price" ? "" : "none";
    $("rqCommentRow").style.display = w === "details" ? "" : "none";
  }
  function rqShowForm(show) {
    $("rqModal").querySelector(".rq-intro").style.display = show ? "" : "none";
    $("rqWhat").closest(".rq-field").style.display = show ? "" : "none";
    if (show) rqSync(); else { $("rqPriceRow").style.display = "none"; $("rqCommentRow").style.display = "none"; }
    $("rqSend").style.display = show ? "" : "none";
  }
  function openRequestModal(id, currency) {
    rqOrderId = id; rqDone = false;
    $("rqWhat").value = ""; $("rqPrice").value = ""; $("rqComment").value = "";
    $("rqCur").value = currency || "";
    $("rqStatus").textContent = ""; $("rqStatus").className = "status";
    $("rqSend").disabled = false;
    $("rqCancel").textContent = I18N.t("rq_cancel");
    rqShowForm(true);
    $("rqModal").hidden = false;
  }
  function closeRequestModal() {
    var wasDone = rqDone;
    $("rqModal").hidden = true; rqOrderId = null; rqDone = false;
    if (wasDone) { closeOrderDetail(); loadOrders(); }
  }
  if ($("rqModal")) {
    $("rqCloseX").addEventListener("click", closeRequestModal);
    $("rqCancel").addEventListener("click", closeRequestModal);
    $("rqWhat").addEventListener("change", function () { $("rqStatus").textContent = ""; $("rqStatus").className = "status"; rqSync(); });
    ["rqPrice", "rqComment"].forEach(function (id) {
      $(id).addEventListener("input", function () { if (!rqDone) { $("rqStatus").textContent = ""; $("rqStatus").className = "status"; } });
    });
    $("rqSend").addEventListener("click", async function () {
      var what = $("rqWhat").value, comment = $("rqComment").value.trim();
      var price = $("rqPrice").value.trim().replace(",", ".");
      var bad = !what || (what === "price" && !/^\d+(\.\d{1,2})?$/.test(price)) || (what === "details" && !comment);
      if (bad) {
        $("rqStatus").textContent = I18N.t("rq_need"); $("rqStatus").className = "status err"; return;
      }
      $("rqSend").disabled = true;
      try {
        await api("/api/partner/order-request", { method: "POST", json: true, body: JSON.stringify(what === "price" ? { id: rqOrderId, what: what, price: price } : { id: rqOrderId, what: what, comment: comment }) });
        rqDone = true;
        rqShowForm(false);
        $("rqStatus").textContent = I18N.t("rq_sent"); $("rqStatus").className = "status ok rq-done";
        $("rqCancel").textContent = I18N.t("rq_ok");
      } catch (err) {
        $("rqSend").disabled = false;
        $("rqStatus").textContent = I18N.t("rq_err"); $("rqStatus").className = "status err";
      }
    });
  }
  document.addEventListener("click", function (e) {
    var rq = e.target.closest ? e.target.closest("[data-request-change]") : null;
    if (rq) { e.stopPropagation(); openRequestModal(Number(rq.getAttribute("data-request-change")), rq.getAttribute("data-currency")); }
  });

  // Shared by the Orders table and the Today table — same row shape either
  // way, just with the Date column dropped on Today (every row there is
  // already today by definition).
  function orderActionHtml(o) {
    var stageObj = o.status === "accepted" && o.tripStage ? STAGES.filter(function (s) { return s.key === o.tripStage; })[0] : null;
    // A special ride cannot be accepted from the list: the partner first opens it and chooses a driver and a vehicle.
    return o.status === "offered"
      ? '<div style="display:flex;gap:8px;">' +
        (o.specialRide
          ? '<button type="button" class="minibtn sp-choose" data-order-open="' + o.id + '">' + esc(I18N.t("sp_choose_btn")) + '</button>'
          : '<button type="button" class="minibtn accept" data-accept="' + o.id + '">' + esc(I18N.t("btn_accept")) + '</button>') +
        declineBtnHtml(o) +
        "</div>"
      : (stageObj ? '<span class="badge badge-accepted">' + esc(stageLabel(stageObj.key)) + "</span>" : orderBadge(o));
  }
  function orderRowHtml(o, showDate) {
    return '<tr class="data-row' + (o.specialRide ? " sp-row" : "") + '" data-order-open="' + o.id + '">' +
      '<td class="col-main">' + (o.orderNumber ? "#" + esc(o.orderNumber) : "#" + o.id) + specialTag(o) + "</td>" +
      "<td>" + esc(o.pickup) + "</td>" +
      "<td>" + esc(o.dropoff) + "</td>" +
      (showDate ? "<td>" + esc(fmtDay(o.orderDate)) + "</td>" : "") +
      "<td>" + esc(o.orderTime || "—") + "</td>" +
      "<td>" + esc(o.vehicleType || "—") + "</td>" +
      "<td>" + (o.price ? esc(o.price) + " " + esc(o.currency || "") : "—") + "</td>" +
      "<td>" + orderActionHtml(o) + "</td>" +
      "</tr>";
  }
  // Order-number / pickup / dropoff substring search, shared by Orders.
  function matchesSearch(o, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return (o.orderNumber && String(o.orderNumber).toLowerCase().indexOf(q) !== -1) ||
      (o.pickup && o.pickup.toLowerCase().indexOf(q) !== -1) ||
      (o.dropoff && o.dropoff.toLowerCase().indexOf(q) !== -1);
  }
  function handleOrderListClick(e) {
    var acc = e.target.closest("[data-accept]");
    var dec = e.target.closest("[data-decline]");
    if (acc || dec) {
      e.stopPropagation();
      var id = (acc || dec).getAttribute(acc ? "data-accept" : "data-decline");
      var btn = acc || dec;
      btn.disabled = true;
      (async function () {
        try {
          await api("/api/partner/respond", { method: "POST", json: true, body: JSON.stringify({ id: Number(id), action: acc ? "accept" : "decline" }) });
          loadOrders();
        } catch (err) {
          btn.disabled = false;
          $("ordersStatus").textContent = "Could not update the order. Try again.";
          $("ordersStatus").className = "status err";
        }
      })();
      return;
    }
    var rqb = e.target.closest("[data-request-change]");
    if (rqb) { e.stopPropagation(); openRequestModal(Number(rqb.getAttribute("data-request-change")), rqb.getAttribute("data-currency"));  return; }
    var open = e.target.closest("[data-order-open]");
    if (open) openOrderDetail(Number(open.getAttribute("data-order-open")));
  }

  function renderOrders(allOrders) {
    updateTabCounts(allOrders);
    var wantStatus = STATUS_FOR_TAB[orderTab];
    var orders = allOrders.filter(function (o) { return o.status === wantStatus; });

    var q = $("fSearch") ? $("fSearch").value.trim() : "";
    if (q) orders = orders.filter(function (o) { return matchesSearch(o, q); });

    var from = $("fDateFrom").value, to = $("fDateTo").value;
    if (from) orders = orders.filter(function (o) { return o.orderDate >= from; });
    if (to) orders = orders.filter(function (o) { return o.orderDate <= to; });

    var dir = $("fSort").value === "desc" ? -1 : 1;
    orders = orders.slice().sort(function (a, b) {
      var ka = (a.orderDate || "") + " " + (a.orderTime || "");
      var kb = (b.orderDate || "") + " " + (b.orderTime || "");
      return ka < kb ? -dir : ka > kb ? dir : 0;
    });

    $("ordersStatus").className = "status";
    if (!orders.length) {
      $("ordersStatus").textContent = "";
      $("ordersList").innerHTML = '<tr><td colspan="8" class="empty-cell">' + esc(q ? "" : emptyMessage(orderTab)) + "</td></tr>";
      $("ordersPager").innerHTML = "";
      return;
    }
    $("ordersStatus").textContent = "";
    var pageResult = window.Paginate ? Paginate.slice(orders, ordersPage, PAGE_SIZE) : { page: 1, pages: 1, items: orders };
    ordersPage = pageResult.page;
    $("ordersPager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages, pagerLabels()) : "";
    orders = pageResult.items;
    $("ordersList").innerHTML = orders.map(function (o) { return orderRowHtml(o, true); }).join("");
  }
  $("ordersList").addEventListener("click", handleOrderListClick);
  if ($("fSearch")) $("fSearch").addEventListener("input", function () { ordersPage = 1; renderOrders(lastOrders); });

  /* ---------- today ----------
     Same orders already loaded for "Your Orders", pre-filtered to today's
     date and sorted by pickup time — no separate backend call. */
  function todayDateStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function renderToday(allOrders) {
    var el = $("todayList");
    if (!el) return;
    var today = todayDateStr();
    var orders = (allOrders || []).filter(function (o) { return o.orderDate === today; });
    orders = orders.slice().sort(function (a, b) {
      return (a.orderTime || "") < (b.orderTime || "") ? -1 : (a.orderTime || "") > (b.orderTime || "") ? 1 : 0;
    });
    if (!orders.length) {
      el.innerHTML = '<tr><td colspan="7" class="empty-cell">' + esc(window.I18N ? I18N.t("today_empty") : "No trips scheduled for today.") + "</td></tr>";
      return;
    }
    el.innerHTML = orders.map(function (o) { return orderRowHtml(o, false); }).join("");
  }
  if ($("todayList")) $("todayList").addEventListener("click", handleOrderListClick);

  /* ---------- finance ----------
     CSV export and print were removed from the partner's Finance tab once
     real invoice generation shipped (the admin's Finance tab keeps both). */
  var lastFinanceOrders = [];
  function bonusLabel(byCurrency) {
    var parts = Object.keys(byCurrency || {}).sort().map(function (cur) {
      return byCurrency[cur].toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " + cur;
    });
    return parts.length ? parts.join(" + ") : "0";
  }
  function renderFinance(allOrders) {
    var orders = (allOrders || []).filter(function (o) { return o.status === "completed"; });
    var from = $("finDateFrom").value, to = $("finDateTo").value;
    if (from) orders = orders.filter(function (o) { return o.orderDate >= from; });
    if (to) orders = orders.filter(function (o) { return o.orderDate <= to; });
    orders = orders.slice().sort(function (a, b) {
      var ka = (a.orderDate || "") + " " + (a.orderTime || "");
      var kb = (b.orderDate || "") + " " + (b.orderTime || "");
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
    lastFinanceOrders = orders;

    var totals = {};
    var noShowCount = 0;
    orders.forEach(function (o) {
      if (o.price) {
        var cur = o.currency || "—";
        totals[cur] = (totals[cur] || 0) + Number(o.price);
      }
      if (o.noShowReviewStatus === "confirmed") noShowCount++;
    });

    var cards = '<div class="card stat-card"><div class="stat-label">' +
      esc(window.I18N ? I18N.t("stat_completed") : "Completed") + '</div><div class="stat-value mono">' + orders.length + "</div></div>";
    Object.keys(totals).sort().forEach(function (cur) {
      cards += '<div class="card stat-card"><div class="stat-label">' + esc(cur) + '</div><div class="stat-value mono">' +
        totals[cur].toLocaleString(undefined, { maximumFractionDigits: 2 }) + "</div></div>";
    });
    cards += '<div class="card stat-card"><div class="stat-label">' +
      esc(window.I18N ? I18N.t("fin_stat_noshows") : "No-shows (confirmed)") + '</div><div class="stat-value mono">' + noShowCount + "</div></div>";
    if (lastReferrals.referredPartners.length) {
      cards += '<div class="card stat-card"><div class="stat-label">' +
        esc(window.I18N ? I18N.t("fin_stat_referral_bonus") : "Referral bonus") + '</div><div class="stat-value mono">' +
        esc(bonusLabel(lastReferrals.bonusByCurrency)) + "</div></div>";
    }
    $("finStatGrid").innerHTML = cards;

    if (!orders.length) {
      $("financeList").innerHTML = '<tr><td colspan="4" class="empty-cell">' + esc(emptyMessage("completed")) + "</td></tr>";
      $("financePager").innerHTML = "";
      return;
    }
    var pageResult = window.Paginate ? Paginate.slice(orders, financePage, PAGE_SIZE) : { page: 1, pages: 1, items: orders };
    financePage = pageResult.page;
    $("financePager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages, pagerLabels()) : "";
    var pageOrders = pageResult.items;
    $("financeList").innerHTML = pageOrders.map(function (o) {
      var tag = o.noShowReviewStatus === "confirmed"
        ? ' <span class="badge" style="background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-ink);">no-show</span>'
        : "";
      if (o.lateCancel) tag += " " + lateCancelTag();
      return "<tr>" +
        '<td class="col-main">' + (o.orderNumber ? "#" + esc(o.orderNumber) : "#" + o.id) + "</td>" +
        "<td>" + esc(fmtDay(o.orderDate)) + "</td>" +
        "<td>" + esc(o.pickup) + " → " + esc(o.dropoff) + tag + "</td>" +
        "<td>" + (o.price ? esc(o.price) + " " + esc(o.currency || "") : "—") + "</td>" +
        "</tr>";
    }).join("");
  }
  $("finDateFrom").addEventListener("change", function () { financePage = 1; renderFinance(lastOrders); });
  $("finDateTo").addEventListener("change", function () { financePage = 1; renderFinance(lastOrders); });

  /* ---------- invoice ----------
     The Finance screen only ever shows a compact card (status badge +
     invoice number + a Generate/View button) — the full invoice document
     only appears inside the modal overlay, opened by that button. Line
     items are never stored server-side; they're computed here from the
     partner's own already-loaded completed orders inside the invoice's
     [periodStart, periodEnd] window — same philosophy as Finance/Ride-Pool
     elsewhere on this dashboard. */
  function invStatusLabel(status) {
    var key = "invoice_status_" + status;
    return window.I18N ? I18N.t(key) : status;
  }
  function renderInvoiceCard() {
    var el = $("invoiceCard");
    if (!el) return;
    el.hidden = false;
    if (!trialEnded) {
      el.innerHTML =
        '<div class="invoice-card-left"><span class="badge badge-generated">' + esc(window.I18N ? I18N.t("invoice_during_trial") : "During trial") + "</span></div>" +
        '<div><button type="button" class="minibtn" disabled>' + esc(window.I18N ? I18N.t("btn_generate_invoice") : "Generate Invoice") + "</button>" +
        '<div class="invoice-card-note">' + esc(window.I18N ? I18N.t("invoice_note_trial") : "Available once your trial period ends.") + "</div></div>";
      return;
    }
    if (!lastInvoice) {
      // Payment details are required before an invoice can be generated
      // (same rule the server enforces in /api/partner/invoice's "generate"
      // action) — the button stays disabled here rather than letting the
      // partner click it just to hit that error.
      var missingPay = paymentDetailsMissing();
      el.innerHTML =
        '<div class="invoice-card-left"><span class="badge badge-generated">' + esc(window.I18N ? I18N.t("invoice_trial_ended") : "Trial ended") + "</span></div>" +
        '<div><button type="button" class="minibtn good" id="invoiceGenerateBtn"' + (missingPay ? " disabled" : "") + '>' + esc(window.I18N ? I18N.t("btn_generate_invoice") : "Generate Invoice") + "</button>" +
        (missingPay ? '<div class="invoice-card-note">' + esc(window.I18N ? I18N.t("invoice_note_needs_details") : "Needs your payment details saved first, under Account.") + "</div>" : "") +
        '<p class="status" id="invoiceCardStatus"></p></div>';
      var genBtn = $("invoiceGenerateBtn");
      if (genBtn && !missingPay) genBtn.addEventListener("click", generateInvoice);
      return;
    }
    el.innerHTML =
      '<div class="invoice-card-left"><span class="badge inv-st-' + esc(lastInvoice.status) + '">' + esc(invStatusLabel(lastInvoice.status)) + '</span>' +
      '<span class="invoice-card-num">' + esc(lastInvoice.invoiceNumber || "") + "</span></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="minibtn" id="invoiceViewBtn">' + esc(window.I18N ? I18N.t("btn_view_invoice") : "View Invoice") + "</button>" +
        '<button type="button" class="minibtn good" id="invoicePdfBtn">' + esc(window.I18N ? I18N.t("btn_download_pdf") : "Download PDF") + "</button>" +
      "</div>";
    var viewBtn = $("invoiceViewBtn");
    if (viewBtn) viewBtn.addEventListener("click", function () { openInvoiceModal(); });
    var pdfBtn = $("invoicePdfBtn");
    if (pdfBtn) pdfBtn.addEventListener("click", function () { invoicePdf("download", pdfBtn); });
  }

  async function loadInvoice() {
    try {
      var data = await api("/api/partner/invoice");
      trialEnded = !!data.trialEnded;
      lastInvoice = data.invoice || null;
      lastInvoiceDoc = data.doc || null;
      renderInvoiceCard();
    } catch (e) { /* non-critical secondary panel */ }
  }

  async function generateInvoice() {
    var btn = $("invoiceGenerateBtn");
    var statusEl = $("invoiceCardStatus");
    if (btn) btn.disabled = true;
    if (statusEl) { statusEl.textContent = ""; statusEl.className = "status"; }
    try {
      var data = await api("/api/partner/invoice", { method: "POST", json: true, body: JSON.stringify({ action: "generate" }) });
      lastInvoice = data.invoice;
      lastInvoiceDoc = data.doc || null;
      renderInvoiceCard();
      openInvoiceModal();
    } catch (e) {
      var key = e && e.data && e.data.error === "missing_payment_details" ? "invoice_err_missing_payment"
        : "invoice_err_generic";
      if (statusEl) {
        statusEl.textContent = window.I18N ? I18N.t(key) : "Could not generate the invoice.";
        statusEl.className = "status err";
      }
      if (btn) btn.disabled = false;
    }
  }

  var INV_STEPS = ["generated", "accepted", "processing", "paid"];
  function invStepsHtml(status) {
    var cur = Math.max(0, INV_STEPS.indexOf(status));
    return '<div class="inv-steps">' + INV_STEPS.map(function (st, i) {
      return '<div class="inv-step' + (i < cur ? " done" : i === cur ? " now" : "") + '">' + esc(invStatusLabel(st)) + "</div>";
    }).join("") + "</div>";
  }

  function invoiceLineItemsHtml() {
    var doc = lastInvoiceDoc;
    if (!doc) return "";
    var trips = doc.trips || [];
    var totals = {};
    var rows = trips.map(function (t) {
      var cur = t.currency || "";
      if (t.price != null) totals[cur] = (totals[cur] || 0) + Number(t.price);
      return "<tr><td>" + esc(fmtDay(t.date)) + "</td><td>" + esc(t.pickup) + " → " + esc(t.dropoff) + (t.lateCancel ? " " + lateCancelTag() : "") + "</td><td>" +
        esc(t.vehicle || "—") + '</td><td class="num">' + (t.price != null ? esc(Number(t.price).toFixed(2)) + " " + esc(cur) : "—") + "</td></tr>";
    }).join("");
    var totalLabel = Object.keys(totals).sort().map(function (cur) {
      return totals[cur].toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + cur;
    }).join(" + ") || "—";

    return '<table class="invoice-table"><thead><tr><th>' +
      esc(window.I18N ? I18N.t("th_date") : "Date") + "</th><th>" + esc(window.I18N ? I18N.t("invoice_th_trip") : "Trip") + "</th><th>" +
      esc(window.I18N ? I18N.t("th_vehicle") : "Vehicle") + '</th><th class="num">' + esc(window.I18N ? I18N.t("invoice_th_amount") : "Amount") + "</th></tr></thead><tbody>" +
      (rows || '<tr><td colspan="4" class="empty-cell">' + esc(window.I18N ? I18N.t("invoice_no_trips") : "No completed trips in this period.") + "</td></tr>") +
      '<tr class="invoice-total-row"><td colspan="3">' + esc(window.I18N ? I18N.t("invoice_total") : "Total") + '</td><td class="num">' + esc(totalLabel) + "</td></tr>" +
      "</tbody></table>";
  }

  function openInvoiceModal() {
    if (!lastInvoice) return;
    var inv = lastInvoice, doc = lastInvoiceDoc || {}, iss = doc.issuer || {}, sup = doc.supplier || {};
    var issLines = (iss.lines || []).map(function (l) { return '<div class="invoice-party-line">' + esc(l) + "</div>"; }).join("");
    var supLines = [sup.accountId ? (window.I18N ? I18N.t("invoice_party_account") : "Partner account") + " · " + sup.accountId : "", sup.location, sup.email, sup.phone]
      .filter(Boolean).map(function (l) { return '<div class="invoice-party-line">' + esc(l) + "</div>"; }).join("");
    var body =
      '<div class="invoice-head">' +
        '<div><div class="invoice-issuer-name" style="color:' + esc(iss.brand || "inherit") + ';">' + esc(iss.name || inv.billingCompany || "") + "</div></div>" +
        '<div><div class="invoice-title">' + esc(window.I18N ? I18N.t("invoice_modal_title") : "Invoice") + '</div>' +
        '<div class="invoice-meta">' +
          "<div>" + esc(window.I18N ? I18N.t("invoice_status_label") : "Status") + ' <span class="badge inv-st-' + esc(inv.status) + '">' + esc(invStatusLabel(inv.status)) + "</span></div>" +
          "<div>" + esc(window.I18N ? I18N.t("invoice_no_label") : "No.") + " <b>" + esc(inv.invoiceNumber || "") + "</b></div>" +
          "<div>" + esc(window.I18N ? I18N.t("invoice_issued_label") : "Issued") + " <b>" + esc(fmtDay(inv.generatedAt)) + "</b></div>" +
          "<div>" + esc(window.I18N ? I18N.t("invoice_period_label") : "Period") + " <b>" + esc(fmtDay(inv.periodStart)) + "–" + esc(fmtDay(inv.periodEnd)) + "</b></div>" +
        "</div></div>" +
      "</div>" +
      invStepsHtml(inv.status) +
      '<div class="invoice-parties">' +
        '<div class="invoice-party"><div class="invoice-party-label">' + esc(window.I18N ? I18N.t("invoice_party_supplier") : "Supplier (partner)") + '</div>' +
          '<div class="invoice-party-name">' + esc(sup.companyName || (me ? me.companyName : "")) + '</div>' + supLines +
        "</div>" +
        '<div class="invoice-party"><div class="invoice-party-label">' + esc(window.I18N ? I18N.t("invoice_party_billto") : "Bill to") + '</div>' +
          '<div class="invoice-party-name">' + esc(iss.legal || iss.name || "") + '</div>' + issLines +
        "</div>" +
        '<div class="invoice-party"><div class="invoice-party-label">' + esc(window.I18N ? I18N.t("invoice_party_payto") : "Pay to") + '</div>' +
          '<div class="invoice-party-name">' + esc(inv.payAccountHolder || "") + '</div>' +
          '<div class="invoice-party-line">' + esc(inv.payBankName || "") + " · " + esc(inv.payAccountNumber || "") + "</div>" +
          '<div class="invoice-party-line">' + (inv.paySwift ? "SWIFT " + esc(inv.paySwift) + " · " : "") + esc(inv.payCurrency || "") + "</div>" +
        "</div>" +
      "</div>" +
      '<div style="overflow-x:auto;">' + invoiceLineItemsHtml() + "</div>" +
      '<div class="invoice-foot">' +
        "<span>" + esc(window.I18N ? I18N.t("invoice_foot_processing") : "Typically processed within 3–7 business days.") + "</span>" +
        "<span>" + esc(window.I18N ? I18N.t("invoice_foot_after_trial") : "Trips completed after the trial period are not included on this invoice.") + "</span>" +
      "</div>";
    $("invoiceModalBody").innerHTML = body;
    $("invoiceModal").hidden = false;
  }
  function closeInvoiceModal() {
    if ($("invoiceModal")) $("invoiceModal").hidden = true;
  }

  // PDF: "download" saves the file, "open" shows it in a new tab (for printing).
  // The PDF code and fonts are loaded only when one of these is clicked.
  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      if (window.InvoicePdf) return resolve();
      var sc = document.createElement("script");
      sc.src = src; sc.onload = function () { resolve(); }; sc.onerror = function () { reject(new Error("script")); };
      document.head.appendChild(sc);
    });
  }
  async function invoicePdf(mode, btn) {
    if (!lastInvoiceDoc) return;
    // For "open", the tab must be created right inside the click, before any await.
    var preWin = null;
    if (mode === "open") { try { preWin = window.open("", "_blank"); } catch (e) { preWin = null; } }
    var label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "…"; }
    try {
      await loadScriptOnce("/assets/invoice-pdf.js");
      await window.InvoicePdf[mode](lastInvoiceDoc, preWin);
    } catch (e) {
      alert(window.I18N ? I18N.t("invoice_pdf_err") : "Could not create the PDF. Please try again.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }
  // Null-safe on purpose: a missing button must never stop the rest of the dashboard from loading.
  function onClickById(id, fn) { var el = $(id); if (el) el.addEventListener("click", fn); }
  onClickById("invoiceModalCloseX", closeInvoiceModal);
  onClickById("invoiceModalCloseBtn", closeInvoiceModal);
  onClickById("invoicePdfModalBtn", function () { invoicePdf("download", this); });
  onClickById("invoicePrintBtn", function () { invoicePdf("open", this); });

  /* ---------- order detail (full-page view) ---------- */
  function fleetOptionsHtml(list, selectedId, kind) {
    var opts = '<option value="">' + (kind === "vehicle" ? "Select a vehicle…" : "Select a driver…") + "</option>";
    opts += (list || []).map(function (x) {
      var label = kind === "vehicle"
        ? ([x.make, x.plate].filter(Boolean).join(" · ") || ("Vehicle #" + x.id))
        : (x.fullName || ("Driver #" + x.id));
      var sel = selectedId && Number(selectedId) === Number(x.id) ? " selected" : "";
      return '<option value="' + x.id + '"' + sel + ">" + esc(label) + "</option>";
    }).join("");
    return opts;
  }

  // The two pickers a partner must fill in before a special ride can be accepted.
  function specialPickHtml() {
    var noFleet = !myFleet.vehicles.length || !myFleet.drivers.length;
    var inner;
    if (noFleet) {
      inner = '<p class="sp-hint" style="margin:0 0 10px;">' + esc(I18N.t("sp_no_fleet")) + '</p>' +
        '<button type="button" class="minibtn sp-choose" data-goto-fleet>' + esc(I18N.t("sp_go_fleet")) + "</button>";
    } else {
      inner = '<div class="sp-pick">' +
        '<div><label for="spVehicle"><span>' + esc(I18N.t("sp_vehicle_lbl")) + "</span><i>" + esc(I18N.t("sp_required")) + "</i></label>" +
        '<select id="spVehicle" class="sp-need">' + fleetOptionsHtml(myFleet.vehicles, null, "vehicle") + "</select></div>" +
        '<div><label for="spDriver"><span>' + esc(I18N.t("sp_driver_lbl")) + "</span><i>" + esc(I18N.t("sp_required")) + "</i></label>" +
        '<select id="spDriver" class="sp-need">' + fleetOptionsHtml(myFleet.drivers, null, "driver") + "</select></div>" +
        "</div>" +
        '<p class="sp-hint" id="spHint">' + esc(I18N.t("sp_hint_need")) + "</p>";
    }
    return '<div class="sp-box"><h2>' + esc(I18N.t("sp_pick_title")) + "</h2>" + inner + "</div>";
  }

  function assignBlockHtml(o) {
    if (o.status !== "accepted" && o.status !== "completed" && o.status !== "no_show") return "";
    var missing = !o.driverId || !o.vehicleId;
    var warning = missing && o.status === "accepted"
      ? '<div class="warn-chip" style="margin:8px 0 0;">Please assign a vehicle and driver before the pickup time</div>'
      : "";
    if (o.specialRide) warning = "";
    var driverLinkBtn = o.status === "accepted"
      ? '<button type="button" class="minibtn" data-driver-link-order="' + o.id + '" style="flex:none;">' + esc(I18N.t("btn_driver_link")) + "</button>"
      : "";
    return '<div class="card" style="padding:14px 20px;">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
      '<h2 style="margin:0;font-size:13px;flex:none;">' + esc(I18N.t("od_vehicle_driver")) + "</h2>" +
      '<select id="assignVehicle" style="flex:1 1 140px;min-width:120px;">' + fleetOptionsHtml(myFleet.vehicles, o.vehicleId, "vehicle") + "</select>" +
      '<select id="assignDriver" style="flex:1 1 120px;min-width:100px;">' + fleetOptionsHtml(myFleet.drivers, o.driverId, "driver") + "</select>" +
      '<button type="button" class="minibtn good" data-assign-order="' + o.id + '"' + (o.specialRide ? ' data-special="1"' : "") + ' style="flex:none;">' + esc(I18N.t("btn_save")) + "</button>" +
      driverLinkBtn +
      "</div>" + warning +
      '<p class="status" id="assignStatus" style="margin:6px 0 0;"></p>' +
      "</div>";
  }

  function stageProgressHtml(o) {
    if (o.lateCancel) return ""; // cancelled before pickup: there is no trip progress to show
    if (o.status !== "accepted" && o.status !== "completed" && o.status !== "no_show") return "";
    var keys = STAGES.map(function (s) { return s.key; });
    var currentIndex = o.tripStage ? keys.indexOf(o.tripStage) : -1;
    var items = STAGES.map(function (s, i) {
      var state = i <= currentIndex ? "done" : (i === currentIndex + 1 && o.status === "accepted" ? "next" : "upcoming");
      return '<span class="stage-chip stage-' + state + '">' + (i <= currentIndex ? "✓ " : "") + esc(stageLabel(s.key)) + "</span>";
    }).join("");
    return '<div class="card" style="padding:14px 20px;">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
      '<h2 style="margin:0;font-size:13px;flex:none;">' + esc(I18N.t("od_trip_progress")) + "</h2>" +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' + items + "</div>" +
      "</div></div>";
  }

  function moreMenuHtml(orderId) {
    return '<div class="more-wrap">' +
      '<button type="button" class="minibtn" id="moreBtn">' + esc(I18N.t("btn_more")) + ' &#9662;</button>' +
      '<div class="more-menu" id="moreMenu" hidden>' +
      '<button type="button" class="more-menu-item danger" id="reportNoShowBtn" data-order="' + orderId + '">' + esc(I18N.t("report_no_show_btn")) + "</button>" +
      "</div></div>";
  }

  // Content of the sticky status-action bar fixed under the order view.
  function actionBarHtml(o) {
    if (o.status === "offered") {
      return '<button type="button" class="minibtn accept" style="flex:1;max-width:320px;" data-accept="' + o.id + '"' + (o.specialRide ? " disabled" : "") + ">" + esc(I18N.t("btn_accept")) + '</button>' +
        declineBtnHtml(o);
    }
    if (o.status === "no_show") {
      return '<p class="status" style="margin:0;">' + esc(I18N.t("no_show_pending")) + "</p>";
    }
    if (o.status === "accepted") {
      var keys = STAGES.map(function (s) { return s.key; });
      var currentIndex = o.tripStage ? keys.indexOf(o.tripStage) : -1;
      if (currentIndex < STAGES.length - 1) {
        var next = STAGES[currentIndex + 1];
        var canReportNoShow = currentIndex >= keys.indexOf("arrived");
        return '<button type="button" class="minibtn good" style="flex:1;max-width:420px;" data-stage-next="' + next.key + '" data-stage-order="' + o.id + '">' + esc(stageLabel(next.key)) + "</button>" +
          (canReportNoShow ? moreMenuHtml(o.id) : "");
      }
    }
    return "";
  }

  // Minutes from "HH:MM" `from` to "HH:MM" `to` (rolls over midnight), or null.
  function minutesBetween(from, to) {
    var a = /^(\d{1,2}):(\d{2})/.exec(from || ""), b = /^(\d{1,2}):(\d{2})/.exec(to || "");
    if (!a || !b) return null;
    var d = (Number(b[1]) * 60 + Number(b[2])) - (Number(a[1]) * 60 + Number(a[2]));
    return d < 0 ? d + 1440 : d;
  }

  // "Trip timing" box: flight arrival, buffer (arrival -> pickup), pickup time, waiting time.
  function tripTimingHtml(o) {
    var ic = function (d) { return '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
    var ICON = {
      clock: ic('<circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/>'),
      plane: ic('<path d="M2.5 11.5 17 4l-4 12-3.2-4.2L6 13l.6-3.4-4.1 1.9Z"/>'),
      hourglass: ic('<path d="M5 3h10M5 17h10M6 3c0 4 4 4.5 4 7s-4 3-4 7M14 3c0 4-4 4.5-4 7s4 3 4 7"/>'),
      flag: ic('<path d="M5 17V3M5 4h9l-2 3 2 3H5"/>'),
      wait: ic('<circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/>')
    };
    var min = esc(I18N.t("tt_min"));
    var cell = function (cls, icon, label, valueHtml, cap, extra) {
      return '<div class="tt-cell ' + cls + '"><div class="tt-label">' + icon + esc(label) + (extra || "") + '</div><div class="tt-val">' + valueHtml + "</div>" +
        (cap ? '<div class="tt-cap">' + esc(cap) + "</div>" : "") + "</div>";
    };
    var helpBtn = '<button type="button" class="tt-q" data-tt-help aria-expanded="false" aria-label="' + esc(I18N.t("tt_help_aria")) + '">?</button>';
    var buffer = o.flightTime && o.orderTime ? minutesBetween(o.flightTime, o.orderTime) : null;
    if (buffer != null && buffer > 720) buffer = null;
    var cells = "";
    if (o.flightTime) cells += cell("", ICON.plane, I18N.t("tt_flight"), esc(String(o.flightTime).slice(0, 5)), I18N.t("tt_cap_flight"));
    if (buffer != null) cells += cell("", ICON.hourglass, I18N.t("tt_buffer"), esc(buffer) + " <small>" + min + "</small>", I18N.t("tt_cap_buffer"), helpBtn);
    cells += cell("tt-pickup", ICON.flag, I18N.t("tt_pickup"), "<span>" + esc(o.orderTime || "—") + "</span>", buffer != null ? I18N.t("tt_cap_pickup") : "");
    if (o.bufferMinutes != null) cells += cell("", ICON.wait, I18N.t("tt_waiting"), esc(o.bufferMinutes) + " <small>" + min + "</small>", I18N.t("tt_cap_wait"));
    return '<div class="tt-box">' +
      '<div class="tt-head"><div class="tt-title">' + ICON.clock + esc(I18N.t("tt_title")) + '</div><div class="tt-note">' + esc(I18N.t("tt_note")) + "</div></div>" +
      '<div class="tt-grid" style="--tt-n:' + Math.max(1, Math.min(4, (cells.match(/class="tt-cell/g) || []).length)) + '">' + cells + "</div>" +
      (buffer != null ? '<div class="tt-help" hidden>' + esc(I18N.t("tt_help_text")) + "</div>" : "") + "</div>";
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-tt-help]") : null;
    if (!b) return;
    var box = b.closest(".tt-box");
    var help = box && box.querySelector(".tt-help");
    if (!help) return;
    help.hidden = !help.hidden;
    b.setAttribute("aria-expanded", help.hidden ? "false" : "true");
  });

  function openOrderDetail(id) {
    var o = lastOrders.filter(function (x) { return x.id === id; })[0];
    if (!o) return;
    $("odTitle").textContent = "Order " + (o.orderNumber ? "#" + o.orderNumber : "#" + o.id);
    $("odStatusBadge").innerHTML = orderBadge(o) + specialTag(o);
    // Special ride: banner (with the admin's special request) while the order is open, and for an
    // offered order the vehicle/driver pickers that must be filled in before Accept works.
    var spActive = !!o.specialRide && (o.status === "offered" || o.status === "accepted");
    var spBanner = "";
    if (spActive) {
      spBanner = '<div class="sp-banner"><b>' + esc(I18N.t("sp_banner_title")) + "</b>" +
        esc(I18N.t(o.status === "offered" ? "sp_banner_pick" : "sp_banner_done")) +
        (o.notes && !o.contactsHidden ? '<div class="sp-req"><b style="display:inline;letter-spacing:0;text-transform:none;font-size:inherit;">' + esc(I18N.t("sp_request_label")) + ":</b> " + esc(o.notes) + "</div>" : "") +
        "</div>";
    }
    var spPick = (spActive && o.status === "offered") ? specialPickHtml() : "";
    var lateNote = o.status === "completed" && o.lateCancel
      ? '<div class="card" style="margin-bottom:14px;background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-ink);font-size:13.5px;font-weight:600;">' +
        esc(I18N.t("late_cancel_note")) + "</div>"
      : "";

    var tripCard = '<div class="card" style="border-left:4px solid var(--accent);">' +
      '<h2 style="margin:0 0 14px;font-size:14px;">' + esc(I18N.t("od_trip")) + "</h2>" +
      '<div style="display:flex;gap:12px;margin-bottom:16px;">' +
      '<div class="route-track" style="padding-top:4px;">' +
      '<div class="route-dot"></div>' +
      '<div class="route-dotted" style="min-height:48px;"></div>' +
      '<div class="route-dot end"></div>' +
      "</div>" +
      '<div style="flex:1;min-width:0;">' +
      '<div class="route-line"><span style="font-weight:700;font-size:14px;">' + addressLinkHtml(o.pickup) + "</span>" + copyBtnHtml(o.pickup) + "</div>" +
      (o.flightNumber
        ? '<div class="route-line" style="margin:6px 0;"><span class="badge" style="background:var(--surface-2);color:var(--ink-2);border:1px solid var(--line);">Flight ' + esc(o.flightNumber) + (o.flightTime ? " · arrives " + esc(o.flightTime) : "") + "</span>" + copyBtnHtml(o.flightNumber) + "</div>"
        : "") +
      '<div class="route-line" style="margin-top:' + (o.flightNumber ? "20" : "6") + 'px;"><span style="font-weight:700;font-size:14px;">' + addressLinkHtml(o.dropoff) + "</span>" + copyBtnHtml(o.dropoff) + "</div>" +
      (o.pickup && o.dropoff
        ? '<div class="route-line" style="margin-top:10px;"><a href="' + esc(mapsRouteUrl(o.pickup, o.dropoff)) + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:5px;color:var(--accent);text-decoration:none;font-weight:600;font-size:12.5px;">' +
          '<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 17l5-13 4 9 4-9 1 13" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          esc(window.I18N ? I18N.t("od_route_link") : "Route: pickup → dropoff") + "</a></div>"
        : "") +
      "</div></div>" +
      tripTimingHtml(o) +
      '<div class="od-fields">' +
      '<div class="field"><div class="field-label">' + esc(I18N.t("fl_date")) + '</div><div class="field-val">' + esc(fmtDay(o.orderDate)) + "</div></div>" +
      '<div class="field"><div class="field-label">' + esc(I18N.t("fl_vehicle_type")) + '</div><div class="field-val">' + esc(o.vehicleType || "—") + copyBtnHtml(o.vehicleType) + "</div></div>" +
      '<div class="field"><div class="field-label">' + esc(I18N.t("fl_vehicles_needed")) + '</div><div class="field-val">' + esc(o.vehiclesNeeded != null ? o.vehiclesNeeded : 1) + "</div></div>" +
      "</div></div>";

    var passengerCard = '<div class="card">' +
      '<h2 style="margin:0 0 10px;font-size:14px;">' + esc(I18N.t("od_passenger_price")) + "</h2>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="10" cy="7" r="3.2"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6"/></svg></div>' +
      (o.contactsHidden ? '<span class="row-meta">' + esc(I18N.t("pc_hidden")) + "</span>" : esc(o.passengerName || "—") + copyBtnHtml(o.passengerName)) +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.6 2.3c.5-.2 1 0 1.3.4l1.4 2.1c.3.4.2 1-.2 1.4l-1.1 1c-.2.2-.2.5-.1.7.6 1.2 1.6 2.2 2.8 2.8.2.1.5.1.7-.1l1-1.1c.4-.4 1-.5 1.4-.2l2.1 1.4c.5.3.6.9.4 1.3l-.8 1.5c-.3.5-.8.8-1.4.7-4-.6-7.2-3.8-7.8-7.8-.1-.6.2-1.1.7-1.4l1.5-.7Z"/></svg></div>' +
      (o.contactsHidden ? '<span class="row-meta">' + esc(I18N.t("pc_hidden")) + "</span>" : esc(o.passengerPhone || "—") + copyBtnHtml(o.passengerPhone)) +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2 3 6v5c0 4 3 6.5 7 7 4-.5 7-3 7-7V6l-7-4Z"/></svg></div>' +
      esc(o.passengers != null ? o.passengers : "—") + " passengers · " + esc(o.luggage != null ? o.luggage : "—") + " bags" +
      copyBtnHtml(o.passengers != null ? (o.passengers + " passengers · " + (o.luggage != null ? o.luggage : 0) + " bags") : "") +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="5" width="16" height="10" rx="2"/><circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none"/></svg></div>' +
      (o.price ? esc(o.price) + " " + esc(o.currency || "") : "—") +
      "</div>" +
      (o.contactsHidden ? '<div class="row-meta" style="margin-top:10px;">' + esc(I18N.t("pc_hidden_note")) + "</div>" : "") +
      (o.notes && !spActive ? '<div class="row-meta" style="margin-top:10px;">Instructions: ' + esc(o.notes) + "</div>" : "") +
      (o.meetGreet
        ? '<div class="meetgreet-box">' +
          '<div class="field-label" style="margin-bottom:4px;">' + esc(I18N.t("fl_meet_greet")) + "</div>" +
          '<div class="route-line"><span class="mg-instruction">' + esc(o.meetGreet) + "</span>" + copyBtnHtml(o.meetGreet) + "</div>" +
          "</div>"
        : "") +
      "</div>";

    var assignBlock = assignBlockHtml(o);
    var stageBlock = stageProgressHtml(o);
    var bottomRow = (assignBlock || stageBlock)
      ? '<div class="od-grid">' + (assignBlock || "<div></div>") + (stageBlock || "<div></div>") + "</div>"
      : "";
    var actionBar = actionBarHtml(o);
    var rqNotice = (o.status === "offered" && inTrial())
      ? '<div class="rq-notice"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6.2v.1"/></svg><span>' + esc(I18N.t("rq_info")) + "</span></div>"
      : "";

    var body = spBanner + lateNote + '<div class="od-grid od-top">' + tripCard + passengerCard + "</div>" +
      spPick + bottomRow + rqNotice +
      (actionBar
        ? '<div class="od-actionbar"><div style="display:flex;gap:10px;align-items:center;flex:1;flex-wrap:wrap;">' + actionBar + "</div>" +
          '<p class="status" id="omStageStatus" style="margin:0;"></p></div>'
        : "");

    $("odBody").innerHTML = body;
    $("ordersListView").hidden = true;
    $("orderDetailView").hidden = false;
    window.scrollTo(0, 0);

    var spVeh = $("spVehicle"), spDrv = $("spDriver");
    if (spVeh && spDrv) {
      var spSync = function () {
        var ready = !!spVeh.value && !!spDrv.value;
        spVeh.classList.toggle("sp-need", !spVeh.value);
        spDrv.classList.toggle("sp-need", !spDrv.value);
        var accBtn = $("odBody").querySelector("[data-accept]");
        if (accBtn) accBtn.disabled = !ready;
        if ($("spHint")) $("spHint").textContent = ready ? "" : I18N.t("sp_hint_need");
      };
      spVeh.addEventListener("change", spSync);
      spDrv.addEventListener("change", spSync);
      spSync();
    }

    var stageBtn = $("odBody").querySelector("[data-stage-next]");
    if (stageBtn) {
      stageBtn.addEventListener("click", async function () {
        var stage = this.getAttribute("data-stage-next");
        var orderId = Number(this.getAttribute("data-stage-order"));
        this.disabled = true;
        try {
          await api("/api/partner/order-stage", { method: "POST", json: true, body: JSON.stringify({ id: orderId, stage: stage }) });
          await loadOrders();
          openOrderDetail(orderId);
        } catch (e) {
          $("omStageStatus").textContent = "Could not update. Try again.";
          $("omStageStatus").className = "status err";
          this.disabled = false;
        }
      });
    }

    var assignBtn = $("odBody").querySelector("[data-assign-order]");
    if (assignBtn) {
      assignBtn.addEventListener("click", async function () {
        var orderId = Number(this.getAttribute("data-assign-order"));
        var vehicleId = $("assignVehicle").value || null;
        var driverId = $("assignDriver").value || null;
        if (this.getAttribute("data-special") && (!vehicleId || !driverId)) {
          $("assignStatus").textContent = I18N.t("sp_keep");
          $("assignStatus").className = "status err";
          return;
        }
        this.disabled = true;
        $("assignStatus").textContent = "";
        $("assignStatus").className = "status";
        try {
          await api("/api/partner/order-assign", { method: "POST", json: true, body: JSON.stringify({ id: orderId, vehicleId: vehicleId, driverId: driverId }) });
          await loadOrders();
          openOrderDetail(orderId);
        } catch (e) {
          $("assignStatus").textContent = "Could not save. Try again.";
          $("assignStatus").className = "status err";
          this.disabled = false;
        }
      });
    }

    var driverLinkBtn = $("odBody").querySelector("[data-driver-link-order]");
    if (driverLinkBtn) {
      driverLinkBtn.addEventListener("click", async function (e) {
        e.stopPropagation();
        var orderId = Number(this.getAttribute("data-driver-link-order"));
        var btn = this;
        btn.disabled = true;
        try {
          var res = await api("/api/partner/order-driver-link", { method: "POST", json: true, body: JSON.stringify({ id: orderId }) });
          var link = location.origin + "/driver.html?t=" + encodeURIComponent(res.token);
          btn.setAttribute("data-copy", link);
          // Copy to the clipboard. Phones (iOS Safari especially) often refuse a copy that happens after
          // a network call, so when it fails the link is shown in a box the partner can long-press and copy.
          var copied = false;
          try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(link); copied = true; } } catch (e2) {}
          if (!copied) {
            try {
              var ta = document.createElement("textarea");
              ta.value = link; ta.style.position = "fixed"; ta.style.opacity = "0";
              document.body.appendChild(ta); ta.select(); copied = document.execCommand("copy"); document.body.removeChild(ta);
            } catch (e3) {}
          }
          var oldBox = $("dlBox"); if (oldBox) oldBox.remove();
          if (copied) {
            await handleCopyClick(btn);
          } else {
            var host = $("assignStatus");
            if (host) {
              host.insertAdjacentHTML("beforebegin",
                '<div id="dlBox" style="margin:8px 0 0;"><div style="font-size:12.5px;color:var(--ink-2);margin:0 0 4px;">' +
                esc(window.I18N ? I18N.t("driver_link_manual") : "Copy this link and send it to the driver:") +
                '</div><input id="dlBoxInput" type="text" readonly value="' + esc(link) + '" style="width:100%;"></div>');
              var inp = $("dlBoxInput");
              inp.addEventListener("focus", function () { this.select(); });
              inp.addEventListener("click", function () { this.select(); });
              inp.focus(); inp.select();
            }
          }
        } catch (e) {
          alert(window.I18N ? I18N.t("driver_link_err") : "Could not create the link. Try again.");
        } finally {
          btn.disabled = false;
        }
      });
    }

    var moreBtn = $("odBody").querySelector("#moreBtn");
    if (moreBtn) {
      moreBtn.addEventListener("click", function () {
        $("moreMenu").hidden = !$("moreMenu").hidden;
      });
    }
    var reportNoShowBtn = $("odBody").querySelector("#reportNoShowBtn");
    if (reportNoShowBtn) {
      reportNoShowBtn.addEventListener("click", function () {
        openNoShowView(Number(this.getAttribute("data-order")));
      });
    }
  }

  function closeOrderDetail() {
    $("orderDetailView").hidden = true;
    $("noShowView").hidden = true;
    $("ordersListView").hidden = false;
  }
  $("orderDetailBack").addEventListener("click", closeOrderDetail);
  $("orderDetailView").addEventListener("click", async function (e) {
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) { e.stopPropagation(); handleCopyClick(copyBtn); return; }
    var gotoFleet = e.target.closest("[data-goto-fleet]");
    if (gotoFleet) {
      var fleetTab = $("mainTabs").querySelector('.tab[data-tab="fleet"]');
      if (fleetTab) fleetTab.click();
      return;
    }
    var acc = e.target.closest("[data-accept]");
    var dec = e.target.closest("[data-decline]");
    if (!acc && !dec) return;
    var id = Number((acc || dec).getAttribute(acc ? "data-accept" : "data-decline"));
    var btn = acc || dec;
    var payload = { id: id, action: acc ? "accept" : "decline" };
    // A special ride is accepted together with the chosen vehicle and driver.
    var chosenVeh = $("spVehicle"), chosenDrv = $("spDriver");
    if (acc && (chosenVeh || chosenDrv)) {
      if (!chosenVeh || !chosenDrv || !chosenVeh.value || !chosenDrv.value) return;
      payload.vehicleId = Number(chosenVeh.value);
      payload.driverId = Number(chosenDrv.value);
    }
    btn.disabled = true;
    try {
      await api("/api/partner/respond", { method: "POST", json: true, body: JSON.stringify(payload) });
      closeOrderDetail();
      loadOrders();
    } catch (err) {
      btn.disabled = false;
      if (payload.vehicleId !== undefined && $("omStageStatus")) {
        $("omStageStatus").textContent = I18N.t("sp_err_accept");
        $("omStageStatus").className = "status err";
      }
    }
  });

  /* ---------- customer no-show report ---------- */
  var NO_SHOW_CATEGORIES = [
    { field: "arrive_on_time", label: "Arrive on time", desc: "Proof that you arrived before the pick-up time — a parking ticket, GPS log, or a timestamped photo." },
    { field: "leave_after_wait", label: "Leave after waiting enough time", desc: "Proof that you left only after the free waiting period had passed." },
    { field: "chat_logs", label: "Chat logs", desc: "Contact the passenger during the waiting time — WhatsApp, SMS or WeChat. The passenger's phone number must be visible, not just a saved contact name." },
    { field: "call_logs", label: "Call logs", desc: "Call the passenger at least 3 times during the waiting time. The passenger's phone number must be visible." },
    { field: "meet_greet", label: "Meet & greet", desc: "A picture of your name/meet sign once you arrived and again before you left, with the time and date visible." },
    { field: "other", label: "Other", desc: "Any other evidence that supports the no-show — a flight-cancellation screenshot, a wrong pick-up location, and so on." },
  ];
  var currentNoShowOrderId = null;

  function noShowCategoryHtml(cat, index, doc) {
    var done = !!doc;
    var pill = done ? '<span class="ns-pill ok">Submitted</span>' : "";
    var body;
    if (done) {
      var icon = doc.hasFile ? FILE_ICON : UPLOAD_ICON;
      var detail = doc.hasFile ? esc(doc.filename || "file") : esc(doc.note || "");
      body = '<div class="ns-cat-body">' +
        '<div class="ns-upload-tile has-file">' + icon + "</div>" +
        '<div class="ns-cat-fields"><div style="font-size:12.5px;color:var(--ink-2);">' + detail + "</div></div>" +
        "</div>";
    } else {
      body = '<div class="ns-cat-body">' +
        '<label class="ns-upload-tile" for="ns-file-' + cat.field + '">' + UPLOAD_ICON +
        '<span style="font-size:10.5px;font-weight:700;">Upload photo</span></label>' +
        '<input type="file" id="ns-file-' + cat.field + '" data-ns-field="' + cat.field + '" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/*">' +
        '<div class="ns-cat-fields">' +
        '<textarea rows="2" id="ns-note-' + cat.field + '" placeholder="You can enter a note if there is no evidence"></textarea>' +
        '<button type="button" class="minibtn good" style="align-self:flex-start;" data-ns-submit="' + cat.field + '">Submit</button>' +
        '<p class="status" id="ns-status-' + cat.field + '"></p>' +
        "</div></div>";
    }
    return '<div class="ns-cat' + (done ? " done" : "") + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">' +
      '<div><div class="ns-cat-eyebrow">Step ' + (index + 1) + '</div>' +
      "<h3>" + esc(cat.label) + "</h3>" +
      '<p class="ns-cat-desc">' + esc(cat.desc) + "</p></div>" +
      pill +
      "</div>" + body + "</div>";
  }

  async function renderNoShowCategories() {
    var orderId = currentNoShowOrderId;
    try {
      var data = await api("/api/partner/order-evidence?id=" + orderId);
      var byField = {};
      (data.documents || []).forEach(function (d) { if (!byField[d.field]) byField[d.field] = d; });
      var submittedCount = NO_SHOW_CATEGORIES.filter(function (c) { return byField[c.field]; }).length;

      var html = '<div class="ns-steps">' +
        NO_SHOW_CATEGORIES.map(function (c, i) {
          return '<span class="ns-step-dot' + (byField[c.field] ? " done" : "") + '">' + (byField[c.field] ? "&#10003;" : (i + 1)) + "</span>";
        }).join("") +
        '<span style="margin-left:6px;font-size:12px;color:var(--ink-2);font-weight:700;">' + submittedCount + " of " + NO_SHOW_CATEGORIES.length + " submitted</span>" +
        "</div>";
      html += NO_SHOW_CATEGORIES.map(function (c, i) { return noShowCategoryHtml(c, i, byField[c.field]); }).join("");
      html += '<div style="display:flex;justify-content:flex-end;margin-top:6px;">' +
        '<button type="button" class="minibtn decline" id="nsSendBtn"' + (submittedCount ? "" : " disabled") + '>Send no-show report to admin</button>' +
        "</div>" +
        '<p class="status" id="nsSendStatus" style="text-align:right;"></p>';
      $("noShowBody").innerHTML = html;
      wireNoShowBody();
    } catch (e) {
      $("noShowBody").innerHTML = '<p class="status err">Could not load evidence. Try again.</p>';
    }
  }

  function wireNoShowBody() {
    $("noShowBody").querySelectorAll("[data-ns-submit]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        var field = this.getAttribute("data-ns-submit");
        var fileInput = $("ns-file-" + field);
        var note = $("ns-note-" + field).value.trim();
        var statusEl = $("ns-status-" + field);
        var file = fileInput && fileInput.files && fileInput.files[0];
        if (!file && !note) {
          statusEl.textContent = "Add a photo or a note.";
          statusEl.className = "status err";
          return;
        }
        this.disabled = true;
        statusEl.textContent = "";
        statusEl.className = "status";
        try {
          var cat = NO_SHOW_CATEGORIES.filter(function (c) { return c.field === field; })[0];
          var fd = new FormData();
          fd.append("ownerType", "order");
          fd.append("ownerId", String(currentNoShowOrderId));
          fd.append("field", field);
          fd.append("label", cat ? cat.label : field);
          if (file) fd.append("file", file, file.name);
          if (note) fd.append("note", note);
          var res = await fetch("/api/partner/documents", { method: "POST", body: fd });
          if (!res.ok) throw new Error("upload_failed");
          await renderNoShowCategories();
        } catch (e) {
          statusEl.textContent = "Could not submit. Try again.";
          statusEl.className = "status err";
          this.disabled = false;
        }
      });
    });

    var sendBtn = $("nsSendBtn");
    if (sendBtn) {
      sendBtn.addEventListener("click", async function () {
        this.disabled = true;
        $("nsSendStatus").textContent = "";
        $("nsSendStatus").className = "status";
        try {
          await api("/api/partner/order-no-show", { method: "POST", json: true, body: JSON.stringify({ id: currentNoShowOrderId }) });
          await loadOrders();
          closeOrderDetail();
        } catch (e) {
          $("nsSendStatus").textContent = "Could not send the report. Try again.";
          $("nsSendStatus").className = "status err";
          this.disabled = false;
        }
      });
    }
  }

  async function openNoShowView(orderId) {
    currentNoShowOrderId = orderId;
    var o = lastOrders.filter(function (x) { return x.id === orderId; })[0];
    $("noShowSub").textContent = o ? ((o.orderNumber ? "Order #" + o.orderNumber + " · " : "") + o.pickup + " → " + o.dropoff) : "";
    $("noShowBody").innerHTML = '<p class="status">Loading…</p>';
    $("ordersListView").hidden = true;
    $("orderDetailView").hidden = true;
    $("noShowView").hidden = false;
    window.scrollTo(0, 0);
    await renderNoShowCategories();
  }

  $("noShowBack").addEventListener("click", function () {
    $("noShowView").hidden = true;
    if (currentNoShowOrderId) openOrderDetail(currentNoShowOrderId);
    else closeOrderDetail();
  });

  /* ---------- fleet & documents ---------- */
  var UPLOAD_ICON = '<svg width="26" height="26" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13V4M6.5 7.5 10 4l3.5 3.5"/><path d="M4 14v1.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>';
  var FILE_ICON = '<svg width="26" height="26" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2.5h7l4 4V17a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z"/><path d="M11 2.5V7h4"/></svg>';
  var CAR_ICON = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16V11.5a1.5 1.5 0 0 1 .3-.9l1.9-2.5A2 2 0 0 1 7.8 7h8.4a2 2 0 0 1 1.6 1.1l1.9 2.5a1.5 1.5 0 0 1 .3.9V16"/><path d="M4 16a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1v-1H4Zm16 0a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-1h3Z"/><circle cx="7.5" cy="16" r="1.3"/><circle cx="16.5" cy="16" r="1.3"/></svg>';
  var PERSON_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8.2" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  var PLUS_ICON = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>';

  function statusBarClass(status) {
    if (status === "approved") return "ok";
    if (status === "rejected") return "rejected";
    return "pending";
  }
  function statusTextClass(status) {
    if (status === "approved") return "doc-status-ok";
    if (status === "rejected") return "doc-status-rejected";
    return "doc-status-pending";
  }
  function statusLabel(status) {
    if (status === "approved") return "Approved";
    if (status === "rejected") return "Rejected";
    return "Pending review";
  }

  var fleetTab = "vehicles";
  // null, or { type: "vehicle"|"driver", id: Number|null } — id is null while adding, before "Create" is pressed.
  var currentForm = null;
  // Files picked on the Add screen before the vehicle/driver record exists yet, keyed by field id.
  // { [field]: { file: File, label: String } }
  var pendingUploads = { vehicle: {}, driver: {} };

  // Latest document for each slot "field", keyed by field (docs already come back newest-first).
  function latestByField(docs) {
    var map = {};
    (docs || []).forEach(function (d) { if (!map[d.field]) map[d.field] = d; });
    return map;
  }

  // One clickable upload tile for a single document slot. ownerId may be null (company/other).
  function docTileHtml(ownerType, ownerId, field, label, required, doc) {
    var uid = ownerType + "-" + (ownerId || "x") + "-" + field;
    var hasFile = !!doc;
    var needsAttention = required && !hasFile;
    var icon = hasFile ? FILE_ICON : UPLOAD_ICON;
    var body = hasFile
      ? '<div class="doc-tile-label">' + esc(label) + '</div>' +
        '<div class="doc-tile-file">' + esc(doc.filename || "file") + '</div>' +
        '<span class="doc-tile-status ' + statusTextClass(doc.status) + '">' + esc(statusLabel(doc.status)) + '</span>'
      : '<div class="doc-tile-label">' + esc(label) + '</div>' +
        (required ? '<span class="doc-required">Required</span>' : '<span class="doc-optional">Optional</span>');
    return '<div class="doc-item">' +
      '<label class="doc-tile' + (hasFile ? " has-file" : "") + (needsAttention ? " needed" : "") + '" for="file-' + uid + '">' +
      (hasFile ? '<span class="doc-tile-corner ' + statusBarClass(doc.status) + '"></span>' : "") +
      '<div class="doc-tile-icon">' + icon + '</div>' +
      '<div class="doc-tile-body">' + body + '</div>' +
      '</label>' +
      '<input type="file" id="file-' + uid + '" data-uid="' + uid + '" data-owner-type="' + ownerType + '"' +
      (ownerId ? ' data-owner-id="' + ownerId + '"' : "") +
      ' data-field="' + esc(field) + '" data-label="' + esc(label) + '" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/*">' +
      (hasFile ? '<a class="doc-view" href="/api/partner/file?id=' + doc.id + '" target="_blank" rel="noopener">View file</a>' +
        (doc.reviewNote ? '<div class="doc-note">' + esc(doc.reviewNote) + "</div>" : "") : "") +
      "</div>";
  }

  // A grid of fixed required/optional slots for a given owner (company/vehicle/driver).
  function slotGridHtml(ownerType, ownerId, defs, docs) {
    var byField = latestByField(docs);
    return defs.map(function (d) { return docTileHtml(ownerType, ownerId, d.id, d.label, d.required, byField[d.id]); }).join("");
  }

  // Free-form "other documents": one tile per already-uploaded custom doc, plus a trailing "+" tile to add a new one.
  function otherGridHtml(docs) {
    var tiles = (docs || []).map(function (d) {
      return docTileHtml("other", null, d.field, d.label, false, d);
    }).join("");
    tiles += '<div class="doc-item">' +
      '<label class="doc-tile doc-tile-add" for="file-other-x-__custom__">' +
      '<div class="doc-tile-icon">' + PLUS_ICON + '</div>' +
      '<div class="doc-tile-body"><div class="doc-tile-label">Add document</div></div>' +
      '<div class="doc-tile-bar"></div>' +
      "</label>" +
      '<input type="file" id="file-other-x-__custom__" data-uid="other-x-__custom__" data-owner-type="other" data-field="__custom__" hidden ' +
      'accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/*">' +
      "</div>";
    return tiles;
  }

  function vehicleDocSlots(country) {
    return [{ id: "photo", label: "Vehicle photo", required: true }].concat(expandSlots(slotsFor(country, "vehicle")));
  }

  // A tile for a document that hasn't been uploaded yet (used on the Add screen,
  // before the vehicle/driver record — and therefore an owner id — exists).
  // Picking a file just stores it in memory; it's actually uploaded once the
  // record is created.
  function pendingDocTileHtml(ownerType, field, label, required, pending) {
    var uid = "pending-" + ownerType + "-" + field;
    var hasFile = !!pending;
    var icon = hasFile ? FILE_ICON : UPLOAD_ICON;
    var body = hasFile
      ? '<div class="doc-tile-label">' + esc(label) + '</div>' +
        '<div class="doc-tile-file">' + esc(pending.file.name) + "</div>"
      : '<div class="doc-tile-label">' + esc(label) + '</div>' +
        (required ? '<span class="doc-required">Required</span>' : '<span class="doc-optional">Optional</span>');
    return '<div class="doc-item">' +
      '<label class="doc-tile' + (hasFile ? " has-file" : "") + '" for="file-' + uid + '">' +
      '<div class="doc-tile-icon">' + icon + '</div>' +
      '<div class="doc-tile-body">' + body + '</div>' +
      '<div class="doc-tile-bar' + (hasFile ? " selected" : "") + '"></div>' +
      '</label>' +
      '<input type="file" id="file-' + uid + '" data-pending-uid="' + uid + '" data-pending-owner="' + ownerType + '"' +
      ' data-field="' + esc(field) + '" data-label="' + esc(label) + '" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/*">' +
      "</div>";
  }
  function pendingGridHtml(ownerType, defs, pendingMap) {
    return defs.map(function (d) { return pendingDocTileHtml(ownerType, d.id, d.label, d.required, pendingMap[d.id]); }).join("");
  }

  function imageDocThumb(doc, placeholderIcon) {
    if (doc) return '<img src="/api/partner/file?id=' + doc.id + '" alt="">';
    return placeholderIcon;
  }

  function vehicleCardHtml(v) {
    var byField = latestByField(v.documents);
    var photo = byField["photo"];
    var sub = [v.make, v.plate].filter(Boolean).join(" · ") || "Untitled vehicle";
    return '<div class="fleet-card" data-vehicle-open="' + v.id + '">' +
      '<div class="fleet-card-thumb">' + imageDocThumb(photo, CAR_ICON) + "</div>" +
      '<div><div class="fleet-card-name">' + esc(v.plate || v.make || ("Vehicle #" + v.id)) + '</div>' +
      '<div class="fleet-card-sub">' + esc(sub) + "</div></div>" +
      '<div class="fleet-card-foot">' + badge(v.status) + "</div>" +
      "</div>";
  }

  function driverCardHtml(d) {
    var byField = latestByField(d.documents);
    var license = byField["license_front"];
    return '<div class="fleet-card" data-driver-open="' + d.id + '">' +
      '<div class="fleet-card-thumb">' + imageDocThumb(license, PERSON_ICON) + "</div>" +
      '<div><div class="fleet-card-name">' + esc(d.fullName || ("Driver #" + d.id)) + '</div>' +
      '<div class="fleet-card-sub">' + esc(d.phone || "") + "</div></div>" +
      '<div class="fleet-card-foot">' + badge(d.status) + "</div>" +
      "</div>";
  }

  function renderFleetList() {
    var country = me ? me.country : null;
    var data = myFleet;

    $("companyDocGrid").innerHTML = slotGridHtml("company", null, slotsFor(country, "company"), data.company.documents);
    $("otherDocGrid").innerHTML = otherGridHtml(data.other.documents);

    $("countVehicles").textContent = data.vehicles.length || "";
    $("countDrivers").textContent = data.drivers.length || "";

    $("vehicleCards").innerHTML = data.vehicles.map(vehicleCardHtml).join("") +
      '<div class="fleet-card-add" data-vehicle-add="1"><span class="fleet-card-add-icon">+</span>Add vehicle</div>';

    $("driverCards").innerHTML = data.drivers.map(driverCardHtml).join("") +
      '<div class="fleet-card-add" data-driver-add="1"><span class="fleet-card-add-icon">+</span>Add driver</div>';

    updateDocAlerts();
  }

  // Whether any required company-document slot still has no approved file
  // (missing entirely, or uploaded but pending/rejected).
  function companyDocsNeedAttention(country, docs) {
    var byField = latestByField(docs);
    return slotsFor(country, "company").some(function (d) {
      if (!d.required) return false;
      var doc = byField[d.id];
      return !doc || doc.status !== "approved";
    });
  }

  // Whether the required payment fields (bank/IBAN/SWIFT — same ones the
  // admin can also fill in from their side) are still missing. Mirrors the
  // server-side check in functions/api/partner/invoice.js's "generate"
  // action (SWIFT itself stays optional there and here).
  function paymentDetailsMissing() {
    if (!me) return true;
    return !me.payAccountHolder || !me.payBankName || !me.payAccountNumber || !me.payCurrency;
  }

  // Sidebar dots + banners: cleared automatically once the missing thing is
  // fixed (an admin approving a document, either side saving payment details).
  function updateDocAlerts() {
    var country = me ? me.country : null;
    var companyNeeds = companyDocsNeedAttention(country, myFleet.company.documents);
    var fleetNeeds = !myFleet.vehicles.length || !myFleet.drivers.length ||
      myFleet.vehicles.some(function (v) { return v.status !== "approved"; }) ||
      myFleet.drivers.some(function (d) { return d.status !== "approved"; });
    var payNeeds = paymentDetailsMissing();
    var contractDoc = (myFleet.contract && myFleet.contract.documents && myFleet.contract.documents[0]) || null;
    var contractNeeds = !!(contractDoc && !contractDoc.confirmedAt && !myFleet.contractConfirmExempt);
    var agreementNeeds = !!(myAgreement && myAgreement.state === "waiting");
    if ($("companyTabDot")) $("companyTabDot").hidden = !companyNeeds;
    if ($("fleetTabDot")) $("fleetTabDot").hidden = !fleetNeeds;
    if ($("companyDocAlert")) $("companyDocAlert").hidden = !companyNeeds;
    if ($("accountTabDot")) $("accountTabDot").hidden = !payNeeds;
    if ($("payDetailsAlert")) $("payDetailsAlert").hidden = !payNeeds;
    if ($("contractTabDot")) $("contractTabDot").hidden = !(contractNeeds || agreementNeeds);
    if ($("contractConfirmAlert")) $("contractConfirmAlert").hidden = !contractNeeds;
  }

  async function loadFleet() {
    var data = await api("/api/partner/fleet");
    myFleet = { company: data.company, other: data.other, contract: data.contract || { documents: [] }, contractConfirmExempt: !!data.contractConfirmExempt, vehicles: data.vehicles || [], drivers: data.drivers || [] };
    renderFleetList();
    renderContractPanel();
    updateDocAlerts();
    if (currentForm && currentForm.id) {
      if (currentForm.type === "vehicle") renderVehicleForm();
      else renderDriverForm();
    }
  }

  /* ---------- contract ----------
     The contract itself is sent to the partner and signed outside the
     portal; once it's signed by both sides, admin uploads the final file
     (functions/api/admin/contract-upload.js), stored as a regular document
     with owner_type='contract' — surfaced here via /api/partner/fleet. */
  function renderContractPanel() {
    var el = $("contractCard");
    if (!el) return;
    var doc = (myFleet.contract && myFleet.contract.documents && myFleet.contract.documents[0]) || null;
    el.hidden = !doc && !!myAgreement;
    if (!doc) {
      el.innerHTML = '<p class="sub" style="margin:0;" data-i18n="contract_none">' +
        (window.I18N ? esc(I18N.t("contract_none")) : "Your contract hasn't been uploaded yet.") + "</p>";
      return;
    }
    // Partners grandfathered in before this feature existed never see a
    // confirm button or a confirmed/unconfirmed badge — just the plain file.
    var statusHtml = myFleet.contractConfirmExempt ? "" : (doc.confirmedAt
      ? '<span class="badge badge-approved" style="flex:none;">' +
        esc(window.I18N ? I18N.t("contract_confirmed_badge") : "Confirmed") + " " + esc(fmtDate(doc.confirmedAt)) + "</span>"
      : '<button type="button" class="minibtn good" id="contractConfirmBtn" style="flex:none;">' +
        esc(window.I18N ? I18N.t("contract_confirm_btn") : "Confirm") + "</button>");
    el.innerHTML = '<div class="doc-row">' +
      '<div class="doc-icon">' + FILE_ICON + "</div>" +
      '<div class="doc-meta"><div class="doc-name">' + esc(doc.filename || "contract") + '</div>' +
      '<div class="doc-sub">' + esc(window.I18N ? I18N.t("contract_uploaded_on") : "Uploaded") + " " + esc(fmtDate(doc.uploadedAt)) + "</div></div>" +
      '<a class="minibtn" href="/api/partner/file?id=' + doc.id + '" target="_blank" rel="noopener">' + esc(window.I18N ? I18N.t("btn_download") : "Download") + "</a>" +
      statusHtml +
      "</div>";
    var confirmBtn = $("contractConfirmBtn");
    if (confirmBtn) confirmBtn.addEventListener("click", confirmContract);
  }

  async function confirmContract() {
    var btn = $("contractConfirmBtn");
    if (btn) btn.disabled = true;
    try {
      await api("/api/partner/contract-confirm", { method: "POST", json: true, body: "{}" });
      await loadFleet();
    } catch (e) {
      if (btn) btn.disabled = false;
      alert("Could not confirm the contract. Try again.");
    }
  }

  /* ---------- working agreement ----------
     The admin picks a text and asks the partner to confirm it (Admin -> Partners -> Contract).
     At the next page load the text opens in a window; the partner scrolls to the end and presses
     Confirm. "Remind me later" closes it until the next page load; the text stays in the Contract
     tab. The server keeps an exact copy of what was accepted. */
  function agT(key, fallback) { return window.I18N ? I18N.t(key) : fallback; }
  function agPointHtml(text) {
    var t = String(text == null ? "" : text);
    var m = /^\*\*([\s\S]+?)\*\*\s*/.exec(t);
    var head = "", rest = t;
    if (m) { head = "<strong>" + esc(m[1]) + "</strong> "; rest = t.slice(m[0].length); }
    return head + esc(rest);
  }
  function agBodyHtml(a) {
    return (a.intro ? '<p class="ag-intro">' + esc(a.intro) + "</p>" : "") +
      '<ol class="ag-points">' + (a.points || []).map(function (pt) { return "<li>" + agPointHtml(pt) + "</li>"; }).join("") + "</ol>";
  }

  async function loadAgreement(openIfWaiting) {
    var r = await api("/api/partner/agreement");
    myAgreement = r.agreement || null;
    renderAgreementCard();
    renderContractPanel();
    updateDocAlerts();
    if (openIfWaiting && myAgreement && myAgreement.state === "waiting" && !agLater) openAgreementModal(false);
  }

  function renderAgreementCard() {
    var card = $("agreementCard"), banner = $("agreementBanner");
    if (!card || !banner) return;
    var a = myAgreement;
    banner.hidden = !(a && a.state === "waiting");
    if (!a) { card.hidden = true; card.innerHTML = ""; return; }
    card.hidden = false;
    if (a.state === "accepted") {
      card.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
        '<div><span class="badge badge-approved">' + esc(agT("ag_accepted", "Working agreement accepted")) + "</span>" +
        '<div class="doc-sub" style="margin-top:6px;">' + esc(a.name || "") + " &middot; " + esc(agT("ag_accepted_on", "Accepted on")) + " " + esc(fmtDate(a.acceptedAt)) + "</div></div>" +
        '<button type="button" class="minibtn" id="agreementViewBtn">' + esc(agT("ag_read_again", "Read the agreement")) + "</button></div>";
      var vb = $("agreementViewBtn"); if (vb) vb.addEventListener("click", function () { openAgreementModal(true); });
    } else {
      card.innerHTML = '<div style="font-weight:600;">' + esc(a.name || "") + "</div>";
    }
  }
  if ($("agreementReadBtn")) $("agreementReadBtn").addEventListener("click", function () { openAgreementModal(false); });

  var agScrolled = false;
  function agUpdateProgress() {
    var body = $("agModalBody");
    if (!body) return;
    var max = body.scrollHeight - body.clientHeight;
    var ratio = max <= 0 ? 1 : Math.min(1, body.scrollTop / max);
    var atEnd = max <= 0 || body.scrollTop >= max - 24;
    $("agProgress").querySelector("i").style.width = Math.round(ratio * 100) + "%";
    $("agProgress").classList.toggle("done", atEnd);
    if (atEnd) agScrolled = true;
    var waiting = myAgreement && myAgreement.state === "waiting";
    if (waiting) {
      $("agBtnConfirm").disabled = !agScrolled;
      $("agFootNote").textContent = agScrolled ? agT("ag_progress_done", "You have reached the end") : agT("ag_progress", "Scroll to the end to confirm");
    }
  }
  function openAgreementModal(readOnly) {
    var a = myAgreement;
    if (!a) return;
    var waiting = a.state === "waiting" && !readOnly;
    $("agModalTitle").textContent = a.name || agT("ag_modal_title", "Working agreement");
    $("agModalBody").innerHTML = agBodyHtml(a);
    $("agModalBody").scrollTop = 0;
    $("agBtnLater").hidden = !waiting;
    $("agBtnConfirm").hidden = !waiting;
    $("agBtnConfirm").disabled = true;
    $("agProgress").hidden = !waiting;
    $("agFootNote").textContent = waiting ? agT("ag_progress", "Scroll to the end to confirm")
      : (a.state === "accepted" ? agT("ag_accepted_on", "Accepted on") + " " + fmtDate(a.acceptedAt) : "");
    if (!$("agModalClose")) {
      var cb = document.createElement("button");
      cb.type = "button"; cb.className = "minibtn"; cb.id = "agModalClose";
      cb.addEventListener("click", closeAgreementModal);
      $("agBtnLater").parentNode.appendChild(cb);
    }
    $("agModalClose").textContent = agT("ag_btn_close", "Close");
    $("agModalClose").hidden = waiting;
    agScrolled = false;
    $("agreementModal").hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(agUpdateProgress);
  }
  function closeAgreementModal() {
    $("agreementModal").hidden = true;
    document.body.style.overflow = "";
  }
  $("agModalBody").addEventListener("scroll", agUpdateProgress);
  window.addEventListener("resize", function () { if (!$("agreementModal").hidden) agUpdateProgress(); });
  $("agBtnLater").addEventListener("click", function () { agLater = true; closeAgreementModal(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || $("agreementModal").hidden) return;
    if (myAgreement && myAgreement.state === "waiting" && !$("agBtnLater").hidden) agLater = true;
    closeAgreementModal();
  });
  $("agBtnConfirm").addEventListener("click", async function () {
    if (!myAgreement || myAgreement.state !== "waiting" || !agScrolled) return;
    var btn = $("agBtnConfirm");
    btn.disabled = true;
    try {
      await api("/api/partner/agreement", { method: "POST", json: true, body: JSON.stringify({ action: "confirm", version: myAgreement.version }) });
      closeAgreementModal();
      await loadAgreement(false);
    } catch (e) {
      if (e && e.message === "changed") {
        // The text was edited a moment ago: show the new wording, to be read again before confirming.
        try { await loadAgreement(false); if (myAgreement && myAgreement.state === "waiting") openAgreementModal(false); else closeAgreementModal(); } catch (e2) {}
      } else {
        btn.disabled = false;
        alert(agT("ag_err", "Could not save your confirmation. Please try again."));
      }
    }
  });

  /* ---------- referrals ----------
     7% of every completed order amount earned by a partner this partner
     referred, accrued as a running cumulative total — see
     functions/api/partner/referrals.js. The link itself is just
     "<origin>/register?ref=<accountId>"; registration (functions/api/register.js)
     reads that ?ref= and stores it as referred_by_partner_id. */
  function refBadgeHtml(p) {
    if (p.status !== "active") {
      return '<span class="badge badge-not_started">' + esc(window.I18N ? I18N.t("ref_awaiting_review") : "Awaiting document review") + "</span>";
    }
    var info = window.TrialInfo ? TrialInfo.compute(p.trialStartedAt, p.trialSimulateEnded) : { state: "not_started" };
    if (info.state === "active" || info.state === "ending") {
      return '<span class="badge badge-pending">' + esc((window.I18N ? I18N.t("ref_trial_day") : "Trial · day") + " " + info.dayNumber + "/" + (window.TrialInfo ? TrialInfo.TRIAL_DAYS : 30)) + "</span>";
    }
    return '<span class="badge badge-active">' + esc(window.I18N ? I18N.t("ref_active") : "Active") + "</span>";
  }
  function renderReferrals() {
    var linkInput = $("refLinkInput");
    if (linkInput) linkInput.value = lastReferrals.accountId ? (window.location.origin + "/register?ref=" + lastReferrals.accountId) : "";

    var list = $("refList");
    if (!list) return;
    if (!lastReferrals.referredPartners.length) {
      list.innerHTML = '<p class="sub" style="margin:0;">' + esc(window.I18N ? I18N.t("ref_none") : "No one yet — share your link above.") + "</p>";
      return;
    }
    list.innerHTML = lastReferrals.referredPartners.map(function (p) {
      var earned = bonusLabel(p.bonusByCurrency);
      return '<div class="ref-row"><div><div class="ref-name">' + esc(p.companyName) + "</div><div class=\"ref-sub\">" + refBadgeHtml(p) + "</div></div>" +
        '<div><div class="ref-amount mono">' + esc(earned) + '</div><div class="ref-amount-label">' +
        esc(window.I18N ? I18N.t("ref_earned_label") : "earned") + "</div></div></div>";
    }).join("");
  }
  async function loadReferrals() {
    try {
      var data = await api("/api/partner/referrals");
      lastReferrals = { accountId: data.accountId, bonusByCurrency: data.bonusByCurrency || {}, referredPartners: data.referredPartners || [] };
      renderReferrals();
      renderFinance(lastOrders);
    } catch (e) { /* non-critical secondary panel */ }
  }
  var refCopyBtn = $("refCopyBtn");
  if (refCopyBtn) {
    refCopyBtn.addEventListener("click", async function () {
      var val = $("refLinkInput").value;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(val);
        var prev = this.textContent;
        this.textContent = window.I18N ? I18N.t("copied_label") : "Copied!";
        var self = this;
        setTimeout(function () { self.textContent = prev; }, 1200);
      } catch (e) { /* clipboard unavailable; ignore */ }
    });
  }

  /* ---------- fleet sub-tabs (Company / Vehicles / Drivers) ---------- */
  $("fleetTabs").querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $("fleetTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
      fleetTab = tab.getAttribute("data-fleet-tab");
      ["vehicles", "drivers"].forEach(function (k) { $("fleetTab-" + k).hidden = k !== fleetTab; });
    });
  });

  $("vehicleCards").addEventListener("click", function (e) {
    var add = e.target.closest("[data-vehicle-add]");
    if (add) { openVehicleForm(null); return; }
    var open = e.target.closest("[data-vehicle-open]");
    if (open) openVehicleForm(Number(open.getAttribute("data-vehicle-open")));
  });
  $("driverCards").addEventListener("click", function (e) {
    var add = e.target.closest("[data-driver-add]");
    if (add) { openDriverForm(null); return; }
    var open = e.target.closest("[data-driver-open]");
    if (open) openDriverForm(Number(open.getAttribute("data-driver-open")));
  });

  /* ---------- vehicle full-page view (add + view/edit) ---------- */
  function openVehicleForm(id) {
    currentForm = { type: "vehicle", id: id };
    if (id == null) pendingUploads.vehicle = {};
    $("fleetListView").hidden = true;
    $("driverFormView").hidden = true;
    $("vehicleFormView").hidden = false;
    $("vfStatus").textContent = "";
    window.scrollTo(0, 0);
    renderVehicleForm();
  }
  function renderVehicleForm() {
    var country = me ? me.country : null;
    var v = currentForm.id ? myFleet.vehicles.filter(function (x) { return x.id === currentForm.id; })[0] : null;

    if (!v) {
      $("vfTitle").textContent = "Add vehicle";
      $("vfStatusBadge").innerHTML = "";
      $("vfMake").value = ""; $("vfPlate").value = "";
      $("vfMake").disabled = false; $("vfPlate").disabled = false;
      $("vfCreateBtn").hidden = false;
      $("vfSaveBtn").hidden = true;
      $("vfDocsSection").hidden = false;
      $("vfDocGrid").innerHTML = pendingGridHtml("vehicle", vehicleDocSlots(country), pendingUploads.vehicle);
      return;
    }

    $("vfTitle").textContent = v.plate || v.make || ("Vehicle #" + v.id);
    $("vfStatusBadge").innerHTML = badge(v.status);
    $("vfMake").value = v.make || ""; $("vfPlate").value = v.plate || "";
    $("vfCreateBtn").hidden = true;
    $("vfSaveBtn").hidden = false;
    $("vfDocsSection").hidden = false;
    $("vfDocGrid").innerHTML = slotGridHtml("vehicle", v.id, vehicleDocSlots(country), v.documents);
  }
  $("vfCreateBtn").addEventListener("click", async function () {
    var make = $("vfMake").value.trim(), plate = $("vfPlate").value.trim();
    if (!plate) { $("vfStatus").textContent = "Plate number is required."; $("vfStatus").className = "status err"; $("vfPlate").focus(); return; }
    this.disabled = true;
    $("vfStatus").textContent = "Creating…";
    $("vfStatus").className = "status";
    try {
      var r = await api("/api/partner/vehicles", { method: "POST", json: true, body: JSON.stringify({ make: make, plate: plate }) });
      currentForm.id = r.id;

      var pending = pendingUploads.vehicle;
      var fields = Object.keys(pending);
      var failed = [];
      for (var i = 0; i < fields.length; i++) {
        var field = fields[i], entry = pending[field];
        try {
          var fd = new FormData();
          fd.append("ownerType", "vehicle");
          fd.append("ownerId", r.id);
          fd.append("field", field);
          fd.append("label", entry.label);
          fd.append("file", entry.file, entry.file.name);
          var res = await fetch("/api/partner/documents", { method: "POST", body: fd });
          if (!res.ok) throw new Error("upload_failed");
        } catch (err) { failed.push(entry.label); }
      }
      pendingUploads.vehicle = {};

      await loadFleet();
      renderVehicleForm();
      if (failed.length) {
        $("vfStatus").textContent = "Vehicle created. Could not upload: " + failed.join(", ") + " — try those again below.";
        $("vfStatus").className = "status err";
      } else {
        $("vfStatus").textContent = "Vehicle created.";
        $("vfStatus").className = "status";
      }
    } catch (e) {
      $("vfStatus").textContent = "Could not create the vehicle. Try again.";
      $("vfStatus").className = "status err";
    } finally { this.disabled = false; }
  });
  $("vfSaveBtn").addEventListener("click", async function () {
    var make = $("vfMake").value.trim(), plate = $("vfPlate").value.trim();
    if (!plate) { $("vfStatus").textContent = "Plate number is required."; $("vfStatus").className = "status err"; $("vfPlate").focus(); return; }
    this.disabled = true;
    try {
      await api("/api/partner/vehicle-update", { method: "POST", json: true, body: JSON.stringify({ id: currentForm.id, make: make, plate: plate }) });
      $("vfStatus").textContent = "Saved.";
      $("vfStatus").className = "status";
      await loadFleet();
      renderVehicleForm();
    } catch (e) {
      $("vfStatus").textContent = "Could not save changes. Try again.";
      $("vfStatus").className = "status err";
    } finally { this.disabled = false; }
  });
  function closeVehicleForm() {
    currentForm = null;
    pendingUploads.vehicle = {};
    $("vehicleFormView").hidden = true;
    $("fleetListView").hidden = false;
  }
  $("vehicleFormBack").addEventListener("click", closeVehicleForm);

  /* ---------- driver full-page view (add + view/edit) ---------- */
  function openDriverForm(id) {
    currentForm = { type: "driver", id: id };
    if (id == null) pendingUploads.driver = {};
    $("fleetListView").hidden = true;
    $("vehicleFormView").hidden = true;
    $("driverFormView").hidden = false;
    $("dfStatus").textContent = "";
    window.scrollTo(0, 0);
    renderDriverForm();
  }
  function renderDriverForm() {
    var country = me ? me.country : null;
    var d = currentForm.id ? myFleet.drivers.filter(function (x) { return x.id === currentForm.id; })[0] : null;

    if (!d) {
      $("dfTitle").textContent = "Add driver";
      $("dfStatusBadge").innerHTML = "";
      $("dfName").value = ""; $("dfPhone").value = ""; $("dfLanguage").value = "";
      $("dfCreateBtn").hidden = false;
      $("dfSaveBtn").hidden = true;
      $("dfDocsSection").hidden = false;
      $("dfDocGrid").innerHTML = pendingGridHtml("driver", slotsFor(country, "driver"), pendingUploads.driver);
      return;
    }

    $("dfTitle").textContent = d.fullName || ("Driver #" + d.id);
    $("dfStatusBadge").innerHTML = badge(d.status);
    $("dfName").value = d.fullName || ""; $("dfPhone").value = d.phone || ""; $("dfLanguage").value = d.language || "";
    $("dfCreateBtn").hidden = true;
    $("dfSaveBtn").hidden = false;
    $("dfDocsSection").hidden = false;
    $("dfDocGrid").innerHTML = slotGridHtml("driver", d.id, slotsFor(country, "driver"), d.documents);
  }
  $("dfCreateBtn").addEventListener("click", async function () {
    var name = $("dfName").value.trim(), phone = $("dfPhone").value.trim(), language = $("dfLanguage").value.trim();
    if (!name) { $("dfStatus").textContent = "Name is required."; $("dfStatus").className = "status err"; $("dfName").focus(); return; }
    this.disabled = true;
    $("dfStatus").textContent = "Creating…";
    $("dfStatus").className = "status";
    try {
      var r = await api("/api/partner/drivers", { method: "POST", json: true, body: JSON.stringify({ fullName: name, phone: phone, language: language }) });
      currentForm.id = r.id;

      var pending = pendingUploads.driver;
      var fields = Object.keys(pending);
      var failed = [];
      for (var i = 0; i < fields.length; i++) {
        var field = fields[i], entry = pending[field];
        try {
          var fd = new FormData();
          fd.append("ownerType", "driver");
          fd.append("ownerId", r.id);
          fd.append("field", field);
          fd.append("label", entry.label);
          fd.append("file", entry.file, entry.file.name);
          var res = await fetch("/api/partner/documents", { method: "POST", body: fd });
          if (!res.ok) throw new Error("upload_failed");
        } catch (err) { failed.push(entry.label); }
      }
      pendingUploads.driver = {};

      await loadFleet();
      renderDriverForm();
      if (failed.length) {
        $("dfStatus").textContent = "Driver created. Could not upload: " + failed.join(", ") + " — try those again below.";
        $("dfStatus").className = "status err";
      } else {
        $("dfStatus").textContent = "Driver created.";
        $("dfStatus").className = "status";
      }
    } catch (e) {
      $("dfStatus").textContent = "Could not create the driver. Try again.";
      $("dfStatus").className = "status err";
    } finally { this.disabled = false; }
  });
  $("dfSaveBtn").addEventListener("click", async function () {
    var name = $("dfName").value.trim(), phone = $("dfPhone").value.trim(), language = $("dfLanguage").value.trim();
    if (!name) { $("dfStatus").textContent = "Name is required."; $("dfStatus").className = "status err"; $("dfName").focus(); return; }
    this.disabled = true;
    try {
      await api("/api/partner/driver-update", { method: "POST", json: true, body: JSON.stringify({ id: currentForm.id, fullName: name, phone: phone, language: language }) });
      $("dfStatus").textContent = "Saved.";
      $("dfStatus").className = "status";
      await loadFleet();
      renderDriverForm();
    } catch (e) {
      $("dfStatus").textContent = "Could not save changes. Try again.";
      $("dfStatus").className = "status err";
    } finally { this.disabled = false; }
  });
  function closeDriverForm() {
    currentForm = null;
    pendingUploads.driver = {};
    $("driverFormView").hidden = true;
    $("fleetListView").hidden = false;
  }
  $("driverFormBack").addEventListener("click", closeDriverForm);

  document.body.addEventListener("change", async function (e) {
    var input = e.target.closest("input[type=file][data-uid]");
    if (!input) return;
    var file = input.files && input.files[0];
    if (!file) return;

    var ownerType = input.getAttribute("data-owner-type");
    var ownerIdAttr = input.getAttribute("data-owner-id");
    var ownerId = ownerIdAttr ? Number(ownerIdAttr) : null;
    var field = input.getAttribute("data-field");
    var label = input.getAttribute("data-label") || field;
    var tile = input.previousElementSibling;

    if (field === "__custom__") {
      var customLabel = window.prompt("Document name:", "Document");
      if (!customLabel || !customLabel.trim()) { input.value = ""; return; }
      label = customLabel.trim().slice(0, 150);
      field = "custom_" + Date.now();
    }

    if (!typeFor(file)) { alert("Unsupported file type. Use PDF, JPG, PNG, WEBP or GIF."); input.value = ""; return; }
    if (file.size > MAX_BYTES) { alert("File larger than 20 MB."); input.value = ""; return; }

    if (tile) tile.classList.add("uploading");
    try {
      var fd = new FormData();
      fd.append("ownerType", ownerType);
      if (ownerId) fd.append("ownerId", ownerId);
      fd.append("field", field);
      fd.append("label", label);
      fd.append("file", file, file.name);
      var res = await fetch("/api/partner/documents", { method: "POST", body: fd });
      if (!res.ok) throw new Error("upload_failed");
      await loadFleet();
    } catch (err) {
      if (tile) tile.classList.remove("uploading");
      input.value = "";
      alert("Upload failed. Try again.");
    }
  });

  // Picking a file on the Add-vehicle/Add-driver screen, before the record exists:
  // just hold onto it in memory and re-render that one tile — it's uploaded for
  // real once "Create vehicle"/"Create driver" is pressed.
  document.body.addEventListener("change", function (e) {
    var input = e.target.closest("input[type=file][data-pending-uid]");
    if (!input) return;
    var file = input.files && input.files[0];
    if (!file) return;

    if (!typeFor(file)) { alert("Unsupported file type. Use PDF, JPG, PNG, WEBP or GIF."); input.value = ""; return; }
    if (file.size > MAX_BYTES) { alert("File larger than 20 MB."); input.value = ""; return; }

    var ownerType = input.getAttribute("data-pending-owner");
    var field = input.getAttribute("data-field");
    var label = input.getAttribute("data-label") || field;
    pendingUploads[ownerType][field] = { file: file, label: label };

    if (ownerType === "vehicle") renderVehicleForm(); else renderDriverForm();
  });

  /* ---------- price list ----------
     The partner can upload their own price list (one file; a new upload
     replaces the old one). Admin can also upload one from the partner card;
     in both cases it is a documents row with owner_type='price_list', so a
     partner who already has a price list on file (from either side) sees no
     banner and no "Incomplete" dot. Endpoint: functions/api/partner/price-list.js */
  var myPriceList = undefined; // undefined = not loaded yet, null = none on file
  var PL_ALLOWED_EXT = ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png"];
  var PL_MAX_BYTES = 20 * 1024 * 1024;

  function plT(key, fallback) { return window.I18N ? I18N.t(key) : fallback; }

  function updatePriceListUI() {
    var needs = myPriceList === null; // only once we know there is none
    if ($("priceListTabDot")) $("priceListTabDot").hidden = !needs;
    if ($("priceListBanner")) $("priceListBanner").hidden = !needs;
  }

  function renderPriceListPanel() {
    var el = $("priceListCard");
    if (!el) return;
    var drop = function () {
      return '<label class="pl-drop" id="priceListDrop" for="priceListFile">' +
        '<span class="pl-drop-ico">' + UPLOAD_ICON + '</span>' +
        '<span class="pl-drop-title">' + esc(plT("pl_drop_title", "Click to upload your price list")) + '</span>' +
        '<span class="pl-drop-hint">' + esc(plT("pl_drop_hint", "PDF, Excel, Word, JPG or PNG · up to 20 MB")) + '</span>' +
        '</label>';
    };
    if (!myPriceList) {
      el.innerHTML = drop() + '<p class="status" id="priceListStatus" role="status" aria-live="polite"></p>';
    } else {
      el.innerHTML = '<div class="pl-row"><div class="doc-row">' +
        '<div class="doc-icon">' + FILE_ICON + '</div>' +
        '<div class="doc-meta"><div class="doc-name">' + esc(myPriceList.filename || "price list") + '</div>' +
        '<div class="doc-sub">' + esc(plT("pl_uploaded_on", "Uploaded")) + " " + esc(fmtDate(myPriceList.uploadedAt)) + '</div></div>' +
        '<span class="badge badge-approved" style="flex:none;">' + esc(plT("pl_on_file", "On file")) + '</span>' +
        '<a class="minibtn" href="/api/partner/file?id=' + myPriceList.id + '" target="_blank" rel="noopener">' + esc(plT("btn_download", "Download")) + '</a>' +
        '</div>' +
        '<label class="minibtn" for="priceListFile" style="cursor:pointer;">' + esc(plT("pl_replace", "Replace file")) + '</label></div>' +
        '<p class="sub" style="margin-top:12px;">' + esc(plT("pl_replace_hint", "You can replace the file at any time.")) + '</p>' +
        '<p class="status" id="priceListStatus" role="status" aria-live="polite"></p>';
    }
    var dz = $("priceListDrop");
    if (dz) {
      ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("drag"); }); });
      ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("drag"); }); });
      dz.addEventListener("drop", function (e) {
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) uploadPriceList(f);
      });
    }
  }

  async function loadPriceList() {
    var data = await api("/api/partner/price-list");
    myPriceList = data.priceList || null;
    updatePriceListUI();
    var st = $("priceListStatus");
    var keep = st ? { text: st.textContent, cls: st.className } : null;
    renderPriceListPanel();
    if (keep && keep.text) { $("priceListStatus").textContent = keep.text; $("priceListStatus").className = keep.cls; }
  }

  async function uploadPriceList(file) {
    var st = $("priceListStatus");
    function say(text, cls) { st = $("priceListStatus"); if (st) { st.textContent = text; st.className = "status" + (cls ? " " + cls : ""); } }
    var ext = (file.name.split(".").pop() || "").toLowerCase();
    if (PL_ALLOWED_EXT.indexOf(ext) === -1) { say(plT("pl_err_type", "This file type is not supported. Use PDF, Excel, Word, JPG or PNG."), "err"); return; }
    if (file.size > PL_MAX_BYTES) { say(plT("pl_err_size", "The file is larger than 20 MB."), "err"); return; }
    if (!file.size) { say(plT("pl_err_generic", "Could not upload the file. Please try again."), "err"); return; }
    say(plT("pl_uploading", "Uploading…"));
    var fd = new FormData();
    fd.append("file", file);
    try {
      var res = await fetch("/api/partner/price-list", { method: "POST", body: fd });
      if (res.status === 401) { window.location.href = "/login.html"; return; }
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        say(data.error === "file_too_large" ? plT("pl_err_size", "The file is larger than 20 MB.")
          : data.error === "invalid_type" ? plT("pl_err_type", "This file type is not supported. Use PDF, Excel, Word, JPG or PNG.")
          : plT("pl_err_generic", "Could not upload the file. Please try again."), "err");
        return;
      }
      await loadPriceList();
      say(plT("pl_saved", "Price list saved."), "ok");
    } catch (e) {
      say(plT("pl_err_generic", "Could not upload the file. Please try again."), "err");
    }
  }

  $("priceListFile").addEventListener("change", function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (f) uploadPriceList(f);
  });
  $("priceListBannerBtn").addEventListener("click", function () {
    var tab = $("mainTabs").querySelector('.tab[data-tab="pricelist"]');
    if (tab) tab.click();
  });

  /* ---------- boot ---------- */
  (async function () {
    // loadMe, loadOrders and loadFleet are independent of each other — a
    // problem in any one of them (a temporary server error, a schema not yet
    // migrated, etc.) must not leave the other panels blank too. loadMe still
    // redirects to /login.html itself on a 401, so that path is unaffected.
    await Promise.all([
      loadMe().catch(function (e) {}),
      loadOrders().catch(function (e) {}),
      loadFleet().catch(function (e) {}),
      loadInvoice().catch(function (e) {}),
      loadReferrals().catch(function (e) {}),
      loadPriceList().catch(function (e) {}),
    ]);
    // After loadMe, so the window opens in the partner's own language.
    loadAgreement(true).catch(function (e) {});
  })();

  /* ---------- live updates: poll orders every 30s, pause while the tab is hidden ----------
     (This used to be every 5s. Each refresh reads from the database, which has a daily limit on rows
     read, so frequent refreshes of tabs left open all day used the limit up. When nobody touches
     the page for 5 minutes it refreshes only every 2 minutes.) */
  var POLL_MS = 30000;
  var IDLE_AFTER_MS = 5 * 60000;
  var IDLE_POLL_MS = 2 * 60000;
  var lastActive = Date.now();
  var lastPollAt = 0;
  ["mousemove", "keydown", "click", "touchstart", "scroll"].forEach(function (ev) {
    document.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true });
  });
  var pollTimer = setInterval(function () {
    if (document.hidden) return;
    var now = Date.now();
    if (now - lastActive > IDLE_AFTER_MS && now - lastPollAt < IDLE_POLL_MS) return;
    lastPollAt = now;
    loadOrders(true);
  }, POLL_MS);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) loadOrders(true);
  });
})();
