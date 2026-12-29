(function () {
  var $ = function (id) { return document.getElementById(id); };
  var secret = "";
  var partners = [];
  var orders = [];
  var detailCache = {};
  var openId = null;
  var openOrderId = null;
  var paxMsgOpenFor = null; // order whose "Passenger message" panel is open
  var renderedOrderDetailId = null; // which order's detail is currently drawn into #odBody
  var STAGE_LABELS = { on_the_way: "On the way", arrived: "Arrived at pickup", in_car: "Passenger on board", dropped_off: "Dropped off" };
  var orderNumberManual = false;
  var bufferManual = false;
  var PAGE_SIZE = 20;
  var partnersPage = 1;
  var partnerCountryTab = ""; // "" = All countries
  var partnerView = "main";   // "main" = common list, "hidden" = partners moved to the Hidden tab
  var notesDraft = {};        // partner id -> note text typed but not saved yet
  var notesPopFor = null;     // partner id whose notes pop-up is open in the Partners list
  var ordersPage = 1;
  var financePage = 1;
  var passengers = [];
  var passengersPage = 1;
  var passengersLoaded = false;
  var agreements = [];            // working-agreement texts (Agreements tab)
  var agEditId = null;            // id of the text being edited, 0 = new, null = none
  var agPicked = {};              // partner id -> agreement id chosen in the dropdown (not yet requested)
  var INVOICE_STATUSES = ["generated", "accepted", "processing", "paid"];
  var INVOICE_STATUS_LABELS = { generated: "Generated", accepted: "Accepted (in work)", processing: "Processing", paid: "Paid" };
  var INVOICE_NEXT_LABELS = { generated: "Accept (in work)", accepted: "Mark processing", processing: "Mark paid" };
  var TRIAL_SIMULATE_ACCOUNT_ID = "id656888"; // testing-only toggle, restricted to this one account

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
  function invStatusBadge(status) {
    return '<span class="badge inv-st-' + esc(status) + '">' + esc(INVOICE_STATUS_LABELS[status] || status) + "</span>";
  }
  // Admin invoice block: status timeline, one "next step" button + Back,
  // and the PDF. The partner sees the status change immediately.
  function invoiceBlockHtml(inv) {
    var cur = Math.max(0, INVOICE_STATUSES.indexOf(inv.status));
    var steps = '<div class="inv-steps">' + INVOICE_STATUSES.map(function (st, i) {
      return '<div class="inv-step' + (i < cur ? " done" : i === cur ? " now" : "") + '">' + esc(INVOICE_STATUS_LABELS[st]) + "</div>";
    }).join("") + "</div>";
    var btns = "";
    if (cur > 0) btns += '<button type="button" class="minibtn" data-invoice-move="' + inv.id + '" data-invoice-to="' + INVOICE_STATUSES[cur - 1] + '">&larr; Back</button>';
    if (cur < INVOICE_STATUSES.length - 1) {
      btns += '<button type="button" class="minibtn ' + (cur === 2 ? "good" : "primary") + '" data-invoice-move="' + inv.id + '" data-invoice-to="' + INVOICE_STATUSES[cur + 1] + '">' + esc(INVOICE_NEXT_LABELS[INVOICE_STATUSES[cur]]) + "</button>";
    } else {
      btns += '<span class="badge inv-st-paid">Paid &#10003;</span>';
    }
    btns += '<button type="button" class="minibtn" data-invoice-pdf="' + inv.id + '">Download PDF</button>';
    return '<div class="block"><div class="block-title">Invoice</div>' +
      '<div class="row-meta">' + esc(inv.invoiceNumber) + " · " + esc(fmtDay(inv.periodStart)) + "–" + esc(fmtDay(inv.periodEnd)) + " · " + invStatusBadge(inv.status) + "</div>" +
      steps +
      '<div style="margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' + btns + "</div></div>";
  }
  function badge(status) {
    return '<span class="badge badge-' + esc(status) + '">' + esc(status) + "</span>";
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
  function fileUrl(id) {
    return "/api/admin/partner-file?secret=" + encodeURIComponent(secret) + "&id=" + id;
  }
  function downloadUrl(id) {
    return fileUrl(id) + "&dl=1";
  }
  // A plain <input type="file"> renders its "Choose file" button and
  // "No file chosen" placeholder in the BROWSER's own UI language (not the
  // page's), so on a Russian-locale browser it shows "Обзор…" regardless of
  // this panel being English-only. This hides the native input and shows our
  // own English label + filename instead, wired up by the shared change
  // listener below (search "file-chooser-name").
  function fileChooserHtml(id, dataAttr, dataVal, accept) {
    return '<label class="minibtn" for="' + id + '" style="cursor:pointer;">Choose file</label>' +
      '<input type="file" id="' + id + '" ' + dataAttr + '="' + dataVal + '" accept="' + accept + '" hidden>' +
      '<span style="font-size:12.5px;color:var(--ink-2);" data-file-chooser-name="' + id + '">No file chosen</span>';
  }

  async function api(path, opts) {
    var sep = path.indexOf("?") === -1 ? "?" : "&";
    var res = await fetch(path + sep + "secret=" + encodeURIComponent(secret), opts);
    if (res.status === 401) throw new Error("unauthorized");
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || "request_failed");
    return data;
  }

  /* ---------- tabs ---------- */
  $("mainTabs").querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $("mainTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
      // Every sidebar tab opens its own first screen: close an open partner card or
      // order detail and scroll to the top (so "Partners" takes you back to the list).
      if (openId != null) closePartnerDetail();
      if (openOrderId != null) { orderDetailReturnTab = "orders"; closeOrderDetail(); }
      window.scrollTo(0, 0);
      document.querySelectorAll(".panel").forEach(function (p) { p.classList.toggle("active", p.id === "panel-" + tab.getAttribute("data-tab")); });
      if (tab.getAttribute("data-tab") === "passengers" && !passengersLoaded) {
        passengersLoaded = true;
        loadPassengers();
      }
      if (tab.getAttribute("data-tab") === "agreements") loadAgreements();
      syncHash();
    });
  });

  // The URL hash records where the admin is, so a page refresh lands in the same
  // place: #orders?sub=accepted&open=123 (Orders tab, "In progress" sub-tab, order
  // 123 open) or #partners?country=ES&open=5. Default values are left out.
  function syncHash() {
    var active = $("mainTabs").querySelector('.tab[aria-pressed="true"]');
    if (!active) return;
    var name = active.getAttribute("data-tab");
    var q = [];
    if (name === "orders") {
      if (orderTab !== "offered") q.push("sub=" + orderTab);
      if (openOrderId != null) q.push("open=" + openOrderId);
    } else if (name === "partners") {
      if (partnerView === "hidden") q.push("view=hidden");
      if (partnerCountryTab) q.push("country=" + encodeURIComponent(partnerCountryTab));
      if (openId != null) q.push("open=" + openId);
    }
    try { history.replaceState(null, "", "#" + name + (q.length ? "?" + q.join("&") : "")); } catch (e) {}
  }

  // Which order / partner to reopen once their data has finished loading.
  var pendingOpenOrderId = null, pendingOpenPartnerId = null;

  // After unlocking, restore the place named in the URL instead of always opening
  // Orders. Runs only once the admin secret is set, because some tabs
  // (Passengers) load their data the first time they're opened.
  function restoreTabFromHash() {
    var parts = (location.hash || "").replace(/^#/, "").split("?");
    var wanted = parts[0].replace(/[^a-z-]/gi, "");
    if (!wanted) return;
    var params = {};
    (parts[1] || "").split("&").forEach(function (kv) {
      var i = kv.split("=");
      if (i[0]) params[i[0]] = decodeURIComponent(i[1] || "");
    });
    if (wanted === "orders") {
      var subBtn = params.sub && $("orderTabs").querySelector('[data-order-tab="' + params.sub.replace(/[^a-z_]/gi, "") + '"]');
      if (subBtn) {
        orderTab = subBtn.getAttribute("data-order-tab");
        $("orderTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === subBtn)); });
      }
      if (Number(params.open)) pendingOpenOrderId = Number(params.open);
    } else if (wanted === "partners") {
      if (params.view === "hidden") partnerView = "hidden";
      if (params.country) partnerCountryTab = params.country;
      if (Number(params.open)) pendingOpenPartnerId = Number(params.open);
    }
    var btn = $("mainTabs").querySelector('[data-tab="' + wanted + '"]');
    if (btn) btn.click();
  }

  /* ---------- order sub-tabs (Not accepted / In progress / Completed / Declined-cancelled) ---------- */
  var orderTab = "offered";
  $("orderTabs").querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $("orderTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
      orderTab = tab.getAttribute("data-order-tab");
      ordersPage = 1;
      renderOrders();
      syncHash();
    });
  });


  /* ---------- partner notes + manual order (admin only) ---------- */
  var NOTE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/></svg>';
  var GRIP_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';

  function noteText(id) {
    if (notesDraft[id] != null) return notesDraft[id];
    var p = partnerById(id);
    return (p && p.notes) || "";
  }
  function noteEditedLabel(id) {
    var p = partnerById(id);
    return p && p.notesAt ? "edited " + fmtDate(p.notesAt) : "no note yet";
  }
  var notesSavedAt = {};      // partner id -> when the note was saved (to show "Saved" for a moment, even after a redraw)
  function noteJustSaved(id) { return !!notesSavedAt[id] && Date.now() - notesSavedAt[id] < 2500; }
  function noteFootHtml(id) {
    return '<span class="note-lock">Only in admin</span><span class="note-edited" data-note-edited>' + esc(noteEditedLabel(id)) + "</span>" +
      '<span class="note-status' + (noteJustSaved(id) ? " ok" : "") + '" data-note-status>' + (noteJustSaved(id) ? "Saved" : "") + "</span>" +
      '<button type="button" class="minibtn good note-save" data-note-save="' + id + '">Save</button>';
  }
  function detailNotesBlockHtml(id) {
    return '<div class="block" data-note-block="' + id + '"><div class="block-title">Notes</div>' +
      '<textarea class="note-field" rows="4" data-note-field="' + id + '" placeholder="Add a note about this partner (only your team sees it)">' + esc(noteText(id)) + "</textarea>" +
      '<div class="note-foot">' + noteFootHtml(id) + "</div></div>";
  }

  // Saves the note typed in a pop-up or in the partner card.
  async function saveNote(id, text, root) {
    var st = root ? root.querySelector("[data-note-status]") : null;
    var btn = root ? root.querySelector("[data-note-save]") : null;
    if (btn) btn.disabled = true;
    if (st) { st.className = "note-status"; st.textContent = "Saving…"; }
    try {
      var r = await api("/api/admin/partner-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: id, notes: text })
      });
      var p = partnerById(id);
      if (p) { p.notes = r.notes || ""; p.notesAt = r.notesAt || null; }
      delete notesDraft[id];
      notesSavedAt[id] = Date.now();
      refreshNoteViews(id);
      renderPartners();   // also redraws the open card, which shows "Saved" from notesSavedAt
      var pop = $("notesPop");
      var popSt = pop && !pop.hidden && Number(pop.getAttribute("data-note-pop")) === id ? pop.querySelector("[data-note-status]") : null;
      if (popSt) { popSt.className = "note-status ok"; popSt.textContent = "Saved"; }
      setTimeout(function () {
        [].forEach.call(document.querySelectorAll("[data-note-status]"), function (el) {
          var host = el.closest("[data-note-block], #notesPop");
          var hid = host && (host.getAttribute("data-note-block") || host.getAttribute("data-note-pop"));
          if (Number(hid) === id && el.textContent === "Saved") { el.className = "note-status"; el.textContent = ""; }
        });
      }, 2600);
    } catch (e) {
      if (st) { st.className = "note-status err"; st.textContent = "Could not save. Try again."; }
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  // Keeps the pop-up and the open card in step after a save.
  function refreshNoteViews(id) {
    [].forEach.call(document.querySelectorAll('[data-note-field="' + id + '"], [data-note-pop-field="' + id + '"]'), function (ta) { ta.value = noteText(id); });
    [].forEach.call(document.querySelectorAll("[data-note-edited]"), function (el) {
      var host = el.closest("[data-note-block], #notesPop");
      var hid = host && (host.getAttribute("data-note-block") || host.getAttribute("data-note-pop"));
      if (Number(hid) === id) el.textContent = noteEditedLabel(id);
    });
  }

  function ensureNotesPop() {
    var el = $("notesPop");
    if (el) return el;
    el = document.createElement("div");
    el.id = "notesPop";
    el.className = "notes-pop";
    el.hidden = true;
    $("partnersListView").appendChild(el);
    return el;
  }
  function openNotesPop(id) {
    var p = partnerById(id);
    if (!p) return;
    notesPopFor = id;
    var el = ensureNotesPop();
    el.setAttribute("data-note-pop", id);
    el.innerHTML = '<div class="notes-pop-head"><span>Notes · ' + esc(p.companyName) + '</span>' +
      '<button type="button" class="notes-pop-x" data-notes-close aria-label="Close">&times;</button></div>' +
      '<textarea class="note-field" rows="5" data-note-pop-field="' + id + '" placeholder="Add a note about this partner (only your team sees it)">' + esc(noteText(id)) + "</textarea>" +
      '<div class="note-foot">' + noteFootHtml(id) + "</div>";
    el.hidden = false;
    positionNotesPop();
    var ta = el.querySelector("textarea");
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }
  function closeNotesPop() {
    notesPopFor = null;
    var el = $("notesPop");
    if (el) el.hidden = true;
  }
  // Puts the pop-up under the row of its partner. Closes it if that row is not on screen any more.
  function positionNotesPop() {
    var el = $("notesPop");
    if (!el || el.hidden || notesPopFor == null) return;
    var row = $("partnersList").querySelector('tr[data-toggle="' + notesPopFor + '"]');
    if (!row || $("partnersListView").hidden) { closeNotesPop(); return; }
    var base = $("partnersListView").getBoundingClientRect();
    var rr = row.getBoundingClientRect();
    var w = Math.min(440, base.width - 16);
    el.style.width = w + "px";
    el.style.top = Math.round(rr.bottom - base.top + 6) + "px";
    // right edge of the row, but never beyond the visible part of the list (narrow screens scroll the table sideways)
    var visRight = Math.min(rr.right, base.right) - base.left;
    var left = Math.max(8, Math.min(Math.round(visRight - w - 8), Math.round(base.width - w - 8)));
    el.style.left = left + "px";
    el.style.setProperty("--arrow-x", Math.max(12, Math.min(w - 24, Math.round(visRight - 8 - 30 - left))) + "px");
  }
  window.addEventListener("resize", positionNotesPop);

  document.addEventListener("input", function (e) {
    var f = e.target.closest("[data-note-field], [data-note-pop-field]");
    if (!f) return;
    var id = Number(f.getAttribute("data-note-field") || f.getAttribute("data-note-pop-field"));
    var p = partnerById(id);
    var saved = (p && p.notes) || "";
    if (f.value === saved) delete notesDraft[id]; else notesDraft[id] = f.value;
    // keep the other copy (card / pop-up) in step while typing
    [].forEach.call(document.querySelectorAll('[data-note-field="' + id + '"], [data-note-pop-field="' + id + '"]'), function (ta) { if (ta !== f) ta.value = f.value; });
    var st = (f.closest("[data-note-block], #notesPop") || document).querySelector("[data-note-status]");
    if (st) { st.className = "note-status"; st.textContent = ""; }
  });
  document.addEventListener("click", function (e) {
    var save = e.target.closest("[data-note-save]");
    if (save) {
      var sid = Number(save.getAttribute("data-note-save"));
      var host = save.closest("[data-note-block], #notesPop");
      var ta = host && host.querySelector("textarea");
      saveNote(sid, ta ? ta.value : noteText(sid), host);
      return;
    }
    if (e.target.closest("[data-notes-close]")) { closeNotesPop(); return; }
    var pop = $("notesPop");
    if (pop && !pop.hidden && !e.target.closest("#notesPop") && !e.target.closest("[data-notes-open]")) closeNotesPop();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && notesPopFor != null) closeNotesPop();
  });

  // Dragging a partner by its handle. Pointer events, so it works with a mouse and with a finger.
  var dragState = null;
  function dragRowAt(x, y) {
    var el = document.elementFromPoint(x, y);
    var tr = el && el.closest ? el.closest("#partnersList tr[data-toggle]") : null;
    return tr;
  }
  function clearDropMarks() {
    [].forEach.call($("partnersList").querySelectorAll(".drop-before, .drop-after"), function (r) { r.classList.remove("drop-before", "drop-after"); });
  }
  function onDragMove(e) {
    if (!dragState) return;
    e.preventDefault();
    var tr = dragRowAt(e.clientX, e.clientY);
    clearDropMarks();
    dragState.target = null;
    if (tr && tr !== dragState.row) {
      var rect = tr.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      tr.classList.add(after ? "drop-after" : "drop-before");
      dragState.target = tr;
      dragState.after = after;
    }
    // scroll the page when the finger / pointer is near the top or bottom edge
    if (e.clientY < 70) window.scrollBy(0, -14);
    else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
  }
  function onDragEnd(e) {
    if (!dragState) return;
    var st = dragState;
    dragState = null;
    document.removeEventListener("pointermove", onDragMove);
    document.removeEventListener("pointerup", onDragEnd);
    document.removeEventListener("pointercancel", onDragEnd);
    document.body.classList.remove("is-dragging");
    clearDropMarks();
    st.row.classList.remove("dragging");
    if (e.type === "pointercancel" || !st.target) return;
    var ids = [].map.call($("partnersList").querySelectorAll("tr[data-toggle]"), function (r) { return Number(r.getAttribute("data-toggle")); });
    var from = ids.indexOf(st.id);
    ids.splice(from, 1);
    var to = ids.indexOf(Number(st.target.getAttribute("data-toggle")));
    ids.splice(st.after ? to + 1 : to, 0, st.id);
    commitPartnerOrder(ids);
  }
  document.addEventListener("pointerdown", function (e) {
    var h = e.target.closest ? e.target.closest("[data-drag-handle]") : null;
    if (!h || (e.pointerType === "mouse" && e.button !== 0)) return;
    var row = h.closest("tr[data-toggle]");
    if (!row) return;
    e.preventDefault();
    dragState = { id: Number(row.getAttribute("data-toggle")), row: row, target: null, after: false };
    row.classList.add("dragging");
    document.body.classList.add("is-dragging");
    document.addEventListener("pointermove", onDragMove, { passive: false });
    document.addEventListener("pointerup", onDragEnd);
    document.addEventListener("pointercancel", onDragEnd);
  });

  // pageIds = the rows of the current page after the move. Everyone not on the page keeps their place.
  async function commitPartnerOrder(pageIds) {
    var onPage = {};
    pageIds.forEach(function (id) { onPage[id] = true; });
    var queue = pageIds.slice();
    var next = partners.map(function (p) { return onPage[p.id] ? partnerById(queue.shift()) : p; });
    partners = next;
    partners.forEach(function (p, i) { p.sortOrder = i + 1; });
    opLastKey = "";
    renderPartners();
    populatePartnerSelect();
    var st = $("partnersStatus");
    try {
      await api("/api/admin/partners-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: partners.map(function (p) { return p.id; }) })
      });
      st.className = "status ok";
      st.textContent = "Order saved";
      setTimeout(function () {
        if (st.textContent === "Order saved") { st.className = "status"; st.textContent = visiblePartners().length + " partner(s)" + (hiddenPartners().length ? ", " + hiddenPartners().length + " hidden" : ""); }
      }, 2000);
    } catch (e) {
      st.className = "status err";
      st.textContent = "Could not save the order. Reloading…";
      loadPartners(true);
    }
  }

  /* ---------- partners ---------- */
  async function loadPartners(silent) {
    if (!silent) {
      $("partnersStatus").textContent = "Loading…";
      $("partnersStatus").className = "status";
    }
    try {
      var data = await api("/api/admin/partners");
      partners = data.partners || [];
      sortPartnersByManualOrder();
      updatePartnersNavBadge();
      updatePartnerViewTabs();
      renderPartnerCountryTabs();
      renderPartners();
      if (pendingOpenPartnerId != null) {
        var reopenPid = pendingOpenPartnerId;
        pendingOpenPartnerId = null;
        if (partners.some(function (x) { return x.id === reopenPid; })) openPartnerDetail(reopenPid);
      }
      populatePartnerSelect();
      populateOrderPartnerFilter();
      populateFinancePartnerFilter();
      renderFinance();
      $("partnersStatus").textContent = visiblePartners().length + " partner(s)" + (hiddenPartners().length ? ", " + hiddenPartners().length + " hidden" : "");
    } catch (e) {
      if (silent) return;
      if (e.message === "unauthorized") {
        $("gateStatus").textContent = "Wrong password.";
        showGate();
      } else {
        $("partnersStatus").textContent = "Could not load partners.";
        $("partnersStatus").className = "status err";
      }
    }
  }

  // Partners in the common list (not hidden). Counters, dots and country tabs only look at these.
  // The team's own order: partners moved by hand come first in that order, everyone else keeps the
  // default order (newest first) after them. Everything that lists partners follows this order.
  function sortPartnersByManualOrder() {
    var idx = {};
    partners.forEach(function (p, i) { idx[p.id] = i; });
    partners.sort(function (a, b) {
      var ao = a.sortOrder == null ? Infinity : a.sortOrder;
      var bo = b.sortOrder == null ? Infinity : b.sortOrder;
      if (ao !== bo) return ao < bo ? -1 : 1;
      return idx[a.id] - idx[b.id];
    });
  }
  function partnerById(id) { return partners.filter(function (x) { return x.id === id; })[0] || null; }
  function isPartnerHidden(id) { var x = partners.filter(function (q) { return q.id === id; })[0]; return !!(x && x.hiddenAt); }
  function visiblePartners() { return partners.filter(function (p) { return !p.hiddenAt; }); }
  function hiddenPartners() { return partners.filter(function (p) { return !!p.hiddenAt; }); }
  function updatePartnerViewTabs() {
    if (!$("partnerViewTabs")) return;
    $("pvCountMain").textContent = visiblePartners().length;
    $("pvCountHidden").textContent = hiddenPartners().length;
    [].forEach.call($("partnerViewTabs").querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-pview") === partnerView));
    });
    $("pvHiddenNote").hidden = partnerView !== "hidden";
    $("partnerCountryTabs").hidden = false;
  }
  if ($("partnerViewTabs")) $("partnerViewTabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-pview]");
    if (!b) return;
    if (partnerView !== b.getAttribute("data-pview")) partnerCountryTab = "";
    partnerView = b.getAttribute("data-pview");
    partnersPage = 1;
    updatePartnerViewTabs();
    renderPartnerCountryTabs();
    renderPartners();
    syncHash();
  });

  // Sidebar badge: how many partners in the common list currently have documents waiting for review.
  function updatePartnersNavBadge() {
    var n = visiblePartners().filter(function (p) { return p.pendingDocs > 0; }).length;
    var el = $("partnersNavBadge");
    el.textContent = n;
    el.hidden = n === 0;
    renderPartnerCountryTabs();
  }

  function matchesPartnerFilter(p) {
    var q = $("fPartnerSearch") ? $("fPartnerSearch").value.trim().toLowerCase() : "";
    if (q) {
      var hay = [p.companyName, p.email, p.accountId].filter(Boolean).join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    var fs = $("fStatus").value, ft = $("fTrialState").value, fo = $("fOrganization").value;
    if (partnerView === "hidden" ? !p.hiddenAt : !!p.hiddenAt) return false;
    if (fs && p.status !== fs) return false;
    if (partnerCountryTab && p.country !== partnerCountryTab) return false;
    if (ft) {
      var info = window.TrialInfo ? TrialInfo.compute(p.trialStartedAt, p.trialSimulateEnded, p.trialDays) : { state: "not_started" };
      if (info.state !== ft) return false;
    }
    if (fo) {
      if (fo === "__none__") { if (p.organization) return false; }
      else if (p.organization !== fo) return false;
    }
    return true;
  }

  function fmtTrialDate(d) {
    if (!d) return "";
    return d.getUTCDate() + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getUTCMonth()] + " " + d.getUTCFullYear();
  }

  // Partner detail: the admin can set this partner's own trial length.
  function trialLengthBlockHtml(p) {
    if (!window.TrialInfo) return "";
    // Older partner-detail responses don't carry trialDays; fall back to the partners list.
    if (p.trialDays === undefined) {
      var tli = partners.find(function (x) { return x.id === p.id; });
      p = Object.assign({}, p, { trialDays: tli ? tli.trialDays : null });
    }
    var info = TrialInfo.compute(p.trialStartedAt, p.trialSimulateEnded, p.trialDays);
    var line = info.state === "not_started"
      ? "The trial has not started yet: it starts with this partner's first completed order."
      : "Started " + fmtTrialDate(info.start) + ", ends " + fmtTrialDate(info.end) + ".";
    return '<div class="block"><div class="block-title">Trial period</div>' +
      '<div class="row-meta" style="margin-bottom:6px;">Leave the field empty for the standard ' + TrialInfo.TRIAL_DAYS + ' days. ' + esc(line) + '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<label style="font-size:12.5px;color:var(--ink-2);">Trial length, days' +
      '<input type="number" min="1" max="365" step="1" data-trial-days="' + p.id + '" value="' + (p.trialDays ? esc(String(p.trialDays)) : "") + '" placeholder="' + TrialInfo.TRIAL_DAYS + '" style="margin-left:6px;width:80px;">' +
      "</label>" +
      '<button type="button" class="minibtn" data-trial-save="' + p.id + '">Save</button>' +
      '<button type="button" class="minibtn" data-trial-reset="' + p.id + '">Reset to ' + TrialInfo.TRIAL_DAYS + '</button>' +
      '<span class="status" id="trialDaysStatus-' + p.id + '" style="margin:0;"></span>' +
      "</div></div>";
  }

  function trialPillHtml(startedAt, forceEnded, days) {
    if (!window.TrialInfo) return "—";
    var info = TrialInfo.compute(startedAt, forceEnded, days);
    if (info.state === "not_started") {
      return '<span class="badge badge-not_started">Not started</span>';
    }
    var label = info.state === "ended" ? "Ended" : "Day " + info.dayNumber + "/" + info.totalDays;
    var pct = Math.max(0, Math.min(100, Math.round((info.dayNumber / info.totalDays) * 100)));
    return '<div class="trial-pill">' +
      '<span class="trial-pill-badge badge badge-' + info.state + '">' + esc(label) + "</span>" +
      '<div class="trial-bar-track" style="width:70px;margin-top:4px;"><div class="trial-bar-fill' +
      (info.state === "ending" ? " ending" : info.state === "ended" ? " ended" : "") +
      '" style="width:' + pct + '%;"></div></div>' +
      "</div>";
  }

  // Builds the country tab row from whatever countries are actually present
  // in the partner list — no fixed list, so it adapts as new countries show
  // up. Counts are absolute (same convention as the order-status tabs): how
  // many partners are in that country overall, ignoring the other filters.
  function renderPartnerCountryTabs() {
    var byCountry = {};
    var inHidden = partnerView === "hidden";
    var shown = inHidden ? hiddenPartners() : visiblePartners();
    shown.forEach(function (p) {
      if (!p.country) return;
      if (!byCountry[p.country]) byCountry[p.country] = { name: p.countryName || p.country, count: 0, review: false };
      byCountry[p.country].count++;
      if (!inHidden && p.pendingDocs > 0) byCountry[p.country].review = true;
    });
    var anyReview = !inHidden && shown.some(function (p) { return p.pendingDocs > 0; });
    var flagHtml = '<i class="tab-flag" title="Documents waiting for review"></i>';
    var codes = Object.keys(byCountry).sort(function (a, b) {
      return byCountry[a].name.localeCompare(byCountry[b].name);
    });
    // Dropping a country that's no longer present (e.g. its only partner was
    // deleted) back to "All" rather than leaving the filter stuck on nothing.
    if (partnerCountryTab && !byCountry[partnerCountryTab]) partnerCountryTab = "";

    var tabsHtml = '<button type="button" class="tab" data-country-tab="" aria-pressed="' + (partnerCountryTab === "" ? "true" : "false") + '">All countries <span class="tab-count">' + shown.length + "</span>" + (anyReview ? flagHtml : "") + "</button>" +
      codes.map(function (code) {
        var c = byCountry[code];
        return '<button type="button" class="tab" data-country-tab="' + esc(code) + '" aria-pressed="' + (partnerCountryTab === code ? "true" : "false") + '">' +
          esc(c.name) + ' <span class="tab-count">' + c.count + "</span>" + (c.review ? flagHtml : "") + "</button>";
      }).join("");
    $("partnerCountryTabs").innerHTML = tabsHtml;
    $("partnerCountryTabs").querySelectorAll(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        $("partnerCountryTabs").querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-pressed", String(t === tab)); });
        partnerCountryTab = tab.getAttribute("data-country-tab");
        partnersPage = 1;
        renderPartners();
        syncHash();
      });
    });
  }

  /* ---------- working agreements ---------- */
  // "**Title.** text" -> bold title; escapes everything else. Lines starting with a bullet stay on their own line.
  function agPointHtml(text) {
    var t = String(text == null ? "" : text);
    var m = /^\*\*([\s\S]+?)\*\*\s*/.exec(t);
    var head = "", rest = t;
    if (m) { head = "<strong>" + esc(m[1]) + "</strong> "; rest = t.slice(m[0].length); }
    return head + esc(rest);
  }
  function agListHtml(points) {
    return '<ol class="ag-points">' + (points || []).map(function (pt) { return "<li>" + agPointHtml(pt) + "</li>"; }).join("") + "</ol>";
  }
  function agreementCellHtml(a) {
    if (!a) return '<span style="color:var(--ink-2);">Not requested</span>';
    if (a.state === "accepted") return '<span class="badge badge-approved">Accepted ' + esc(fmtDay(String(a.acceptedAt || "").replace(" ", "T") + "Z").slice(0, 5)) + "</span>";
    return '<span class="badge badge-pending">Waiting</span>';
  }

  async function loadAgreements() {
    try {
      var r = await api("/api/admin/agreements");
      agreements = r.agreements || [];
    } catch (e) {
      if ($("agStatus")) { $("agStatus").textContent = "Could not load the agreement texts."; $("agStatus").className = "status err"; }
      return;
    }
    if ($("agStatus")) { $("agStatus").textContent = ""; $("agStatus").className = "status"; }
    renderAgList();
    if (agEditId != null && agEditId !== 0 && !agreements.some(function (a) { return a.id === agEditId; })) { agEditId = null; }
    renderAgEditor(true);
    if (openId != null && detailCache[openId]) renderDetail(openId);
  }

  function renderAgList() {
    if (!$("agList")) return;
    if (!agreements.length) { $("agList").innerHTML = '<p class="docrow" style="color:var(--ink-2);margin:6px 0;">No texts yet. Press "+ New text".</p>'; return; }
    $("agList").innerHTML = agreements.map(function (a) {
      return '<button type="button" class="ag-item' + (a.id === agEditId ? " on" : "") + '" data-ag-open="' + a.id + '">' +
        '<span class="ag-item-name">' + esc(a.name) + "</span>" +
        '<span class="ag-item-sub">' + a.points.length + " points · used by " + a.usedBy + (a.waiting ? " · " + a.waiting + " waiting" : "") + "</span></button>";
    }).join("");
  }

  var agDraftPoints = [];
  function renderAgPoints() {
    $("agPoints").innerHTML = agDraftPoints.map(function (txt, i) {
      return '<div class="ag-pt"><span class="ag-pt-n">' + (i + 1) + '</span>' +
        '<textarea rows="3" data-ag-pt="' + i + '" maxlength="4000">' + esc(txt) + "</textarea>" +
        '<div class="ag-pt-btns">' +
        '<button type="button" class="minibtn" data-ag-up="' + i + '"' + (i === 0 ? " disabled" : "") + ' title="Move up">&uarr;</button>' +
        '<button type="button" class="minibtn" data-ag-down="' + i + '"' + (i === agDraftPoints.length - 1 ? " disabled" : "") + ' title="Move down">&darr;</button>' +
        '<button type="button" class="minibtn crit" data-ag-del="' + i + '" title="Delete point">&times;</button>' +
        "</div></div>";
    }).join("");
  }
  function renderAgEditor(keepDraft) {
    if (agEditId == null) { $("agEditor").hidden = true; return; }
    $("agEditor").hidden = false;
    if (!keepDraft || !$("agEditor").getAttribute("data-loaded") || $("agEditor").getAttribute("data-loaded") !== String(agEditId)) {
      var a = agEditId ? agreements.filter(function (x) { return x.id === agEditId; })[0] : null;
      $("agName").value = a ? a.name : "";
      $("agIntro").value = a ? a.intro : "";
      agDraftPoints = a ? a.points.slice() : [""];
      $("agEditor").setAttribute("data-loaded", String(agEditId));
      $("agSaveStatus").textContent = ""; $("agSaveStatus").className = "status";
    }
    $("agDelete").hidden = !agEditId;
    renderAgPoints();
  }
  function openAgEditor(id) {
    agEditId = id;
    $("agEditor").removeAttribute("data-loaded");
    renderAgList();
    renderAgEditor(false);
    if (window.matchMedia && window.matchMedia("(max-width: 800px)").matches) $("agEditor").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function syncAgDraft() {
    [].forEach.call($("agPoints").querySelectorAll("[data-ag-pt]"), function (ta) { agDraftPoints[Number(ta.getAttribute("data-ag-pt"))] = ta.value; });
  }

  $("agList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-ag-open]");
    if (b) openAgEditor(Number(b.getAttribute("data-ag-open")));
  });
  $("agNew").addEventListener("click", function () { openAgEditor(0); });
  $("agAddPoint").addEventListener("click", function () {
    syncAgDraft(); agDraftPoints.push(""); renderAgPoints();
    var tas = $("agPoints").querySelectorAll("textarea"); if (tas.length) tas[tas.length - 1].focus();
  });
  $("agPoints").addEventListener("click", function (e) {
    var up = e.target.closest("[data-ag-up]"), dn = e.target.closest("[data-ag-down]"), del = e.target.closest("[data-ag-del]");
    if (!up && !dn && !del) return;
    syncAgDraft();
    if (up) { var i = Number(up.getAttribute("data-ag-up")); if (i > 0) { var t = agDraftPoints[i - 1]; agDraftPoints[i - 1] = agDraftPoints[i]; agDraftPoints[i] = t; } }
    if (dn) { var j = Number(dn.getAttribute("data-ag-down")); if (j < agDraftPoints.length - 1) { var u = agDraftPoints[j + 1]; agDraftPoints[j + 1] = agDraftPoints[j]; agDraftPoints[j] = u; } }
    if (del) { agDraftPoints.splice(Number(del.getAttribute("data-ag-del")), 1); if (!agDraftPoints.length) agDraftPoints = [""]; }
    renderAgPoints();
  });
  $("agSave").addEventListener("click", async function () {
    syncAgDraft();
    var st = $("agSaveStatus");
    var name = $("agName").value.trim();
    var points = agDraftPoints.map(function (x) { return x.trim(); }).filter(Boolean);
    if (!name) { st.textContent = "Enter a name."; st.className = "status err"; return; }
    if (!points.length) { st.textContent = "Add at least one point."; st.className = "status err"; return; }
    $("agSave").disabled = true;
    try {
      var r = await api("/api/admin/agreements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: agEditId || undefined, name: name, intro: $("agIntro").value, points: points })
      });
      agEditId = r.id || agEditId;
      $("agEditor").removeAttribute("data-loaded");
      await loadAgreements();
      st.textContent = "Saved."; st.className = "status ok";
    } catch (err) {
      st.textContent = "Could not save. Try again."; st.className = "status err";
    } finally {
      $("agSave").disabled = false;
    }
  });
  $("agDelete").addEventListener("click", async function () {
    var a = agreements.filter(function (x) { return x.id === agEditId; })[0];
    if (!a) return;
    if (!confirm('Delete the text "' + a.name + '"? Partners who already accepted it keep their own copy.')) return;
    try {
      await api("/api/admin/agreements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, delete: true })
      });
      agEditId = null; $("agEditor").removeAttribute("data-loaded");
      await loadAgreements();
    } catch (err) {
      $("agSaveStatus").textContent = err.message === "in_use" ? "Someone is still waiting to confirm this text. Withdraw their request first." : "Could not delete. Try again.";
      $("agSaveStatus").className = "status err";
    }
  });

  function showAgView(title, intro, points) {
    $("agViewTitle").textContent = title || "Agreement";
    $("agViewBody").innerHTML = (intro ? '<p class="ag-intro">' + esc(intro) + "</p>" : "") + agListHtml(points);
    $("agViewModal").hidden = false;
  }
  $("agViewClose").addEventListener("click", function () { $("agViewModal").hidden = true; });
  $("agViewModal").addEventListener("click", function (e) { if (e.target === $("agViewModal")) $("agViewModal").hidden = true; });

  function agreementBlockHtml(p, d) {
    var a = d.agreement;
    var h = "";
    if (a && a.state === "accepted") {
      h += '<p class="docrow" style="margin:0 0 6px;"><span class="badge badge-approved">Accepted by partner</span> &middot; ' + esc(fmtDate(a.acceptedAt)) + "</p>" +
        '<p class="docrow" style="color:var(--ink-2);margin:0 0 8px;">' + esc(a.name || "Working agreement") + "</p>" +
        '<button type="button" class="minibtn" data-ag-view="' + p.id + '">View accepted copy</button>';
      return h;
    }
    var chosen = a && a.agreementId ? a.agreementId : (agPicked[p.id] || "");
    var canRequest = p.status === "active";
    h += '<div class="field" style="margin-bottom:10px;"><label for="agSel-' + p.id + '">Agreement text</label>' +
      '<select id="agSel-' + p.id + '" data-ag-select="' + p.id + '">' +
      '<option value="">' + (agreements.length ? "Choose a text&hellip;" : "No texts yet — add one in Agreements") + "</option>" +
      agreements.map(function (x) { return '<option value="' + x.id + '"' + (String(x.id) === String(chosen) ? " selected" : "") + ">" + esc(x.name) + "</option>"; }).join("") +
      "</select></div>" +
      '<label class="sp-switch ag-sw' + (canRequest ? "" : " sp-locked") + '" style="margin-bottom:4px;">' +
      '<input type="checkbox" data-ag-switch="' + p.id + '"' + (a ? " checked" : "") + (canRequest ? "" : " disabled") + ">" +
      '<span class="sp-track"></span><span><b>Request agreement acceptance</b>' +
      '<span class="sp-sub">' + (canRequest ? "The partner sees the text on screen at the next page load and presses Confirm." : "Available once the partner is fully approved.") + "</span></span></label>";
    if (a) h += '<p class="docrow" style="margin:8px 0 0;"><span class="badge badge-pending">Waiting for partner</span> &middot; requested ' + esc(fmtDate(a.requestedAt)) + "</p>";
    h += '<div class="status" id="agBlockStatus-' + p.id + '" style="margin:6px 0 0;"></div>';
    return h;
  }

  function renderPartners() {
    var rows = partners.filter(matchesPartnerFilter);
    if (!rows.length) {
      $("partnersList").innerHTML = '<tr><td colspan="9" class="empty-cell">' + (partnerView === "hidden" ? "No hidden partners." : "No matching partners.") + "</td></tr>";
      $("partnersPager").innerHTML = "";
      closeNotesPop();
      return;
    }
    var pageResult = window.Paginate ? Paginate.slice(rows, partnersPage, PAGE_SIZE) : { page: 1, pages: 1, items: rows };
    partnersPage = pageResult.page;
    $("partnersList").innerHTML = pageResult.items.map(function (p) {
      var flagged = p.pendingDocs > 0 && !p.hiddenAt;   // hidden partners create no notifications
      return '<tr class="data-row' + (flagged ? " row-review" : "") + '" data-toggle="' + p.id + '">' +
        '<td class="col-main"><span class="drag-handle" data-drag-handle title="Drag to arrange partners in your own order" aria-label="Drag to reorder">' + GRIP_ICON + "</span>" + esc(p.companyName) +
        (p.notes ? ' <button type="button" class="note-ico" data-notes-open="' + p.id + '" title="Notes" aria-label="Notes">' + NOTE_ICON + "</button>" : "") +
        (p.referredBy ? ' <span class="badge-referral" title="Referred by ' + esc(p.referredBy.companyName) + '">Referral</span>' : "") +
        (flagged ? '<span class="review-flag"><i></i>' + p.pendingDocs + " to review</span>" : "") + "</td>" +
        '<td class="cell-email" style="user-select:text;cursor:text;">' + esc(p.email) + "</td>" +
        "<td>" + esc(p.countryName || p.country) + "</td>" +
        '<td class="mono">' + esc(fmtDate(p.createdAt)) + "</td>" +
        "<td>" + badge(p.status) + "</td>" +
        "<td>" + trialPillHtml(p.trialStartedAt, p.trialSimulateEnded, p.trialDays) + "</td>" +
        "<td>" + (p.organization ? esc(p.organization) : '<span style="color:var(--ink-2);">—</span>') + "</td>" +
        "<td>" + agreementCellHtml(p.agreement) + "</td>" +
        (p.hiddenAt
          ? '<td class="col-chev" style="white-space:nowrap;"><button type="button" class="minibtn good" data-partner-unhide="' + p.id + '" title="Hidden on ' + esc(fmtDate(p.hiddenAt)) + '">Return to pool</button></td>'
          : '<td class="col-chev">›</td>') +
        "</tr>";
    }).join("");
    $("partnersPager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages) : "";
    if (openId != null) renderDetail(openId);
    positionNotesPop();
  }

  // One-off catch-up: push every existing partner to the Google Sheet (in chunks of 15).
  $("btnSheetSync").addEventListener("click", async function () {
    var btn = $("btnSheetSync"), st = $("sheetSyncStatus");
    if (!confirm("Mark ALL partners in the Google Sheet now? Rows of registered partners turn yellow, and rows of partners who already took an order turn turquoise. It is safe to run again.")) return;
    btn.disabled = true;
    st.className = "status";
    var offset = 0, matched = 0, total = 0, missing = [], fuzzy = [];
    try {
      while (true) {
        st.textContent = "Syncing… " + offset + (total ? " / " + total : "");
        var r = await api("/api/admin/sheet-sync-all", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ offset: offset, limit: 15 })
        });
        total = r.total;
        matched += r.matched || 0;
        missing = missing.concat(r.missing || []);
        fuzzy = fuzzy.concat(r.fuzzy || []);
        offset = r.nextOffset;
        if (r.done) break;
      }
      st.className = "status ok";
      st.textContent = "Done: " + total + " partner(s) checked, " + matched + " row(s) updated in the sheet." +
        (fuzzy.length ? " Matched by company name/domain (e-mail differs): " + fuzzy.join(", ") + "." : "") +
        (missing.length ? " Not found in the sheet: " + missing.join(", ") + "." : "");
    } catch (err) {
      st.className = "status err";
      st.textContent = err.message === "sheet_not_configured" ? "Google Sheet is not connected (SHEET_WEBHOOK_URL is not set)."
        : "Sync stopped at " + offset + (total ? " / " + total : "") + " (" + err.message + "). Run again — it is safe.";
    } finally {
      btn.disabled = false;
    }
  });

  async function setPartnerHidden(pid, hidden) {
    await api("/api/admin/partner-hide", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: pid, hidden: !!hidden })
    });
    await loadPartners(true);
  }
  $("partnersList").addEventListener("click", async function (e) {
    var noteBtn = e.target.closest("[data-notes-open]");
    if (noteBtn) {
      e.stopPropagation();
      var nid = Number(noteBtn.getAttribute("data-notes-open"));
      if (notesPopFor === nid && !$("notesPop").hidden) closeNotesPop(); else openNotesPop(nid);
      return;
    }
    if (e.target.closest("[data-drag-handle]")) return;
    var unhide = e.target.closest("[data-partner-unhide]");
    if (unhide) {
      e.stopPropagation();
      unhide.disabled = true;
      try { await setPartnerHidden(Number(unhide.getAttribute("data-partner-unhide")), false); }
      catch (err) { unhide.disabled = false; alert("Could not return the partner. Try again."); }
      return;
    }
    var toggle = e.target.closest("[data-toggle]");
    if (!toggle) return;
    var pid = Number(toggle.getAttribute("data-toggle"));
    function hasSelection() { var sel = window.getSelection && window.getSelection(); return !!(sel && String(sel).length); }
    // Text was just selected (e.g. dragging over the e-mail to copy it) — don't open the card.
    if (hasSelection()) return;
    // E-mail cell: wait a moment so a double/triple click (select word / whole address) can win.
    if (e.target.closest(".cell-email")) {
      clearTimeout(window.__partnerOpenTimer);
      if (e.detail > 1) return;
      window.__partnerOpenTimer = setTimeout(function () { if (!hasSelection()) openPartnerDetail(pid); }, 300);
      return;
    }
    openPartnerDetail(pid);
  });

  // Opens the full-page partner detail view in place of the list — same
  // pattern as the partner-side Orders tab (openOrderDetail/closeOrderDetail
  // in partner-dashboard.js): the list hides, the detail view takes over the
  // whole panel with a "← Back" button, instead of expanding inline in the
  // table. Paints instantly from whatever we already have in `partners`
  // (company name + status), then renderDetail() fills in the rest once the
  // full detail has loaded (or instantly from detailCache, if already warm).
  function openPartnerDetail(id) {
    var quick = partners.filter(function (x) { return x.id === id; })[0];
    openId = id;
    $("pdTitle").textContent = quick ? quick.companyName : "Partner";
    $("pdStatusBadge").innerHTML = quick ? badge(quick.status) : "";
    $("partnersListView").hidden = true;
    $("partnerDetailView").hidden = false;
    window.scrollTo(0, 0);
    renderDetail(id);
    syncHash();
  }
  function closePartnerDetail() {
    openId = null;
    $("partnerDetailView").hidden = true;
    $("partnersListView").hidden = false;
    syncHash();
  }
  if ($("pdBack")) $("pdBack").addEventListener("click", closePartnerDetail);
  // "Open partner" next to "Referred by": jump to the referring partner's card.
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-open-referrer]");
    if (!b) return;
    var rid = Number(b.getAttribute("data-open-referrer"));
    if (rid) openPartnerDetail(rid);
  });

  async function renderDetail(id) {
    var el = $("pdBody");
    if (!el || openId !== id) return;
    if (!detailCache[id]) {
      el.innerHTML = "Loading…";
      try {
        detailCache[id] = await api("/api/admin/partner-detail?id=" + id);
      } catch (e) {
        el.innerHTML = "Could not load details.";
        return;
      }
      if (openId !== id) return; // navigated away (e.g. clicked Back) while this was loading
    }
    var d = detailCache[id];
    var p = d.partner;
    $("pdTitle").textContent = p.companyName;
    $("pdStatusBadge").innerHTML = badge(p.status) + (isPartnerHidden(p.id) ? ' <span class="badge badge-not_started">Hidden</span>' : "");


    function docList(docs, noFlag) {
      if (!docs.length) return '<p class="docrow" style="color:var(--ink-2);">No documents.</p>';
      return docs.map(function (doc) {
        return '<div class="docrow' + (!noFlag && doc.status === "pending" ? " docrow-new" : "") + '"><div class="docrow-main">' + esc(doc.label) +
          ' · <a href="' + fileUrl(doc.id) + '" target="_blank" rel="noopener">' + esc(doc.filename || "file") + "</a>" +
          ' · <a href="' + downloadUrl(doc.id) + '" download>Download</a> ' + badge(doc.status) + "</div>" +
          '<div class="docrow-actions">' +
          '<button type="button" class="minibtn good" data-doc-approve="' + doc.id + '">Approve</button>' +
          '<button type="button" class="minibtn crit" data-doc-reject="' + doc.id + '">Reject</button>' +
          "</div></div>";
      }).join("");
    }

    var vehicleBlocks = d.vehicles.map(function (v, i) {
      var sub = [v.make, v.category].filter(Boolean).join(", ");
      return '<div class="block"><div class="block-title">Vehicle ' + (i + 1) + (v.plate ? " — " + esc(v.plate) : "") + (sub ? " (" + esc(sub) + ")" : "") + "</div>" + docList(v.documents) + "</div>";
    }).join("");
    var driverBlocks = d.drivers.map(function (dr, i) {
      var sub = [dr.phone, dr.language].filter(Boolean).join(" · ");
      return '<div class="block"><div class="block-title">Driver ' + (i + 1) + (dr.fullName ? " — " + esc(dr.fullName) : "") + (sub ? " (" + esc(sub) + ")" : "") + "</div>" + docList(dr.documents) + "</div>";
    }).join("");

    var reviewDocs = [].concat(d.company.documents, d.other.documents, d.contract.documents,
      [].concat.apply([], d.vehicles.map(function (v) { return v.documents; })),
      [].concat.apply([], d.drivers.map(function (dr) { return dr.documents; })));
    var pendingCount = reviewDocs.filter(function (doc) { return doc.status === "pending"; }).length;
    var reviewBanner = pendingCount
      ? '<div class="review-banner"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 6v4.5M10 13.4h.01" stroke-linecap="round"/></svg>' +
        "<span>" + pendingCount + (pendingCount === 1 ? " document" : " documents") + " waiting for review</span>" +
        '<span class="status" data-bulk-status style="margin:0 0 0 auto;"></span>' +
        '<button type="button" class="minibtn good" data-bulk-approve="' + p.id + '" title="Downloads every document waiting for review to your download folder and approves it">Download new &amp; approve</button></div>'
      : "";

    el.innerHTML = reviewBanner +
      '<div class="block"><div class="block-title">Contact</div>' +
      '<div class="row-meta">' + esc(p.contactName || "—") + (p.phone ? " · " + esc(p.phone) : "") + (p.accountId ? ' · <span class="mono">' + esc(p.accountId) + "</span>" : "") + "</div>" +
      (p.serviceCity || (p.airports && p.airports.length) ? '<div class="row-meta">' + esc(p.serviceCity || "") + (p.airports && p.airports.length ? (p.serviceCity ? " · " : "") + "Airports: " + esc(p.airports.join(", ")) : "") + "</div>" : "") +
      '<div class="row-meta">Registered ' + esc(fmtDate(p.createdAt)) + (p.activatedAt ? " · activated " + esc(fmtDate(p.activatedAt)) : "") + "</div>" +
      (p.referredBy ? '<div class="row-meta ref-line"><span class="badge-referral">Referral</span> Referred by <b>' + esc(p.referredBy.companyName || "—") + '</b>' + (p.referredBy.accountId ? ' · <span class="mono">' + esc(p.referredBy.accountId) + '</span>' : "") + ' <button type="button" class="minibtn" data-open-referrer="' + p.referredBy.id + '">Open partner</button></div>' : "") +
      (p.status === "pending" ? '<div class="row-meta">Account can sign in, but documents are not yet reviewed — it will not receive orders until activated.</div>' : "") +
      (p.adminNote ? '<div class="row-meta">Note: ' + esc(p.adminNote) + "</div>" : "") +
      '<div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<label style="font-size:12.5px;color:var(--ink-2);">Organization' +
      '<select data-organization-select="' + p.id + '" style="margin-left:6px;width:170px;">' +
      '<option value="">—</option>' +
      '<option value="ShuttleDirect"' + (p.organization === "ShuttleDirect" ? " selected" : "") + '>ShuttleDirect</option>' +
      '<option value="Mozio"' + (p.organization === "Mozio" ? " selected" : "") + '>Mozio</option>' +
      "</select></label>" +
      '<button type="button" class="minibtn" data-organization-save="' + p.id + '">Save</button>' +
      "</div>" +
      '<div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<label style="font-size:12.5px;color:var(--ink-2);">WhatsApp group ID' +
      '<input type="text" data-wa-group="' + p.id + '" value="' + esc(p.whatsappGroupId || "") + '" placeholder="1203630xxxxxxxx@g.us" style="margin-left:6px;width:230px;">' +
      "</label>" +
      '<button type="button" class="minibtn" data-wa-save="' + p.id + '">Save</button>' +
      '<label style="font-size:12.5px;color:var(--ink-2);margin-left:6px;">Sends from' +
      '<select data-wa-instance="' + p.id + '" style="margin-left:6px;">' +
      [["0", "Auto (rotate)"], ["1", "Number 1"], ["2", "Number 2"], ["3", "Number 3"], ["-1", "Off (no WhatsApp)"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (String(p.whatsappInstance || 0) === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select></label>" +
      '<button type="button" class="minibtn" data-wa-pick="' + p.id + '">Find group</button>' +
      '<button type="button" class="minibtn" data-wa-test="' + p.id + '">Send test</button>' +
      '<span class="status" data-wa-status="' + p.id + '" style="margin:0;"></span>' +
      "</div>" +
      '<div data-wa-list="' + p.id + '"></div>' +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button type="button" class="minibtn good" data-partner-approve="' + p.id + '">Activate account</button>' +
      '<button type="button" class="minibtn crit" data-partner-reject="' + p.id + '">Block account</button>' +
      (isPartnerHidden(p.id)
        ? '<button type="button" class="minibtn good" data-partner-hide="' + p.id + '" data-hidden="1">Return to pool</button>'
        : '<button type="button" class="minibtn" data-partner-hide="' + p.id + '" data-hidden="0" data-partner-name="' + esc(p.companyName) + '">Hide from list</button>') +
      '<button type="button" class="minibtn ghost-crit" data-partner-delete="' + p.id + '" data-partner-name="' + esc(p.companyName) + '" style="margin-left:auto;">Delete partner</button>' +
      "</div></div>" + detailNotesBlockHtml(p.id) +
      '<div class="block"><div class="block-title">Billing &amp; payment</div>' +
      '<div class="row-meta" style="margin-bottom:6px;">Payment details (editable here, or by the partner in their own account — same record, last save wins)</div>' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      '<label style="font-size:12.5px;color:var(--ink-2);">Account holder' +
      '<input type="text" data-pay-holder="' + p.id + '" value="' + esc(p.payAccountHolder || "") + '" placeholder="Account holder name" style="margin-left:6px;width:160px;">' +
      "</label>" +
      '<label style="font-size:12.5px;color:var(--ink-2);">Bank name' +
      '<input type="text" data-pay-bank="' + p.id + '" value="' + esc(p.payBankName || "") + '" placeholder="Bank name" style="margin-left:6px;width:140px;">' +
      "</label>" +
      "</div>" +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;">' +
      '<label style="font-size:12.5px;color:var(--ink-2);">IBAN / account number' +
      '<input type="text" data-pay-account="' + p.id + '" value="' + esc(p.payAccountNumber || "") + '" placeholder="IBAN or account number" style="margin-left:6px;width:170px;">' +
      "</label>" +
      '<label style="font-size:12.5px;color:var(--ink-2);">SWIFT/BIC' +
      '<input type="text" data-pay-swift="' + p.id + '" value="' + esc(p.paySwift || "") + '" placeholder="SWIFT" style="margin-left:6px;width:100px;">' +
      "</label>" +
      '<label style="font-size:12.5px;color:var(--ink-2);">Currency' +
      '<input type="text" data-pay-currency="' + p.id + '" value="' + esc(p.payCurrency || "") + '" placeholder="EUR" style="margin-left:6px;width:70px;">' +
      "</label>" +
      '<button type="button" class="minibtn" data-pay-save="' + p.id + '">Save</button>' +
      "</div>" +
      (p.accountId === TRIAL_SIMULATE_ACCOUNT_ID
        ? '<div style="margin-top:10px;display:flex;align-items:center;gap:8px;">' +
          '<label class="toggle-switch"><input type="checkbox" data-trial-simulate="' + p.id + '"' + (p.trialSimulateEnded ? " checked" : "") + '><span class="slider"></span></label>' +
          '<span style="font-size:12.5px;color:var(--ink-2);">Simulate trial ended (testing only — this account)</span>' +
          "</div>"
        : "") +
      "</div>" +
      trialLengthBlockHtml(p) +
      '<div class="block"><div class="block-title">Passenger data</div>' +
      '<div style="display:flex;align-items:flex-start;gap:12px;">' +
      '<label class="toggle-switch" style="flex:none;margin-top:2px;"><input type="checkbox" data-hide-pax="' + p.id + '"' + (p.hidePassengerData ? " checked" : "") + '><span class="slider"></span></label>' +
      '<div><div style="font-weight:600;">Hide passenger data in completed trips</div>' +
      '<div style="font-size:12.5px;color:var(--ink-2);margin-top:2px;max-width:60ch;">Name, phone and notes are hidden from this partner in all completed trips, including ones completed later. Trips that are still open stay visible. Turn it off to show the data again.</div>' +
      '<div class="status" id="hidePaxStatus-' + p.id + '" style="margin:6px 0 0;"></div></div>' +
      "</div></div>" +
      '<div class="block"><div class="block-title">Contract</div>' +
      agreementBlockHtml(p, d) +
      (d.contract.documents.length
        ? '<div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line);"><div style="font-size:12.5px;color:var(--ink-2);margin-bottom:4px;">Contract file uploaded earlier</div>' +
          docList(d.contract.documents) +
          (!p.contractConfirmExempt
            ? '<p class="docrow" style="color:var(--ink-2);margin-top:2px;">' +
              (d.contract.documents[0].confirmedAt
                ? '<span class="badge badge-approved">Confirmed by partner</span> &middot; ' + esc(fmtDate(d.contract.documents[0].confirmedAt))
                : '<span class="badge badge-pending">Not yet confirmed by partner</span>') +
              "</p>"
            : "") +
          "</div>"
        : "") +
      "</div>" +
      '<div class="block"><div class="block-title">Price list</div>' +
      (d.priceList.documents.length ? docList(d.priceList.documents, true) : '<p class="docrow" style="color:var(--ink-2);">Not uploaded yet.</p>') +
      '<div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
      fileChooserHtml("price-list-file-" + p.id, "data-price-list-file", p.id, ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png") +
      '<button type="button" class="minibtn" data-price-list-upload="' + p.id + '">Upload price list</button>' +
      "</div></div>" +
      (d.invoice ? invoiceBlockHtml(d.invoice) : "") +
      '<div class="block"><div class="block-title">Company documents</div>' + docList(d.company.documents) + "</div>" +
      vehicleBlocks +
      driverBlocks +
      (d.other.documents.length ? '<div class="block"><div class="block-title">Other</div>' + docList(d.other.documents) + "</div>" : "");

    // Keep the list flag and sidebar badge in step with what this fresh detail
    // data says (e.g. right after approving/rejecting a document). Re-rendering
    // the list only when the count actually changed also ends the loop, since
    // renderPartners() re-renders the open detail.
    var listed = partners.filter(function (x) { return x.id === id; })[0];
    if (listed && listed.pendingDocs !== pendingCount) {
      listed.pendingDocs = pendingCount;
      updatePartnersNavBadge();
      renderPartners();
    }
  }

  // Re-fetches a partner's detail data after some change (approving a
  // document, saving billing info, uploading a file, ...) WITHOUT blanking
  // the open panel to "Loading…" first. Deleting the cache and calling
  // renderDetail() directly used to do that, and since the panel is nested
  // inside the scrolling .dash-main, briefly collapsing it down to one line
  // of text shrinks the scroll container mid-fetch, which makes the browser
  // clamp the admin's scroll position back up — this is the "approving a
  // document scrolls me to the top" bug. Keeping the stale content on screen
  // until the fresh data is ready (then swapping in one go) avoids that
  // collapse entirely.
  async function refreshDetail(id) {
    if (id == null) return;
    try {
      detailCache[id] = await api("/api/admin/partner-detail?id=" + id);
    } catch (e) {
      return; // keep showing the stale content rather than erroring out
    }
    if (openId === id) renderDetail(id); // re-renders from the now-fresh cache, no extra network call
  }

  $("partnerDetailView").addEventListener("click", async function (e) {
    var approveDoc = e.target.closest("[data-doc-approve]");
    var rejectDoc = e.target.closest("[data-doc-reject]");
    var approveP = e.target.closest("[data-partner-approve]");
    var rejectP = e.target.closest("[data-partner-reject]");
    var deleteP = e.target.closest("[data-partner-delete]");
    var hideP = e.target.closest("[data-partner-hide]");
    if (!approveDoc && !rejectDoc && !approveP && !rejectP && !deleteP && !hideP) return;
    e.stopPropagation();

    if (hideP) {
      var hpid = Number(hideP.getAttribute("data-partner-hide"));
      var goHidden = hideP.getAttribute("data-hidden") !== "1";
      hideP.disabled = true;
      try {
        await setPartnerHidden(hpid, goHidden);
        if (goHidden) {
          closePartnerDetail();
          $("partnersStatus").textContent += " · \"" + (hideP.getAttribute("data-partner-name") || "Partner") + "\" hidden: see the Hidden tab";
          $("partnersStatus").className = "status";
        }
        else { refreshDetail(hpid); }
      } catch (err) {
        hideP.disabled = false;
        alert("Could not save. Try again.");
      }
      return;
    }

    if (deleteP) {
      var delPid = Number(deleteP.getAttribute("data-partner-delete"));
      var delPname = deleteP.getAttribute("data-partner-name") || "";
      var typed = prompt(
        "This permanently deletes \"" + delPname + "\" and all of their vehicles, drivers, documents and orders. " +
        "This cannot be undone.\n\nType the company name exactly to confirm:"
      );
      if (typed === null) return;
      if (typed.trim() !== delPname.trim()) {
        alert("Name didn't match — nothing was deleted.");
        return;
      }
      try {
        await api("/api/admin/partner-delete", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: delPid })
        });
        delete detailCache[delPid];
        closePartnerDetail();
        await loadPartners();
      } catch (err) {
        alert("Could not delete the partner.");
      }
      return;
    }

    try {
      if (approveDoc || rejectDoc) {
        var docId = (approveDoc || rejectDoc).getAttribute(approveDoc ? "data-doc-approve" : "data-doc-reject");
        await api("/api/admin/document-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: Number(docId), status: approveDoc ? "approved" : "rejected" })
        });
        refreshDetail(openId);
      } else {
        var pid = Number((approveP || rejectP).getAttribute(approveP ? "data-partner-approve" : "data-partner-reject"));
        await api("/api/admin/partner-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: pid, status: approveP ? "active" : "blocked" })
        });
        // Leave detailCache[pid] alone (its panel was already open, so it's
        // already populated) rather than deleting it — loadPartners() below
        // rebuilds the table and would otherwise re-render this partner's
        // open detail panel from an empty cache, blanking it to "Loading…"
        // for a moment and yanking the admin's scroll position. refreshDetail
        // then quietly swaps in the truly fresh copy once it's fetched.
        openId = pid;
        await loadPartners();
        refreshDetail(pid);
      }
    } catch (err) {
      alert("Could not update. Try again.");
    }
  });


  /* ---------- Download new documents & approve them (per partner) ---------- */
  var bulkBusy = false;
  function safeFileName(s) {
    return String(s || "").replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150);
  }
  // Every document of this partner that is still waiting for review, with the
  // owner (company / vehicle plate / driver name) it belongs to.
  function collectPendingDocs(d) {
    var out = [];
    function add(docs, owner) {
      (docs || []).forEach(function (doc) { if (doc.status === "pending") out.push({ doc: doc, owner: owner }); });
    }
    add(d.company.documents, "");
    // Contract documents are not downloaded here (review them separately).
    add(d.other.documents, "Other");
    d.vehicles.forEach(function (v, i) { add(v.documents, "Vehicle " + (v.plate || (i + 1))); });
    d.drivers.forEach(function (dr, i) { add(dr.documents, "Driver " + (dr.fullName || (i + 1))); });
    return out;
  }
  // Saves a blob as a normal browser download (goes to the browser's download folder).
  function saveBlobAs(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name; a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 15000);
  }
  function bulkStatus(text, isErr) {
    var el = document.querySelector("[data-bulk-status]");
    if (!el) return;
    el.textContent = text;
    el.style.color = isErr ? "var(--crit-ink, #b42318)" : "";
  }
  $("partnerDetailView").addEventListener("click", async function (e) {
    var btn = e.target.closest("[data-bulk-approve]");
    if (!btn) return;
    e.stopPropagation();
    if (bulkBusy) return;
    var pid = Number(btn.getAttribute("data-bulk-approve"));
    var d = detailCache[pid];
    if (!d) return;
    var items = collectPendingDocs(d);
    if (!items.length) { bulkStatus("Nothing to download: no documents waiting for review."); return; }
    bulkBusy = true;
    btn.disabled = true;
    var company = d.partner.companyName || "Partner";
    var done = 0, failed = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i], doc = it.doc;
      bulkStatus("Downloading " + (i + 1) + " of " + items.length + "…");
      try {
        var res = await fetch(downloadUrl(doc.id));
        if (!res.ok) throw new Error("download_failed");
        var blob = await res.blob();
        var name = safeFileName([company, it.owner, doc.label, doc.filename || "file"].filter(Boolean).join(" - "));
        saveBlobAs(blob, name);
        // Approve only after the file has been received.
        await api("/api/admin/document-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: doc.id, status: "approved" })
        });
        done++;
      } catch (err) {
        failed.push((doc.label || "document") + " (" + (doc.filename || "file") + ")");
      }
      await new Promise(function (r) { setTimeout(r, 600); });
    }
    bulkBusy = false;
    await refreshDetail(pid);
    // The detail was re-rendered, so the button/status are new elements now.
    bulkStatus("");
    var summary = "Downloaded and approved: " + done + (failed.length ? ". Failed (left for review): " + failed.join(", ") : ".");
    var host = document.querySelector("#pdBody .block-title");
    var note = document.createElement("div");
    note.className = "row-meta";
    note.style.cssText = "margin:0 0 12px;font-weight:600;" + (failed.length ? "color:var(--crit-ink,#b42318);" : "");
    note.textContent = summary;
    var body = $("pdBody");
    if (body) body.insertBefore(note, body.firstChild);
  });

  function wirePagerContainer(containerId, getPage, setPage, rerender) {
    var el = $(containerId);
    if (!el || el.__wired) return;
    el.__wired = true;
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-pager-prev]")) { setPage(Math.max(1, getPage() - 1)); rerender(); }
      else if (e.target.closest("[data-pager-next]")) { setPage(getPage() + 1); rerender(); }
    });
  }
  wirePagerContainer("partnersPager", function () { return partnersPage; }, function (p) { partnersPage = p; }, renderPartners);

  if ($("fPartnerSearch")) $("fPartnerSearch").addEventListener("input", function () { partnersPage = 1; renderPartners(); });
  $("fStatus").addEventListener("change", function () { partnersPage = 1; renderPartners(); });
  $("fTrialState").addEventListener("change", function () { partnersPage = 1; renderPartners(); });
  $("fOrganization").addEventListener("change", function () { partnersPage = 1; renderPartners(); });

  $("partnerDetailView").addEventListener("click", async function (e) {
    var saveOrg = e.target.closest("[data-organization-save]");
    if (!saveOrg) return;
    e.stopPropagation();
    var pid = Number(saveOrg.getAttribute("data-organization-save"));
    var sel = document.querySelector('[data-organization-select="' + pid + '"]');
    var organization = sel ? sel.value : "";
    try {
      await api("/api/admin/partner-organization", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid, organization: organization })
      });
      var p = partners.filter(function (x) { return x.id === pid; })[0];
      if (p) p.organization = organization || null;
      if (detailCache[pid]) detailCache[pid].partner.organization = organization || null;
      renderPartners();
    } catch (err) {
      alert("Could not save the organization. Try again.");
    }
  });

  /* ---------- WhatsApp group (per partner) ---------- */
  $("partnerDetailView").addEventListener("click", async function (e) {
    var save = e.target.closest("[data-wa-save]");
    var pick = e.target.closest("[data-wa-pick]");
    var test = e.target.closest("[data-wa-test]");
    var choose = e.target.closest("[data-wa-choose]");
    if (!save && !pick && !test && !choose) return;
    e.stopPropagation();
    var pid = Number((save || pick || test || choose).getAttribute(save ? "data-wa-save" : pick ? "data-wa-pick" : test ? "data-wa-test" : "data-wa-pid"));
    var input = document.querySelector('[data-wa-group="' + pid + '"]');
    var st = document.querySelector('[data-wa-status="' + pid + '"]');
    var listEl = document.querySelector('[data-wa-list="' + pid + '"]');
    function say(t, cls) { if (st) { st.textContent = t; st.className = "status" + (cls ? " " + cls : ""); } }
    async function saveGroup(val) {
      var r = await api("/api/admin/whatsapp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid, groupId: val })
      });
      if (input) input.value = r.groupId || "";
      if (detailCache[pid]) detailCache[pid].partner.whatsappGroupId = r.groupId || "";
      return r;
    }
    try {
      if (choose) {
        say("Saving…");
        await saveGroup(choose.getAttribute("data-wa-choose"));
        if (listEl) listEl.innerHTML = "";
        say("Group saved.", "ok");
      } else if (save) {
        say("Saving…");
        await saveGroup(input ? input.value.trim() : "");
        say(input && input.value.trim() ? "Saved." : "Removed.", "ok");
      } else if (test) {
        say("Sending test…");
        var t = await api("/api/admin/whatsapp", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: pid, test: true })
        });
        if (t.ok) say("Test sent from number #" + t.instance + ".", "ok");
        else say("Not sent: " + (t.errors || []).join(" | "), "err");
      } else if (pick) {
        say("Loading groups…");
        var g = await api("/api/admin/whatsapp?action=groups");
        var p = partners.filter(function (x) { return x.id === pid; })[0];
        var words = ((p && p.companyName) || "").toLowerCase().split(/[^a-z0-9а-яё]+/).filter(function (w) { return w.length > 2; });
        function score(n) { n = (n || "").toLowerCase(); return words.filter(function (w) { return n.indexOf(w) !== -1; }).length; }
        var gs = g.groups.slice().sort(function (a, b) { return score(b.name) - score(a.name) || (a.name || "").localeCompare(b.name || ""); });
        if (!gs.length) { say("No groups found (" + (g.error || "empty") + "). Try again in a minute.", "err"); return; }
        say(gs.length + " groups — click the right one:");
        listEl.innerHTML = '<div style="margin-top:8px;max-height:220px;overflow:auto;display:flex;flex-direction:column;gap:4px;">' +
          gs.map(function (x) {
            return '<button type="button" class="minibtn" style="text-align:left;" data-wa-choose="' + esc(x.id) + '" data-wa-pid="' + pid + '">' + esc(x.name || "(no name)") + "</button>";
          }).join("") + "</div>";
      }
    } catch (err) {
      var m = err && err.message;
      say(m === "whatsapp_not_configured" ? "WhatsApp is not set up yet (GREEN_API_INSTANCES)." :
          m === "no_group" ? "Save a group ID first." :
          m === "invalid_group_id" ? "Group ID must look like 1203630…@g.us" : "Error: " + m, "err");
    }
  });

  // WhatsApp: which number sends this partner's notifications (Auto = rotate).
  $("partnerDetailView").addEventListener("change", async function (e) {
    var sel = e.target.closest ? e.target.closest("[data-wa-instance]") : null;
    if (!sel) return;
    var pid = Number(sel.getAttribute("data-wa-instance"));
    var st = document.querySelector('[data-wa-status="' + pid + '"]');
    function say(t, cls) { if (st) { st.textContent = t; st.className = "status" + (cls ? " " + cls : ""); } }
    say("Saving…");
    try {
      await api("/api/admin/whatsapp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid, instance: Number(sel.value) })
      });
      if (detailCache[pid]) detailCache[pid].partner.whatsappInstance = Number(sel.value);
      say(Number(sel.value) < 0 ? "WhatsApp notifications are off for this partner." : Number(sel.value) ? "Notifications go through number " + sel.value + "." : "Auto: numbers rotate.", "ok");
    } catch (err) {
      say(err && err.message === "no_group" ? "Save a group ID first." : "Could not save.", "err");
    }
  });

  $("partnerDetailView").addEventListener("click", async function (e) {
    var savePay = e.target.closest("[data-pay-save]");
    var agView = e.target.closest("[data-ag-view]");
    var uploadPriceList = e.target.closest("[data-price-list-upload]");
    var moveInvoice = e.target.closest("[data-invoice-move]");
    var invoicePdfBtn = e.target.closest("[data-invoice-pdf]");
    var trialSave = e.target.closest("[data-trial-save]");
    var trialReset = e.target.closest("[data-trial-reset]");
    if (!savePay && !agView && !uploadPriceList && !moveInvoice && !invoicePdfBtn && !trialSave && !trialReset) return;
    e.stopPropagation();

    if (trialSave || trialReset) {
      var tpid2 = Number((trialSave || trialReset).getAttribute(trialSave ? "data-trial-save" : "data-trial-reset"));
      var tInput = document.querySelector('[data-trial-days="' + tpid2 + '"]');
      var tStatus = document.getElementById("trialDaysStatus-" + tpid2);
      var tVal = trialReset ? "" : (tInput ? tInput.value.trim() : "");
      var tNum = tVal === "" ? null : Math.round(Number(tVal));
      if (tNum !== null && !(tNum >= 1 && tNum <= 365)) {
        if (tStatus) tStatus.textContent = "Enter a number of days from 1 to 365.";
        return;
      }
      try {
        var tRes = await api("/api/admin/partner-trial-days", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: tpid2, days: tNum })
        });
        var newDays = (tRes && tRes.trialDays) || null;
        var tListItem = partners.find(function (x) { return x.id === tpid2; });
        if (tListItem) tListItem.trialDays = newDays;
        if (detailCache[tpid2]) detailCache[tpid2].partner.trialDays = newDays;
        renderPartners();
        refreshDetail(tpid2);
      } catch (err) {
        if (tStatus) tStatus.textContent = "Could not save. Try again.";
      }
      return;
    }

    if (savePay) {
      var ppid = Number(savePay.getAttribute("data-pay-save"));
      var holderInput = document.querySelector('[data-pay-holder="' + ppid + '"]');
      var bankInput = document.querySelector('[data-pay-bank="' + ppid + '"]');
      var accountInput = document.querySelector('[data-pay-account="' + ppid + '"]');
      var swiftInput = document.querySelector('[data-pay-swift="' + ppid + '"]');
      var currencyInput = document.querySelector('[data-pay-currency="' + ppid + '"]');
      try {
        await api("/api/admin/partner-pay-update", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: ppid,
            payAccountHolder: holderInput ? holderInput.value.trim() : "",
            payBankName: bankInput ? bankInput.value.trim() : "",
            payAccountNumber: accountInput ? accountInput.value.trim() : "",
            paySwift: swiftInput ? swiftInput.value.trim() : "",
            payCurrency: currencyInput ? currencyInput.value.trim() : ""
          })
        });
        refreshDetail(ppid);
      } catch (err) {
        alert("Could not save payment details. Try again.");
      }
      return;
    }

    if (agView) {
      var vid = Number(agView.getAttribute("data-ag-view"));
      var vd = detailCache[vid];
      if (vd && vd.agreement && vd.agreement.state === "accepted") showAgView(vd.agreement.name, vd.agreement.acceptedIntro, vd.agreement.acceptedPoints);
      return;
    }

    if (uploadPriceList) {
      var plpid = Number(uploadPriceList.getAttribute("data-price-list-upload"));
      var plFileInput = document.querySelector('[data-price-list-file="' + plpid + '"]');
      var plFile = plFileInput && plFileInput.files && plFileInput.files[0];
      if (!plFile) { alert("Choose a file first."); return; }
      var plFd = new FormData();
      plFd.append("partnerId", String(plpid));
      plFd.append("file", plFile);
      try {
        await api("/api/admin/price-list-upload", { method: "POST", body: plFd });
        await loadPartners();
        refreshDetail(plpid);
      } catch (err) {
        alert("Could not upload the price list. Try again.");
      }
      return;
    }

    if (moveInvoice) {
      var invId = Number(moveInvoice.getAttribute("data-invoice-move"));
      moveInvoice.disabled = true;
      try {
        await api("/api/admin/invoice-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: invId, status: moveInvoice.getAttribute("data-invoice-to") })
        });
        refreshDetail(openId);
      } catch (err) {
        moveInvoice.disabled = false;
        alert("Could not change the invoice status. Try again.");
      }
      return;
    }

    if (invoicePdfBtn) {
      var origLabel = invoicePdfBtn.textContent;
      invoicePdfBtn.disabled = true; invoicePdfBtn.textContent = "…";
      try {
        if (!window.InvoicePdf) {
          await new Promise(function (resolve, reject) {
            var sc = document.createElement("script");
            sc.src = "/assets/invoice-pdf.js"; sc.onload = resolve; sc.onerror = reject;
            document.head.appendChild(sc);
          });
        }
        var res = await api("/api/admin/invoice-doc?partnerId=" + encodeURIComponent(openId));
        await window.InvoicePdf.download(res.doc);
      } catch (err) {
        alert("Could not create the PDF. Try again.");
      } finally {
        invoicePdfBtn.disabled = false; invoicePdfBtn.textContent = origLabel;
      }
    }
  });

  $("partnerDetailView").addEventListener("change", async function (e) {
    var agSel = e.target.closest("[data-ag-select]");
    var agSw = e.target.closest("[data-ag-switch]");
    if (agSel || agSw) {
      var apid = Number((agSel || agSw).getAttribute(agSel ? "data-ag-select" : "data-ag-switch"));
      var selEl = document.querySelector('[data-ag-select="' + apid + '"]');
      var swEl = document.querySelector('[data-ag-switch="' + apid + '"]');
      var ast = $("agBlockStatus-" + apid);
      var cur = detailCache[apid] && detailCache[apid].agreement;
      var chosenId = selEl ? Number(selEl.value) : 0;
      if (selEl) agPicked[apid] = chosenId || "";
      var wantOn = swEl ? swEl.checked : !!cur;
      var send = null;
      if (agSw) {
        if (wantOn && !chosenId) { swEl.checked = false; if (ast) { ast.textContent = "Choose a text first."; ast.className = "status err"; } return; }
        send = { partnerId: apid, request: wantOn, agreementId: chosenId };
      } else if (cur && chosenId) {
        send = { partnerId: apid, request: true, agreementId: chosenId };   // change the text while still waiting
      } else {
        return;
      }
      try {
        await api("/api/admin/partner-agreement", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(send)
        });
        delete agPicked[apid];
        await refreshDetail(apid);
        loadPartners(true);
        loadAgreements();
      } catch (err) {
        if (swEl && agSw) swEl.checked = !wantOn;
        var msg = err.message === "partner_not_active" ? "The partner is not fully approved yet."
          : err.message === "already_accepted" ? "The partner has already accepted this agreement."
          : "Could not save. Try again.";
        if (ast) { ast.textContent = msg; ast.className = "status err"; }
      }
      return;
    }
    var paxToggle = e.target.closest("[data-hide-pax]");
    if (paxToggle) {
      var hid = Number(paxToggle.getAttribute("data-hide-pax"));
      var hon = paxToggle.checked;
      var hst = $("hidePaxStatus-" + hid);
      try {
        await api("/api/admin/partner-privacy", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: hid, on: hon })
        });
        if (detailCache[hid]) detailCache[hid].partner.hidePassengerData = hon;
        if (hst) { hst.textContent = hon ? "On: this partner no longer sees passenger data in completed trips." : "Off: this partner sees passenger data again."; hst.className = "status ok"; }
      } catch (err) {
        paxToggle.checked = !hon;
        if (hst) { hst.textContent = "Could not save. Try again."; hst.className = "status err"; }
      }
      return;
    }
    var toggle = e.target.closest("[data-trial-simulate]");
    if (!toggle) return;
    var tpid = Number(toggle.getAttribute("data-trial-simulate"));
    var on = toggle.checked;
    try {
      await api("/api/admin/trial-simulate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: tpid, on: on })
      });
      var tp = partners.filter(function (x) { return x.id === tpid; })[0];
      if (tp) tp.trialSimulateEnded = on;
      if (detailCache[tpid]) detailCache[tpid].partner.trialSimulateEnded = on;
      renderPartners();
    } catch (err) {
      toggle.checked = !on;
      alert("Could not save. Try again.");
    }
  });

  // Updates the filename text next to any custom file-chooser label (see
  // fileChooserHtml) as soon as a file is picked.
  $("partnerDetailView").addEventListener("change", function (e) {
    var fileInput = e.target.closest('input[type="file"][id]');
    if (!fileInput) return;
    var nameEl = document.querySelector('[data-file-chooser-name="' + fileInput.id + '"]');
    if (!nameEl) return;
    var f = fileInput.files && fileInput.files[0];
    nameEl.textContent = f ? f.name : "No file chosen";
  });

  /* ---------- orders: create form ---------- */
  // Create Order: country tabs, then a partner list narrowed to that country.
  // Both are ordered by how many orders we actually SENT (drafts don't count)
  // in the last 2 months, most-used first; ties/zero fall back to A-Z. The
  // numbers themselves are never shown. Until the admin clicks a tab / picks a
  // partner themselves, the top country and top partner are the defaults, so
  // the background order refresh can re-rank without overriding a manual pick.
  var OP_RECENT_DAYS = 60;
  var opCountry = "", opCountryTouched = false, opPartnerTouched = false, opLastKey = "";

  function recentSentCounts() {
    var cutoff = Date.now() - OP_RECENT_DAYS * 86400000;
    var counts = {};
    orders.forEach(function (o) {
      if (o.status === "draft" || !o.createdAt) return;
      var t = Date.parse(String(o.createdAt).replace(" ", "T") + "Z");
      if (isNaN(t) || t < cutoff) return;
      counts[o.partnerId] = (counts[o.partnerId] || 0) + 1;
    });
    return counts;
  }

  function populatePartnerSelect() {
    var active = partners.filter(function (p) { return p.status === "active"; });
    var counts = recentSentCounts();
    var byCountry = {};
    active.forEach(function (p) {
      var code = p.country || "__other";
      if (!byCountry[code]) byCountry[code] = { name: p.countryName || p.country || "Other", score: 0, partners: [] };
      byCountry[code].score += counts[p.id] || 0;
      byCountry[code].partners.push(p);
    });
    var codes = Object.keys(byCountry).sort(function (a, b) {
      return (byCountry[b].score - byCountry[a].score) || byCountry[a].name.localeCompare(byCountry[b].name);
    });
    if (!opCountryTouched || !byCountry[opCountry]) opCountry = codes[0] || "";
    var list = opCountry ? byCountry[opCountry].partners.slice().sort(function (a, b) {
      // partners placed by hand in the Partners tab keep that order; the rest follow, busiest first
      if (a.sortOrder != null && b.sortOrder != null) return a.sortOrder - b.sortOrder;
      if (a.sortOrder != null) return -1;
      if (b.sortOrder != null) return 1;
      return ((counts[b.id] || 0) - (counts[a.id] || 0)) || String(a.companyName).localeCompare(String(b.companyName));
    }) : [];
    var prev = Number($("opPartner").value);
    var chosen = list.length ? list[0].id : "";
    if (opPartnerTouched && list.some(function (p) { return p.id === prev; })) chosen = prev;

    // The order refresh runs every few seconds; skip the rebuild (and the side
    // effects below) unless something the admin can see actually changed.
    var key = JSON.stringify([codes, opCountry, list.map(function (p) { return p.id; }), chosen]);
    if (key === opLastKey) return;
    opLastKey = key;

    $("opCountryTabs").hidden = !codes.length;
    $("opCountryTabs").innerHTML = codes.map(function (code) {
      return '<button type="button" class="tab" data-op-country="' + esc(code) + '" aria-pressed="' + (code === opCountry ? "true" : "false") + '">' + esc(byCountry[code].name) + "</button>";
    }).join("");
    $("opPartner").innerHTML = list.length
      ? list.map(function (p) { return '<option value="' + p.id + '">' + esc(p.companyName) + "</option>"; }).join("")
      : '<option value="">No active partners yet</option>';
    if (chosen) $("opPartner").value = String(chosen);
    if (!orderNumberManual) regenerateOrderNumberForSelectedPartner();
    renderOpPriceListLink();
    applyAutoCurrency();
  }
  $("opCountryTabs").addEventListener("click", function (e) {
    var tab = e.target.closest("[data-op-country]");
    if (!tab) return;
    opCountry = tab.getAttribute("data-op-country");
    opCountryTouched = true;
    opPartnerTouched = false;
    populatePartnerSelect();
  });

  // Link to the selected partner's attached price list, shown at the top of
  // the Create Order form — opens in a new tab, and is simply left out when
  // that partner has no price list on file.
  function renderOpPriceListLink() {
    var el = $("opPriceListLink");
    if (!el) return;
    var partnerId = Number($("opPartner").value);
    var p = partners.filter(function (x) { return x.id === partnerId; })[0];
    if (!p || !p.priceListDocId) { el.innerHTML = ""; return; }
    el.innerHTML = '<a href="' + fileUrl(p.priceListDocId) + '" target="_blank" rel="noopener" class="minibtn" ' +
      'style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;">' +
      '<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M8 5H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3M12 3h5v5M9 11l8-8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      esc(p.companyName) + " — price list</a>";
  }

  /* ---------- order number: auto-generate [city code][4 digits][2 letters][4 digits] ---------- */
  var ORDER_NUMBER_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function randDigits(n) {
    var s = "";
    for (var i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
    return s;
  }
  function randLetters(n) {
    var s = "";
    for (var i = 0; i < n; i++) s += ORDER_NUMBER_LETTERS.charAt(Math.floor(Math.random() * ORDER_NUMBER_LETTERS.length));
    return s;
  }
  function orderNumberExists(num) {
    return orders.some(function (o) { return o.orderNumber === num; });
  }
  function generateOrderNumber(cityCode) {
    var candidate, attempts = 0;
    do {
      candidate = cityCode + randDigits(4) + randLetters(2) + randDigits(4);
      attempts++;
    } while (orderNumberExists(candidate) && attempts < 20);
    return candidate;
  }
  function cityCodeForPartner(p) {
    var cityCode = (window.CityCodes && window.CityCodes.codeFor(p && p.serviceCity)) || "XX";
    // No city of service on file -> fall back to the partner's 2-letter country
    // code (ES, GR, GB…) instead of the meaningless "XX".
    if ((!p || !String(p.serviceCity || "").trim()) && p && /^[A-Za-z]{2}$/.test(String(p.country || ""))) {
      cityCode = String(p.country).toUpperCase();
    }
    return cityCode;
  }
  function regenerateOrderNumberForSelectedPartner() {
    var partnerId = Number($("opPartner").value);
    if (!partnerId) return;
    var p = partners.filter(function (x) { return x.id === partnerId; })[0];
    $("opOrderNumber").value = generateOrderNumber(cityCodeForPartner(p));
  }
  // Edit order (drafts): picking another partner re-generates the order number with
  // that partner's city code - unless the number was typed in by hand.
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute("data-edit-field") === "orderNumber") t.setAttribute("data-manual", "1");
  });
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (!t || !t.getAttribute || t.getAttribute("data-edit-field") !== "partnerId") return;
    var box = t.closest("details");
    var numEl = box && box.querySelector('[data-edit-field="orderNumber"]');
    if (!numEl || numEl.getAttribute("data-manual") === "1") return;
    var p = partners.filter(function (x) { return x.id === Number(t.value); })[0];
    numEl.value = generateOrderNumber(cityCodeForPartner(p));
  });
  $("opPartner").addEventListener("change", function () {
    opPartnerTouched = true;
    if (!orderNumberManual) regenerateOrderNumberForSelectedPartner();
    renderOpPriceListLink();
    applyAutoCurrency();
  });
  $("opOrderNumber").addEventListener("input", function () {
    orderNumberManual = true;
  });

  /* ---------- waiting time: auto 60 min with a flight number, 15 min without ---------- */
  function computeAutoBuffer() {
    return $("opFlight").value.trim() ? 60 : 15;
  }
  function applyAutoBuffer() {
    if (!bufferManual) $("opBuffer").value = computeAutoBuffer();
  }
  $("opFlight").addEventListener("input", applyAutoBuffer);
  $("opBuffer").addEventListener("input", function () {
    bufferManual = true;
  });
  applyAutoBuffer();

  /* ---------- order currency: auto-fill from the selected partner's country ---------- */
  var currencyManual = false;
  var COUNTRY_CURRENCY = {
    GB: "GBP", US: "USD", CA: "CAD", AU: "AUD", CH: "CHF", LI: "CHF",
    AT: "EUR", BE: "EUR", CY: "EUR", EE: "EUR", FI: "EUR", FR: "EUR", DE: "EUR", GR: "EUR",
    IE: "EUR", IT: "EUR", LV: "EUR", LT: "EUR", LU: "EUR", MT: "EUR", NL: "EUR", PT: "EUR",
    SK: "EUR", SI: "EUR", ES: "EUR", HR: "EUR"
  };
  function currencyForPartner(partnerId) {
    var p = partners.filter(function (x) { return x.id === partnerId; })[0];
    return (p && COUNTRY_CURRENCY[p.country]) || "EUR";
  }
  function applyAutoCurrency() {
    if (currencyManual) return;
    var partnerId = Number($("opPartner").value);
    if (!partnerId) return;
    $("opCurrency").value = currencyForPartner(partnerId);
  }
  $("opCurrency").addEventListener("change", function () {
    currencyManual = true;
  });

  function populateOrderPartnerFilter() {
    var prev = $("fOrderPartner").value;
    var sorted = partners.slice().sort(function (a, b) { return a.companyName.localeCompare(b.companyName); });
    $("fOrderPartner").innerHTML = '<option value="">All partners</option>' +
      sorted.map(function (p) { return '<option value="' + p.id + '">' + esc(p.companyName) + "</option>"; }).join("");
    $("fOrderPartner").value = prev;
  }

  /* ---------- finance ---------- */
  function populateFinancePartnerFilter() {
    var prev = $("finPartner").value;
    var sorted = partners.slice().sort(function (a, b) { return a.companyName.localeCompare(b.companyName); });
    $("finPartner").innerHTML = '<option value="">All partners</option>' +
      sorted.map(function (p) { return '<option value="' + p.id + '">' + esc(p.companyName) + "</option>"; }).join("");
    $("finPartner").value = prev;
  }
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function downloadCsv(filename, rows) {
    var csv = rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    var blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  var lastFinanceOrders = [];
  function renderFinance() {
    var rows = orders.filter(function (o) { return o.status === "completed"; });
    var partnerFilter = $("finPartner").value;
    if (partnerFilter) rows = rows.filter(function (o) { return String(o.partnerId) === partnerFilter; });
    var from = $("finDateFrom").value, to = $("finDateTo").value;
    if (from) rows = rows.filter(function (o) { return o.orderDate >= from; });
    if (to) rows = rows.filter(function (o) { return o.orderDate <= to; });
    lastFinanceOrders = rows;

    var totals = {};
    var noShowCount = 0;
    rows.forEach(function (o) {
      if (o.price) {
        var cur = o.currency || "—";
        totals[cur] = (totals[cur] || 0) + Number(o.price);
      }
      if (o.noShowReviewStatus === "confirmed") noShowCount++;
    });
    var partnerCount = {};
    rows.forEach(function (o) { partnerCount[o.partnerId] = true; });

    var cards = '<div class="card stat-card"><div class="stat-label">Completed</div><div class="stat-value mono">' + rows.length + "</div></div>" +
      '<div class="card stat-card"><div class="stat-label">Partners</div><div class="stat-value mono">' + Object.keys(partnerCount).length + "</div></div>";
    Object.keys(totals).sort().forEach(function (cur) {
      cards += '<div class="card stat-card"><div class="stat-label">' + esc(cur) + '</div><div class="stat-value mono">' +
        totals[cur].toLocaleString(undefined, { maximumFractionDigits: 2 }) + "</div></div>";
    });
    cards += '<div class="card stat-card"><div class="stat-label">No-shows (confirmed)</div><div class="stat-value mono">' + noShowCount + "</div></div>";
    $("finStatGrid").innerHTML = cards;

    if (!rows.length) {
      $("financeList").innerHTML = '<tr><td colspan="5" class="empty-cell">No completed orders match these filters.</td></tr>';
      $("financePager").innerHTML = "";
      return;
    }

    // Group by partner, each group sorted by date desc, with a subtotal row, then a grand total.
    // Pagination paginates the PARTNER GROUPS (one "page" = up to PAGE_SIZE partners), but the
    // grand-total row always reflects every filtered order, not just the page shown.
    var byPartner = {};
    rows.forEach(function (o) {
      (byPartner[o.partnerId] = byPartner[o.partnerId] || []).push(o);
    });
    var partnerIds = Object.keys(byPartner).sort(function (a, b) {
      var na = byPartner[a][0].companyName || "", nb = byPartner[b][0].companyName || "";
      return na.localeCompare(nb);
    });

    var grandTotals = {};
    partnerIds.forEach(function (pid) {
      byPartner[pid].forEach(function (o) {
        if (o.price) {
          var cur = o.currency || "—";
          grandTotals[cur] = (grandTotals[cur] || 0) + Number(o.price);
        }
      });
    });

    var pageResult = window.Paginate ? Paginate.slice(partnerIds, financePage, PAGE_SIZE) : { page: 1, pages: 1, items: partnerIds };
    financePage = pageResult.page;

    var html = "";
    pageResult.items.forEach(function (pid) {
      var group = byPartner[pid].slice().sort(function (a, b) {
        var ka = (a.orderDate || "") + " " + (a.orderTime || "");
        var kb = (b.orderDate || "") + " " + (b.orderTime || "");
        return ka < kb ? 1 : ka > kb ? -1 : 0;
      });
      var subtotals = {};
      group.forEach(function (o) {
        var tag = o.noShowReviewStatus === "confirmed"
          ? ' <span class="badge" style="background:var(--warn-bg);border:1px solid var(--warn-border);color:var(--warn-ink);">no-show</span>'
          : "";
        html += "<tr>" +
          "<td>" + esc(o.companyName) + "</td>" +
          '<td class="mono">' + (o.orderNumber ? "#" + esc(o.orderNumber) : "#" + o.id) + "</td>" +
          '<td class="mono">' + esc(fmtDay(o.orderDate)) + "</td>" +
          "<td>" + esc(o.pickup) + " → " + esc(o.dropoff) + tag + "</td>" +
          '<td class="mono">' + (o.price ? esc(o.price) + " " + esc(o.currency || "") : "—") + "</td>" +
          "</tr>";
        if (o.price) {
          var cur = o.currency || "—";
          subtotals[cur] = (subtotals[cur] || 0) + Number(o.price);
        }
      });
      var subtotalText = Object.keys(subtotals).sort().map(function (cur) {
        return subtotals[cur].toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " + cur;
      }).join(" · ") || "—";
      html += '<tr class="subtotal-row" style="background:var(--surface-2);">' +
        '<td colspan="4" style="font-weight:600;">' + esc(group[0].companyName) + " — subtotal</td>" +
        '<td class="mono" style="font-weight:600;">' + esc(subtotalText) + "</td>" +
        "</tr>";
    });
    var grandText = Object.keys(grandTotals).sort().map(function (cur) {
      return grandTotals[cur].toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " + cur;
    }).join(" · ") || "—";
    html += '<tr class="grand-row" style="background:var(--surface-2);border-top:2px solid var(--line-strong);">' +
      '<td colspan="4" style="font-weight:700;">Grand total (all pages)</td>' +
      '<td class="mono" style="font-weight:700;">' + esc(grandText) + "</td>" +
      "</tr>";
    $("financeList").innerHTML = html;
    $("financePager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages) : "";
  }
  wirePagerContainer("financePager", function () { return financePage; }, function (p) { financePage = p; }, renderFinance);
  $("finPartner").addEventListener("change", function () { financePage = 1; renderFinance(); });
  $("finDateFrom").addEventListener("change", function () { financePage = 1; renderFinance(); });
  $("finDateTo").addEventListener("change", function () { financePage = 1; renderFinance(); });
  $("finExportBtn").addEventListener("click", function () {
    var rows = [["Partner", "Order #", "Date", "Pickup", "Dropoff", "No-show", "Price", "Currency"]];
    lastFinanceOrders.forEach(function (o) {
      rows.push([
        o.companyName, o.orderNumber || o.id, o.orderDate, o.pickup, o.dropoff,
        o.noShowReviewStatus === "confirmed" ? "yes" : "", o.price || "", o.currency || "",
      ]);
    });
    downloadCsv("finance-all-partners.csv", rows);
  });
  $("finPrintBtn").addEventListener("click", function () { window.print(); });

  /* ---------- passengers ---------- */
  async function loadPassengers() {
    $("passengersStatus").textContent = "Loading…";
    $("passengersStatus").className = "status";
    try {
      var data = await api("/api/admin/passengers");
      passengers = data.passengers || [];
      populatePassengerCityFilter();
      passengersPage = 1;
      renderPassengers();
      $("passengersStatus").textContent = passengers.length + " passenger record(s)";
    } catch (e) {
      if (e.message === "unauthorized") {
        $("gateStatus").textContent = "Wrong password.";
        showGate();
      } else {
        $("passengersStatus").textContent = "Could not load passengers.";
        $("passengersStatus").className = "status err";
      }
    }
  }

  function matchesPassengerFilter(p) {
    var fc = $("fPassengerCity").value;
    var from = $("fPassengerFrom").value, to = $("fPassengerTo").value;
    if (fc && p.city !== fc) return false;
    if (from && (!p.tripDate || p.tripDate < from)) return false;
    if (to && (!p.tripDate || p.tripDate > to)) return false;
    return true;
  }

  function populatePassengerCityFilter() {
    var prev = $("fPassengerCity").value;
    var seen = {};
    var rows = [];
    passengers.forEach(function (p) {
      if (!p.city || seen[p.city]) return;
      seen[p.city] = true;
      rows.push(p.city);
    });
    rows.sort(function (a, b) { return a.localeCompare(b); });
    $("fPassengerCity").innerHTML = '<option value="">All cities</option>' +
      rows.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("");
    $("fPassengerCity").value = prev;
  }

  function updatePassengersExportLink() {
    var params = [];
    var fc = $("fPassengerCity").value, from = $("fPassengerFrom").value, to = $("fPassengerTo").value;
    if (fc) params.push("city=" + encodeURIComponent(fc));
    if (from) params.push("from=" + encodeURIComponent(from));
    if (to) params.push("to=" + encodeURIComponent(to));
    var qs = params.length ? "&" + params.join("&") : "";
    $("passengersExportLink").href = "/api/admin/passengers-export?secret=" + encodeURIComponent(secret) + qs;
  }

  function renderPassengers() {
    var rows = passengers.filter(matchesPassengerFilter);
    updatePassengersExportLink();
    if (!rows.length) {
      $("passengersList").innerHTML = '<tr><td colspan="5" class="empty-cell">No passengers match these filters.</td></tr>';
      $("passengersPager").innerHTML = "";
      return;
    }
    var pageResult = window.Paginate ? Paginate.slice(rows, passengersPage, PAGE_SIZE) : { page: 1, pages: 1, items: rows };
    passengersPage = pageResult.page;
    $("passengersList").innerHTML = pageResult.items.map(function (p) {
      return "<tr>" +
        '<td class="col-main">' + esc(p.name) + "</td>" +
        "<td>" + esc(p.phone || "—") + "</td>" +
        "<td>" + esc(p.city || "—") + "</td>" +
        '<td class="mono">' + esc(fmtDay(p.tripDate)) + "</td>" +
        '<td class="mono">' + (p.orderNumber ? "#" + esc(p.orderNumber) : "—") + "</td>" +
        "</tr>";
    }).join("");
    $("passengersPager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages) : "";
  }
  wirePagerContainer("passengersPager", function () { return passengersPage; }, function (p) { passengersPage = p; }, renderPassengers);

  $("fPassengerCity").addEventListener("change", function () { passengersPage = 1; renderPassengers(); });
  $("fPassengerFrom").addEventListener("change", function () { passengersPage = 1; renderPassengers(); });
  $("fPassengerTo").addEventListener("change", function () { passengersPage = 1; renderPassengers(); });
  $("passengersClearBtn").addEventListener("click", function () {
    $("fPassengerCity").value = "";
    $("fPassengerFrom").value = "";
    $("fPassengerTo").value = "";
    passengersPage = 1;
    renderPassengers();
  });

  /* ---------- buffer time: pickup = flight arrival + buffer (typing the pickup by hand still works) ---------- */
  var opDateBase = "";
  function addMinutesClient(dateStr, timeStr, minutes) {
    var m = /^(\d{2}):(\d{2})$/.exec(timeStr || "");
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || "");
    if (!m) return null;
    var t = d ? Date.UTC(+d[1], +d[2] - 1, +d[3], +m[1], +m[2]) : Date.UTC(2000, 0, 1, +m[1], +m[2]);
    var x = new Date(t + minutes * 60000);
    function p2(n) { return String(n).padStart(2, "0"); }
    return {
      time: p2(x.getUTCHours()) + ":" + p2(x.getUTCMinutes()),
      date: d ? x.getUTCFullYear() + "-" + p2(x.getUTCMonth() + 1) + "-" + p2(x.getUTCDate()) : ""
    };
  }
  function applyFlightBuffer() {
    var ft = $("opFlightTime").value;
    var raw = $("opFlightBuffer").value.trim();
    if (!ft || raw === "" || !isFinite(Number(raw))) return;
    var base = opDateBase || $("opDate").value;
    var r = addMinutesClient(base, ft, Number(raw));
    if (!r) return;
    $("opTime").value = r.time;
    if (base && r.date) $("opDate").value = r.date;
  }
  $("opFlightTime").addEventListener("input", applyFlightBuffer);
  $("opFlightBuffer").addEventListener("input", applyFlightBuffer);
  $("opDate").addEventListener("input", function () { opDateBase = $("opDate").value; });

  (function initVehicleTypes() {
    var types = (window.VEHICLE_TYPES || []);
    $("opVehicleType").innerHTML = types.map(function (t) { return '<option value="' + esc(t) + '">' + esc(t) + "</option>"; }).join("");
  })();

  // The "Additional instructions" field is called "Special request" while Special ride is switched on.
  function syncSpecialLabel() {
    $("opNotesLbl").textContent = $("opSpecial").checked ? "Special request" : "Additional instructions";
  }
  $("opSpecial").addEventListener("change", syncSpecialLabel);

  function submitCreateOrder(asDraft) {
    var partnerId = Number($("opPartner").value);
    var pickup = $("opPickup").value.trim();
    var dropoff = $("opDropoff").value.trim();
    var orderDate = $("opDate").value;
    if (!$("opOrderNumber").value.trim() || !partnerId || !pickup || !dropoff || !orderDate) {
      $("createOrderStatus").textContent = "Order number, partner, pickup, dropoff and date are required.";
      $("createOrderStatus").className = "status err";
      return;
    }
    $("createOrderBtn").disabled = true;
    $("createDraftBtn").disabled = true;
    var attempts = 0;
    (async function attempt() {
      try {
        await api("/api/admin/orders", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderNumber: $("opOrderNumber").value.trim(), adminNumber: $("opAdminNumber").value.trim(), partnerId: partnerId, pickup: pickup, dropoff: dropoff, orderDate: orderDate,
            flightNumber: $("opFlight").value.trim(), flightTime: $("opFlightTime").value, bufferMinutes: $("opBuffer").value.trim(), flightBufferMinutes: $("opFlightBuffer").value.trim(),
            orderTime: $("opTime").value, vehicleType: $("opVehicleType").value,
            vehiclesNeeded: $("opVehiclesNeeded").value.trim() || "1",
            passengers: $("opPassengers").value.trim(), luggage: $("opLuggage").value.trim(),
            passengerName: $("opPassengerName").value.trim(), passengerPhone: $("opPassengerPhone").value.trim(),
            price: $("opPrice").value.trim(), currency: $("opCurrency").value || "EUR",
            meetGreet: $("opMeetGreet").value.trim(), notes: $("opNotes").value.trim(),
            specialRide: $("opSpecial").checked,
            status: asDraft ? "draft" : "offered"
          })
        });
        ["opOrderNumber", "opAdminNumber", "opPickup", "opDropoff", "opFlight", "opFlightTime", "opFlightBuffer", "opBuffer", "opDate", "opTime", "opPassengers", "opLuggage",
          "opPassengerName", "opPassengerPhone", "opPrice", "opMeetGreet", "opNotes"].forEach(function (id) { $(id).value = ""; });
        $("opVehiclesNeeded").value = "1";
        $("opSpecial").checked = false;
        syncSpecialLabel();
        opDateBase = "";
        orderNumberManual = false;
        bufferManual = false;
        currencyManual = false;
        regenerateOrderNumberForSelectedPartner();
        applyAutoBuffer();
        applyAutoCurrency();
        $("createOrderStatus").textContent = asDraft
          ? "Draft saved — send it from the Drafts tab when you're ready."
          : "Order created and assigned.";
        $("createOrderStatus").className = "status ok";
        loadOrders();
        $("createOrderBtn").disabled = false;
        $("createDraftBtn").disabled = false;
      } catch (e) {
        if (e.message === "order_number_taken" && !orderNumberManual && attempts < 8) {
          attempts++;
          regenerateOrderNumberForSelectedPartner();
          attempt();
          return;
        }
        $("createOrderStatus").textContent = e.message === "order_number_taken"
          ? "This order number is already in use — try another."
          : "Could not create the order.";
        $("createOrderStatus").className = "status err";
        $("createOrderBtn").disabled = false;
        $("createDraftBtn").disabled = false;
      }
    })();
  }
  $("createOrderBtn").addEventListener("click", function () { submitCreateOrder(false); });
  $("createDraftBtn").addEventListener("click", function () { submitCreateOrder(true); });

  /* ---------- orders: list ---------- */
  async function loadOrders(silent) {
    if (!silent) {
      $("ordersStatus").textContent = "Loading…";
      $("ordersStatus").className = "status";
    }
    try {
      var data = await api("/api/admin/orders");
      orders = data.orders || [];
      renderOrders();
      renderFinance();
      populatePartnerSelect();
      if (pendingOpenOrderId != null) {
        var reopenId = pendingOpenOrderId;
        pendingOpenOrderId = null;
        if (orders.some(function (o) { return o.id === reopenId; })) openOrderDetail(reopenId);
      }
      $("ordersStatus").textContent = "";
      $("ordersStatus").className = "status";
    } catch (e) {
      if (silent) return;
      $("ordersStatus").textContent = "Could not load orders.";
      $("ordersStatus").className = "status err";
    }
  }

  var CLOSED_STATUSES = ["declined", "cancelled"];
  var EMPTY_ORDER_MESSAGE = {
    today: "No trips scheduled for today.",
    offered: "No orders waiting on a partner right now.",
    accepted: "Nothing in progress right now.",
    completed: "No completed orders yet.",
    closed: "No declined or cancelled orders.",
    late_cancel: "No late cancellations yet.",
    change_req: "No change requests from partners right now.",
    no_show: "No customer no-show reports right now.",
  };
  function pad2a(n) { return (n < 10 ? "0" : "") + n; }
  function todayDateStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2a(d.getMonth() + 1) + "-" + pad2a(d.getDate());
  }

  // A partner sent the order back with a change request and we haven't re-offered it yet.
  function isChangeRequested(o) { return o.status === "declined" && !!o.changeRequest; }

  /* ---------- orders: filters (partner, search, trip dates) ---------- */
  // Dates filter on the trip date (orderDate). If From is later than To they are
  // swapped, so a range typed the wrong way round still works.
  function dateRange() {
    var from = $("fDateFrom").value, to = $("fDateTo").value;
    if (from && to && from > to) { var t = from; from = to; to = t; }
    return { from: from, to: to };
  }
  function searchQuery() { return $("fOrderSearch").value.trim().toLowerCase().replace(/^#/, ""); }
  function filtersActive() {
    var r = dateRange();
    return !!(searchQuery() || $("fOrderPartner").value || r.from || r.to || $("fSpecialOnly").checked);
  }
  // Everything except the open tab: partner, trip dates and search text. Drafts
  // live only in their own tab, never here. Search looks at the partner-facing
  // order number, our admin #, the route and the partner's company name.
  function matchesBaseFilter(o) {
    if (o.status === "draft") return false;
    var q = searchQuery();
    if (q) {
      var hay = [o.orderNumber || String(o.id), o.adminNumber, o.pickup, o.dropoff, o.companyName].filter(Boolean).join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    var partnerFilter = $("fOrderPartner").value;
    if (partnerFilter && String(o.partnerId) !== partnerFilter) return false;
    if ($("fSpecialOnly").checked && !o.specialRide) return false;
    var r = dateRange();
    if (r.from && (o.orderDate || "") < r.from) return false;
    if (r.to && (o.orderDate || "") > r.to) return false;
    return true;
  }
  function matchesTab(o, tab) {
    if (tab === "today") return o.orderDate === todayDateStr();
    if (tab === "closed") return CLOSED_STATUSES.indexOf(o.status) !== -1;
    if (tab === "late_cancel") return !!o.lateCancel;
    if (tab === "change_req") return isChangeRequested(o);
    return o.status === tab;
  }
  var TAB_LABEL = { today: "Today", offered: "Not accepted", accepted: "In progress", completed: "Completed", closed: "Declined / cancelled", late_cancel: "Late cancellations", change_req: "Change requested", no_show: "Customer no-show" };
  var TAB_ORDER = ["today", "offered", "accepted", "completed", "closed", "late_cancel", "change_req", "no_show"];
  function tabCounts() {
    var base = orders.filter(matchesBaseFilter), c = {};
    TAB_ORDER.forEach(function (t) { c[t] = base.filter(function (o) { return matchesTab(o, t); }).length; });
    return c;
  }

  function updateOrderTabCounts() {
    var cDraft = orders.filter(function (o) { return o.status === "draft"; }).length;
    var c = tabCounts();
    // Sidebar badge: always the real number waiting for us, whatever the filters say.
    var cChangeAll = orders.filter(isChangeRequested).length;
    $("ordersNavBadge").textContent = cChangeAll;
    $("ordersNavBadge").hidden = cChangeAll === 0;
    $("countChangeReq").textContent = c.change_req || "";
    $("countChangeReq").classList.toggle("has", c.change_req > 0);
    $("statChangeReq").textContent = c.change_req;
    $("statChangeReqCard").classList.toggle("has", c.change_req > 0);
    $("countToday").textContent = c.today || "";
    $("countOffered").textContent = c.offered || "";
    $("countAccepted").textContent = c.accepted || "";
    $("countCompleted").textContent = c.completed || "";
    $("countClosed").textContent = c.closed || "";
    $("countLateCancel").textContent = c.late_cancel || "";
    $("countLateCancel").classList.toggle("has", c.late_cancel > 0);
    $("countNoShow").textContent = c.no_show || "";
    $("statOffered").textContent = c.offered;
    $("statAccepted").textContent = c.accepted;
    $("statCompleted").textContent = c.completed;
    $("statClosed").textContent = c.closed;
    $("statNoShow").textContent = c.no_show;
    if ($("countAllOrders")) $("countAllOrders").textContent = (orders.length - cDraft) || "";
    if ($("countDrafts")) $("countDrafts").textContent = cDraft || "";
  }

  // With a search text the list shows matches from every status (you are looking
  // for one order); otherwise it shows the open tab.
  function matchesOrderFilter(o) {
    if (!matchesBaseFilter(o)) return false;
    return searchQuery() ? true : matchesTab(o, orderTab);
  }

  // Quick period buttons (local dates) and the "Clear filters" button.
  function ymd(d) { return d.getFullYear() + "-" + pad2a(d.getMonth() + 1) + "-" + pad2a(d.getDate()); }
  function quickRange(kind) {
    var now = new Date(), d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var add = function (n) { return new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + n); };
    if (kind === "today") return [ymd(d0), ymd(d0)];
    if (kind === "yesterday") return [ymd(add(-1)), ymd(add(-1))];
    if (kind === "next7") return [ymd(d0), ymd(add(6))];
    if (kind === "last7") return [ymd(add(-6)), ymd(d0)];
    if (kind === "month") return [ymd(new Date(d0.getFullYear(), d0.getMonth(), 1)), ymd(new Date(d0.getFullYear(), d0.getMonth() + 1, 0))];
    return ["", ""];
  }
  function updateFilterUi(shown, total) {
    var active = filtersActive();
    // Without filters: just the number in the open tab. With a search text the
    // list already spans every status, so one number is enough. With dates and/or
    // a partner: the open tab's count plus the total over all statuses.
    var dr = dateRange();
    if (!active) {
      $("ordersCount").textContent = shown + " order" + (shown === 1 ? "" : "s");
    } else if (searchQuery()) {
      $("ordersCount").textContent = "Found " + shown + " order" + (shown === 1 ? "" : "s");
    } else {
      var all = orders.filter(matchesBaseFilter).length;
      $("ordersCount").innerHTML = esc(TAB_LABEL[orderTab] || "This tab") + ": <b>" + shown + "</b> &nbsp;·&nbsp; " +
        ((dr.from || dr.to) ? "Total for the period" : "Total") + ": <b>" + all + "</b> trip" + (all === 1 ? "" : "s");
    }
    $("clearFilters").hidden = !active;
    var r = { from: $("fDateFrom").value, to: $("fDateTo").value };
    $("quickRange").querySelectorAll("[data-range]").forEach(function (b) {
      var q = quickRange(b.getAttribute("data-range"));
      b.setAttribute("aria-pressed", String(!!r.from && q[0] === r.from && q[1] === r.to));
    });
  }
  $("quickRange").addEventListener("click", function (e) {
    var b = e.target.closest("[data-range]");
    if (!b) return;
    var q = quickRange(b.getAttribute("data-range"));
    $("fDateFrom").value = q[0]; $("fDateTo").value = q[1];
    ordersPage = 1; renderOrders();
  });
  $("clearFilters").addEventListener("click", function () {
    $("fOrderSearch").value = ""; $("fOrderPartner").value = ""; $("fDateFrom").value = ""; $("fDateTo").value = ""; $("fSpecialOnly").checked = false;
    ordersPage = 1; renderOrders();
  });
  // From the empty-list hint: jump to a tab that does have matches.
  $("ordersList").addEventListener("click", function (e) {
    var g = e.target.closest("[data-goto-tab]");
    if (!g) return;
    e.stopPropagation();
    var btn = $("orderTabs").querySelector('[data-order-tab="' + g.getAttribute("data-goto-tab") + '"]');
    if (btn) btn.click();
  });
  function emptyOrdersHtml() {
    if (!filtersActive()) return EMPTY_ORDER_MESSAGE[orderTab];
    var c = tabCounts();
    var others = TAB_ORDER.filter(function (t) { return t !== orderTab && c[t] > 0 && t !== "change_req"; });
    var msg = "No orders match the filters" + (searchQuery() ? "." : " in this tab.");
    if (others.length && !searchQuery()) {
      msg += " Matches in other tabs: " + others.map(function (t) {
        return '<a href="#" data-goto-tab="' + t + '" onclick="return false;">' + TAB_LABEL[t] + " (" + c[t] + ")</a>";
      }).join(", ") + ".";
    }
    return msg;
  }

  var evidenceCache = {};
  async function loadOrderEvidence(id) {
    try {
      var data = await api("/api/admin/order-evidence?id=" + id);
      evidenceCache[id] = data.documents || [];
    } catch (e) {
      evidenceCache[id] = [];
    }
    if (openOrderId === id) renderOrderDetail(id);
  }

  var CR_WHAT = { details: "Clarify details", time: "Pickup time", price: "Price", pickup: "Pickup address", dropoff: "Drop-off address", vehicle: "Vehicle type", other: "Other" };
  var CR_REASON = { no_vehicle: "No suitable vehicle available", no_driver: "No driver available", time_conflict: "Conflicts with another trip", price_low: "Price is too low for this route", route_issue: "Address or route problem", other: "Other" };
  function statusBadge(o) {
    if (o.status === "accepted" && o.tripStage && STAGE_LABELS[o.tripStage]) {
      return '<span class="badge badge-accepted">' + esc(STAGE_LABELS[o.tripStage]) + "</span>";
    }
    if (o.status === "completed" && o.lateCancel) {
      return '<span class="badge badge-late" title="Cancelled less than 12 hours before pickup, counted as completed">Late cancellation</span>';
    }
    if (o.status === "declined" && o.changeRequest) {
      return '<span class="badge" style="background:var(--warn-bg);color:var(--warn-ink);border:1px solid var(--warn-border);">Change requested</span>';
    }
    return badge(o.status);
  }
  function changeRequestBlockHtml(o) {
    var c = o.changeRequest;
    if (!c || o.status !== "declined") return "";
    return '<div class="block" style="margin-top:0;margin-bottom:14px;padding:12px 14px;border:1px solid var(--warn-border);background:var(--warn-bg);border-radius:10px;color:var(--warn-ink);">' +
      '<div style="font-weight:700;margin-bottom:6px;">The partner asked for a change and sent the order back</div>' +
      '<div><strong>What to change:</strong> ' + esc(CR_WHAT[c.what] || c.what || "—") + "</div>" +
      (c.price ? '<div><strong>Partner\'s price:</strong> ' + esc(c.price + " " + (c.currency || o.currency || "")) +
        (o.price ? ' <span style="opacity:.8;">(our price: ' + esc(o.price + " " + (o.currency || "")) + ")</span>" : "") + "</div>" : "") +
      (c.reason ? '<div><strong>Reason:</strong> ' + esc(CR_REASON[c.reason] || c.reason) + "</div>" : "") +
      (c.comment ? '<div><strong>Details:</strong> ' + esc(c.comment) + "</div>" : "") +
      (c.at ? '<div style="margin-top:6px;font-size:12px;opacity:.8;">' + esc(fmtDate(c.at)) + "</div>" : "") +
      '<div style="margin-top:8px;font-size:12.5px;">Fix the order, then open “Reassign to another partner” below, keep the same partner selected and press “Reassign &amp; offer” to send it again.</div>' +
      "</div>";
  }

  function renderOrders() {
    updateOrderTabCounts();
    // Drafts live on their own "Create Order" tab, independent of whichever
    // Orders sub-tab is open (and of whether that sub-tab is empty, which
    // returns early below) — so always refresh them first.
    renderDrafts();
    var rows = orders.filter(matchesOrderFilter);
    var dir = $("fSort").value === "desc" ? -1 : 1;
    rows = rows.slice().sort(function (a, b) {
      var ka = (a.orderDate || "") + " " + (a.orderTime || "");
      var kb = (b.orderDate || "") + " " + (b.orderTime || "");
      return ka < kb ? -dir : ka > kb ? dir : 0;
    });
    updateFilterUi(rows.length, orders.filter(function (o) { return o.status !== "draft"; }).length);
    if (!rows.length) {
      $("ordersList").innerHTML = '<tr><td colspan="8" class="empty-cell">' + emptyOrdersHtml() + "</td></tr>";
      $("ordersPager").innerHTML = "";
      return;
    }
    var pageResult = window.Paginate ? Paginate.slice(rows, ordersPage, PAGE_SIZE) : { page: 1, pages: 1, items: rows };
    ordersPage = pageResult.page;
    $("ordersList").innerHTML = pageResult.items.map(function (o) {
      return '<tr class="data-row' + (o.specialRide ? " sp-row" : "") + '" data-order-toggle="' + o.id + '">' +
        '<td class="mono col-main">' + copyableHtml(o.orderNumber ? "#" + o.orderNumber : "#" + o.id, o.orderNumber || String(o.id)) + (o.specialRide ? ' <span class="sp-badge">Special</span>' : "") + "</td>" +
        '<td class="mono">' + (o.adminNumber ? copyableHtml(o.adminNumber, o.adminNumber) : '<span style="color:var(--ink-2);">—</span>') + "</td>" +
        "<td>" + esc(o.companyName) + "</td>" +
        "<td>" + esc(o.pickup) + " → " + esc(o.dropoff) + "</td>" +
        '<td class="mono">' + esc(fmtDay(o.orderDate)) + (o.orderTime ? " · " + esc(o.orderTime) : "") + "</td>" +
        '<td class="mono">' + (o.price ? esc(o.price) + " " + esc(o.currency) : "—") + "</td>" +
        "<td>" + statusBadge(o) + "</td>" +
        '<td class="col-chev">›</td>' +
        "</tr>";
    }).join("");
    $("ordersPager").innerHTML = window.Paginate ? Paginate.barHtml(pageResult.page, pageResult.pages) : "";
    if (openOrderId != null) renderOrderDetail(openOrderId);
  }

  /* ---------- orders: Drafts list + bulk send ---------- */
  function updateSendDraftsButton() {
    var checked = $("draftsList").querySelectorAll(".draft-check:checked");
    var all = $("draftsList").querySelectorAll(".draft-check");
    $("draftsSelectAll").checked = all.length > 0 && checked.length === all.length;
    if (!all.length) {
      $("sendDraftsBtn").disabled = true;
      $("sendDraftsBtn").textContent = "No drafts";
    } else if (!checked.length) {
      $("sendDraftsBtn").disabled = true;
      $("sendDraftsBtn").textContent = "Select drafts to send";
    } else {
      $("sendDraftsBtn").disabled = false;
      $("sendDraftsBtn").textContent = "Send selected (" + checked.length + ")";
    }
  }

  function renderDrafts() {
    // This also runs on every background poll tick (every 5s) while the Drafts
    // view is open, not just when the admin first switches to it. A full
    // innerHTML replace would otherwise always rebuild unchecked checkboxes,
    // silently clearing whatever drafts the admin had selected to send. Carry
    // the checked ids across the rebuild instead.
    var checkedIds = {};
    $("draftsList").querySelectorAll(".draft-check:checked").forEach(function (c) {
      checkedIds[c.getAttribute("data-draft-id")] = true;
    });
    var drafts = orders.filter(function (o) { return o.status === "draft"; });
    drafts = drafts.slice().sort(function (a, b) {
      var ka = (a.orderDate || "") + " " + (a.orderTime || "");
      var kb = (b.orderDate || "") + " " + (b.orderTime || "");
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    if (!drafts.length) {
      $("draftsList").innerHTML = '<tr><td colspan="8" class="empty-cell">No drafts right now — use "Create draft" above to save one without notifying the partner.</td></tr>';
      updateSendDraftsButton();
      return;
    }
    $("draftsList").innerHTML = drafts.map(function (o) {
      return '<tr class="data-row' + (o.specialRide ? " sp-row" : "") + '" data-order-toggle="' + o.id + '">' +
        '<td class="col-check"><input type="checkbox" class="draft-check" data-draft-id="' + o.id + '"' + (checkedIds[o.id] ? " checked" : "") + "></td>" +
        '<td class="mono col-main">' + copyableHtml(o.orderNumber ? "#" + o.orderNumber : "#" + o.id, o.orderNumber || String(o.id)) + (o.specialRide ? ' <span class="sp-badge">Special</span>' : "") + "</td>" +
        '<td class="mono">' + (o.adminNumber ? copyableHtml(o.adminNumber, o.adminNumber) : '<span style="color:var(--ink-2);">—</span>') + "</td>" +
        "<td>" + esc(o.companyName) + "</td>" +
        "<td>" + esc(o.pickup) + " → " + esc(o.dropoff) + "</td>" +
        '<td class="mono">' + esc(fmtDay(o.orderDate)) + (o.orderTime ? " · " + esc(o.orderTime) : "") + "</td>" +
        '<td class="mono">' + (o.price ? esc(o.price) + " " + esc(o.currency) : "—") + "</td>" +
        '<td class="col-chev">›</td>' +
        "</tr>";
    }).join("");
    updateSendDraftsButton();
  }

  $("draftsSelectAll").addEventListener("change", function () {
    var checked = this.checked;
    $("draftsList").querySelectorAll(".draft-check").forEach(function (c) { c.checked = checked; });
    updateSendDraftsButton();
  });
  $("draftsList").addEventListener("change", function (e) {
    if (e.target.classList.contains("draft-check")) updateSendDraftsButton();
  });
  $("draftsList").addEventListener("click", function (e) {
    if (e.target.closest(".draft-check")) return;
    var copyEl = e.target.closest("[data-copy]");
    if (copyEl) { copyToClipboard(copyEl.getAttribute("data-copy"), copyEl); return; }
    var toggleEl = e.target.closest("[data-order-toggle]");
    if (toggleEl) openOrderDetail(Number(toggleEl.getAttribute("data-order-toggle")));
  });
  $("sendDraftsBtn").addEventListener("click", async function () {
    var ids = Array.prototype.map.call($("draftsList").querySelectorAll(".draft-check:checked"), function (c) {
      return Number(c.getAttribute("data-draft-id"));
    });
    if (!ids.length) return;
    this.disabled = true;
    $("draftsSendStatus").textContent = "Sending…";
    $("draftsSendStatus").className = "status";
    try {
      var data = await api("/api/admin/order-send-drafts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: ids })
      });
      $("draftsSendStatus").textContent = "Sent " + data.sent + " order(s) to the partner.";
      $("draftsSendStatus").className = "status ok";
      await loadOrders();
    } catch (e) {
      $("draftsSendStatus").textContent = "Could not send the selected drafts.";
      $("draftsSendStatus").className = "status err";
      this.disabled = false;
    }
  });

  /* ---------- flight tracking: edit-form recalculation + "Refresh flight" ---------- */
  var flightMsgs = {};
  document.addEventListener("input", function (e) {
    var t = e.target;
    var f = t && t.getAttribute ? t.getAttribute("data-edit-field") : null;
    if (!f) return;
    var box = t.closest("details");
    if (!box) return;
    if (f === "orderDate") { box.setAttribute("data-date-base", t.value); return; }
    if (f !== "flightTime" && f !== "flightBuffer") return;
    var ft = box.querySelector('[data-edit-field="flightTime"]').value;
    var bufEl = box.querySelector('[data-edit-field="flightBuffer"]');
    var raw = bufEl ? bufEl.value.trim() : "";
    if (!ft || raw === "" || !isFinite(Number(raw))) return;
    var base = box.getAttribute("data-date-base") || box.querySelector('[data-edit-field="orderDate"]').value;
    var r = addMinutesClient(base, ft, Number(raw));
    if (!r) return;
    box.querySelector('[data-edit-field="orderTime"]').value = r.time;
    if (base && r.date) box.querySelector('[data-edit-field="orderDate"]').value = r.date;
  });
  document.addEventListener("click", async function (e) {
    var btn = e.target.closest ? e.target.closest("[data-flight-refresh]") : null;
    if (!btn) return;
    e.stopPropagation();
    var oid = Number(btn.getAttribute("data-flight-refresh"));
    var st = $("flightStatus-" + oid);
    function say(t, cls) { if (st) { st.textContent = t; st.className = "status" + (cls ? " " + cls : ""); } }
    btn.disabled = true;
    say("Checking…");
    try {
      var r = await api("/api/admin/order-flight-refresh", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: oid })
      });
      if (r.found === false) { flightMsgs[oid] = { t: "Flight not found for this date.", cls: "err" }; await loadOrders(true); renderOrderDetail(oid, true); return; }
      flightMsgs[oid] = {
        t: r.changed
          ? "Updated: arrival " + r.arrival + (r.pickup ? ", pickup " + r.pickup : "") + "."
          : "Checked: no change (arrival " + r.arrival + (r.status ? ", " + r.status : "") + ").",
        cls: "ok"
      };
      await loadOrders(true);
      renderOrderDetail(oid, true);
    } catch (err) {
      var m = err && err.message;
      flightMsgs[oid] = { t: m === "flight_not_configured" ? "Flight tracking is not set up (AERODATABOX_KEY)." :
          m === "no_flight_number" ? "This order has no flight number." :
          m === "flight_api_error" ? "The flight service did not answer. Try again." : "Error: " + m, cls: "err" };
      say(flightMsgs[oid].t, "err");
      btn.disabled = false;
    }
  });

  var orderDetailReturnTab = "orders";
  function openOrderDetail(id) {
    // Order detail lives inside the "Orders" panel. A draft row click comes
    // from the "Create Order" tab, so switch tabs first (reusing the normal
    // tab-click handler) in case we're not already there.
    // Remember which tab the order was opened from (only on the first open — the
    // detail also re-opens itself after saving), so "Back" returns there.
    if (openOrderId == null) {
      var fromTab = $("mainTabs").querySelector('.tab[aria-pressed="true"]');
      orderDetailReturnTab = fromTab ? fromTab.getAttribute("data-tab") : "orders";
    }
    var ordersTabBtn = $("mainTabs").querySelector('[data-tab="orders"]');
    if (ordersTabBtn && ordersTabBtn.getAttribute("aria-pressed") !== "true") ordersTabBtn.click();
    var o = orders.filter(function (x) { return x.id === id; })[0];
    if (openOrderId !== id) paxMsgOpenFor = null;
    openOrderId = id;
    $("odTitle").textContent = o ? "Order " + (o.orderNumber ? "#" + o.orderNumber : "#" + o.id) : "Order";
    $("odStatusBadge").innerHTML = o ? statusBadge(o) : "";
    $("ordersListView").hidden = true;
    $("orderDetailView").hidden = false;
    window.scrollTo(0, 0);
    renderOrderDetail(id);
    if (o && o.status === "no_show" && !evidenceCache[id]) loadOrderEvidence(id);
    syncHash();
  }
  function closeOrderDetail() {
    openOrderId = null;
    renderedOrderDetailId = null;
    $("orderDetailView").hidden = true;
    $("ordersListView").hidden = false;
    // Go back to the tab the order was opened from (e.g. Create Order, so the
    // next draft can be opened straight away).
    if (orderDetailReturnTab && orderDetailReturnTab !== "orders") {
      var backTab = $("mainTabs").querySelector('[data-tab="' + orderDetailReturnTab + '"]');
      if (backTab) backTab.click();
    }
    orderDetailReturnTab = "orders";
    syncHash();
  }
  if ($("odBack")) $("odBack").addEventListener("click", closeOrderDetail);

  // Renders a value with a small copy-to-clipboard button next to it. `label`
  // is the escaped HTML shown; `raw` is the exact text copied (unescaped).
  function copyableHtml(label, raw) {
    if (raw == null || raw === "") return esc(label);
    return '<span class="copyable">' + esc(label) +
      ' <button type="button" class="copy-btn" data-copy="' + esc(raw) + '" title="Copy">' +
      '<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M4.5 13H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v.5"/></svg>' +
      "</button></span>";
  }

  function flashCopied(btn) {
    btn.classList.add("copied");
    setTimeout(function () { btn.classList.remove("copied"); }, 1200);
  }
  function fallbackCopyText(text, btn) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.focus(); ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) { /* no-op: feedback still flashes below */ }
    flashCopied(btn);
  }
  function copyToClipboard(text, btn) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { flashCopied(btn); }).catch(function () { fallbackCopyText(text, btn); });
    } else {
      fallbackCopyText(text, btn);
    }
  }

  // ---- Passenger message: the WhatsApp text the team sends to the passenger ----
  function paxDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(iso || "");
  }
  function paxFirstName(name) { return String(name || "").trim().split(/\s+/)[0] || ""; }
  function paxMessage(o) {
    var when = paxDay(o.orderDate);
    var tm = String(o.orderTime || "").slice(0, 5);
    if (tm) when += (when ? ", " : "") + tm;
    return "Hi " + (paxFirstName(o.passengerName) || "there") + ",\n\n" +
      "Your transfer details:\n\n" +
      "Pickup: " + String(o.pickup || "").trim() + "\n" +
      "Drop-off: " + String(o.dropoff || "").trim() + "\n" +
      "Pickup time: " + when + "\n\n" +
      "Your driver will contact you before the scheduled pickup time.\n\n" +
      "Have a pleasant journey!";
  }
  async function copyPaxMessage(text, btn) {
    var ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) {}
    if (!ok) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.focus(); ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch (e2) {}
    }
    var hint = $("paxHint");
    if (ok) {
      btn.textContent = "Copied ✓"; btn.classList.add("done");
      if (hint) { hint.className = "status pm-hint"; hint.textContent = "Now paste it into the passenger's WhatsApp chat."; }
      setTimeout(function () { if (btn.isConnected) { btn.textContent = "Copy message"; btn.classList.remove("done"); } }, 2500);
    } else if (hint) {
      hint.className = "status err pm-hint";
      hint.textContent = "Could not copy automatically: select the text above and copy it by hand.";
    }
  }

  function renderOrderDetail(id, force) {
    var el = $("odBody");
    if (!el || openOrderId !== id) return;
    // This runs on every background poll tick (every 5s) while an order is open,
    // not just when the admin first opens it. A full el.innerHTML replace would
    // snap any open <details> (Edit order / Reassign) back to closed and wipe
    // out whatever the admin is mid-typing. So once that panel is expanded, skip
    // re-rendering THIS SAME order's detail until they close it or save — same
    // "don't overwrite what's being actively edited" rule used elsewhere in this
    // admin panel. (Only applies to a refresh of the order already shown — opening
    // a different/new order below always renders fresh.) Pass force=true right
    // after a successful "Save changes" to still show the saved values immediately.
    if (!force && renderedOrderDetailId === id && el.querySelector("details.block[open]")) return;
    var o = orders.filter(function (x) { return x.id === id; })[0];
    if (!o) return;

    var actions = (o.status === "accepted" || o.status === "offered")
      ? '<button type="button" class="minibtn good" data-order-complete="' + o.id + '">Mark completed</button>' +
        '<button type="button" class="minibtn crit" data-order-cancel="' + o.id + '">Cancel</button>' +
        (o.status === "accepted" ? '<button type="button" class="minibtn late" data-order-late-cancel="' + o.id + '" title="The customer cancelled less than 12 hours before pickup, but the partner is still paid">Cancel &amp; count as completed</button>' : "")
      : (o.status === "completed"
        ? '<button type="button" class="minibtn" data-order-reopen="' + o.id + '" title="Put this order back to Accepted so the partner can work on it again">Reopen order</button>'
        : "");

    // Passenger message button + its panel (kept open across the background refresh via paxMsgOpenFor).
    var paxBtnHtml = "", paxPanelHtml = "";
    if (o.pickup && o.dropoff) {
      var paxOpen = paxMsgOpenFor === o.id;
      paxBtnHtml = '<button type="button" class="minibtn pm-btn' + (paxOpen ? " on" : "") + '" data-order-pax-msg="' + o.id + '" aria-expanded="' + (paxOpen ? "true" : "false") + '">Passenger message</button>';
      if (paxOpen) {
        paxPanelHtml = '<div class="block pm-panel"><div class="pm-bubble">' + esc(paxMessage(o)) + "</div>" +
          '<div class="pm-row"><button type="button" class="minibtn pm-copy" data-pax-copy="' + o.id + '">Copy message</button>' +
          '<span class="status pm-hint" id="paxHint" style="margin:0;">Then paste it into WhatsApp.</span></div>' +
          (paxFirstName(o.passengerName) ? "" : '<div class="pm-warn">The passenger name is empty in this order, so the greeting is “Hi there,”. You can add the name under Edit order.</div>') +
          "</div>";
      }
    }

    var evidenceBlock = "";
    if (o.status === "no_show") {
      var evidenceDocs = evidenceCache[id];
      if (!evidenceDocs) {
        evidenceBlock = '<div class="block"><div class="row-meta">Loading evidence…</div></div>';
      } else if (!evidenceDocs.length) {
        evidenceBlock = '<div class="block"><div class="row-meta">No evidence was uploaded for this report.</div></div>';
      } else {
        evidenceBlock = '<div class="block"><h3 style="font-family:inherit;text-transform:none;font-size:15px;font-weight:700;margin-bottom:10px;">Customer no-show evidence</h3>' +
          evidenceDocs.map(function (d) {
            var fileLink = d.hasFile
              ? '<div><a href="' + fileUrl(d.id) + '" target="_blank" rel="noopener">View upload' + (d.filename ? ": " + esc(d.filename) : "") + '</a> &middot; <a href="' + downloadUrl(d.id) + '" download>Download</a></div>'
              : "";
            var noteText = d.note ? '<div class="row-meta" style="margin-top:2px;">' + esc(d.note) + "</div>" : "";
            if (!d.hasFile && !d.note) noteText = '<div class="row-meta" style="margin-top:2px;">No file or note provided.</div>';
            return '<div class="row-meta" style="margin-bottom:10px;"><b>' + esc(d.label || d.field) + "</b>" + fileLink + noteText + "</div>";
          }).join("") +
          "</div>";
      }
      if (o.noShowReviewStatus === "rejected") {
        evidenceBlock += '<div class="block"><div class="row-meta">This no-show report was <b>rejected</b> by an admin.</div></div>';
      } else {
        evidenceBlock += '<div class="block" style="display:flex;gap:8px;">' +
          '<button type="button" class="minibtn good" data-noshow-confirm="' + o.id + '">Confirm no-show</button>' +
          '<button type="button" class="minibtn crit" data-noshow-reject="' + o.id + '">Reject</button>' +
          '<span class="status" id="noshowReviewStatus-' + o.id + '" style="margin:0;"></span>' +
          "</div>";
      }
    }

    // Edit order: available regardless of status (new, accepted, completed, declined,
    // cancelled, no-show — anything). Updates the same order in place; never creates a
    // new one and never touches status, trip stage, or driver/vehicle assignment.
    var vehicleTypeOpts = (window.VEHICLE_TYPES || []).map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === o.vehicleType ? " selected" : "") + '>' + esc(t) + "</option>";
    }).join("");
    // Drafts haven't been sent yet, so the partner can still be changed here.
    var draftPartnerField = "";
    if (o.status === "draft") {
      var draftPartnerOpts = partners.filter(function (p) { return p.status === "active" || p.id === o.partnerId; }).map(function (p) {
        return '<option value="' + p.id + '"' + (p.id === o.partnerId ? " selected" : "") + ">" + esc(p.companyName) + "</option>";
      }).join("");
      draftPartnerField = '<div class="field" style="min-width:220px;flex:1 1 100%;margin-bottom:0;"><label>Partner <span class="hint">draft - not sent yet</span></label><select data-edit-field="partnerId">' + draftPartnerOpts + "</select></div>";
    }
    var editBlock =
      '<details class="block" data-date-base="' + esc(o.orderDate || "") + '">' +
      '<summary class="minibtn" style="display:inline-block;">Edit order</summary>' +
      '<div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;">' +
      draftPartnerField +
      '<div class="field" style="min-width:160px;flex:1 1 160px;margin-bottom:0;"><label>Order number</label><input type="text" data-edit-field="orderNumber" value="' + esc(o.orderNumber || "") + '"></div>' +
      '<div class="field admin-field" style="min-width:110px;flex:1 1 110px;margin-bottom:0;"><label>Admin # <span class="tag">Admin only</span></label><input type="text" data-edit-field="adminNumber" value="' + esc(o.adminNumber || "") + '"></div>' +
      '<div class="field" style="min-width:150px;flex:1 1 150px;margin-bottom:0;"><label>Pickup</label><input type="text" data-edit-field="pickup" value="' + esc(o.pickup) + '"></div>' +
      '<div class="field" style="min-width:150px;flex:1 1 150px;margin-bottom:0;"><label>Dropoff</label><input type="text" data-edit-field="dropoff" value="' + esc(o.dropoff) + '"></div>' +
      '<div class="field" style="min-width:120px;flex:1 1 120px;margin-bottom:0;"><label>Flight number</label><input type="text" data-edit-field="flightNumber" value="' + esc(o.flightNumber || "") + '"></div>' +
      '<div class="field" style="min-width:110px;flex:1 1 110px;margin-bottom:0;"><label>Flight arrival</label><input type="time" data-edit-field="flightTime" value="' + esc(o.flightTime || "") + '"></div>' +
      '<div class="field" style="min-width:130px;flex:1 1 130px;margin-bottom:0;"><label>Date</label><input type="date" data-edit-field="orderDate" value="' + esc(o.orderDate) + '"></div>' +
      '<div class="field" style="min-width:110px;flex:1 1 110px;margin-bottom:0;"><label>Pickup time</label><input type="time" data-edit-field="orderTime" value="' + esc(o.orderTime || "") + '"></div>' +
      '<div class="field" style="min-width:110px;flex:1 1 110px;margin-bottom:0;"><label>Buffer time <span class="hint">min after landing</span></label><input type="text" inputmode="numeric" data-edit-field="flightBuffer" value="' + esc(o.flightBufferMinutes != null ? o.flightBufferMinutes : "") + '"></div>' +
      '<div class="field" style="min-width:120px;flex:1 1 120px;margin-bottom:0;"><label>Waiting time <span class="hint">min</span></label><input type="text" inputmode="numeric" data-edit-field="bufferMinutes" value="' + esc(o.bufferMinutes != null ? o.bufferMinutes : "") + '"></div>' +
      '<div class="field" style="min-width:150px;flex:1 1 150px;margin-bottom:0;"><label>Vehicle type</label><select data-edit-field="vehicleType">' + vehicleTypeOpts + "</select></div>" +
      '<div class="field" style="min-width:90px;flex:1 1 90px;margin-bottom:0;"><label>Vehicles needed</label><input type="number" min="1" max="20" data-edit-field="vehiclesNeeded" value="' + esc(o.vehiclesNeeded != null ? o.vehiclesNeeded : 1) + '"></div>' +
      '<div class="field" style="min-width:100px;flex:1 1 100px;margin-bottom:0;"><label>Passengers</label><input type="text" inputmode="numeric" data-edit-field="passengers" value="' + esc(o.passengers != null ? o.passengers : "") + '"></div>' +
      '<div class="field" style="min-width:100px;flex:1 1 100px;margin-bottom:0;"><label>Luggage</label><input type="text" inputmode="numeric" data-edit-field="luggage" value="' + esc(o.luggage != null ? o.luggage : "") + '"></div>' +
      '<div class="field" style="min-width:160px;flex:1 1 160px;margin-bottom:0;"><label>Passenger name</label><input type="text" data-edit-field="passengerName" value="' + esc(o.passengerName || "") + '"></div>' +
      '<div class="field" style="min-width:140px;flex:1 1 140px;margin-bottom:0;"><label>Passenger phone</label><input type="text" data-edit-field="passengerPhone" value="' + esc(o.passengerPhone || "") + '"></div>' +
      '<div class="field" style="min-width:100px;flex:1 1 100px;margin-bottom:0;"><label>Price</label><input type="text" inputmode="decimal" data-edit-field="price" value="' + esc(o.price || "") + '"></div>' +
      '<div class="field" style="min-width:120px;flex:1 1 120px;margin-bottom:0;"><label>Currency</label><select data-edit-field="currency">' +
      ["EUR", "USD", "GBP", "CHF"].map(function (c) { return '<option value="' + c + '"' + (c === o.currency ? " selected" : "") + '>' + c + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="field" style="min-width:220px;flex:1 1 220px;margin-bottom:0;"><label>Meet &amp; greet</label><input type="text" data-edit-field="meetGreet" value="' + esc(o.meetGreet || "") + '"></div>' +
      '<div class="field" style="min-width:220px;flex:1 1 220px;margin-bottom:0;"><label>' + (o.specialRide ? "Special request" : "Additional instructions") + '</label><input type="text" data-edit-field="notes" value="' + esc(o.notes || "") + '"></div>' +
      ((o.status === "draft" || o.status === "offered")
        ? '<div style="flex:1 1 100%;"><label class="sp-switch" style="margin-top:2px;"><input type="checkbox" data-edit-field="specialRide"' + (o.specialRide ? " checked" : "") + '><span class="sp-track"></span><span><b>Special ride</b><span class="sp-sub">The partner must choose a driver and a vehicle from their own fleet to accept. Can be changed until the partner accepts.</span></span></label></div>'
        : "") +
      '<div style="flex:1 1 100%;display:flex;align-items:center;gap:10px;">' +
      '<button type="button" class="minibtn good" data-order-edit-save="' + o.id + '">Save changes</button>' +
      (o.status === "draft" ? '<button type="button" class="minibtn good" data-order-edit-send="' + o.id + '">Save &amp; send to partner</button>' : "") +
      '<span class="status" id="editStatus-' + o.id + '" style="margin:0;"></span>' +
      "</div></div></details>";

    var reassignBlock = "";
    if (CLOSED_STATUSES.indexOf(o.status) !== -1) {
      var activePartners = partners.filter(function (p) { return p.status === "active"; });
      var partnerOpts = activePartners.length
        ? activePartners.map(function (p) { return '<option value="' + p.id + '"' + (p.id === o.partnerId ? " selected" : "") + ">" + esc(p.companyName) + "</option>"; }).join("")
        : '<option value="">No active partners</option>';
      reassignBlock =
        '<details class="block">' +
        '<summary class="minibtn" style="display:inline-block;">Reassign to another partner</summary>' +
        '<div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;">' +
        '<div class="field" style="min-width:170px;flex:1 1 170px;margin-bottom:0;"><label>New partner</label><select data-reassign-field="partnerId">' + partnerOpts + "</select></div>" +
        '<div class="field" style="min-width:150px;flex:1 1 150px;margin-bottom:0;"><label>Pickup</label><input type="text" data-reassign-field="pickup" value="' + esc(o.pickup) + '"></div>' +
        '<div class="field" style="min-width:150px;flex:1 1 150px;margin-bottom:0;"><label>Dropoff</label><input type="text" data-reassign-field="dropoff" value="' + esc(o.dropoff) + '"></div>' +
        '<div class="field" style="min-width:130px;flex:1 1 130px;margin-bottom:0;"><label>Date</label><input type="date" data-reassign-field="orderDate" value="' + esc(o.orderDate) + '"></div>' +
        '<div class="field" style="min-width:110px;flex:1 1 110px;margin-bottom:0;"><label>Pickup time</label><input type="time" data-reassign-field="orderTime" value="' + esc(o.orderTime || "") + '"></div>' +
        '<div class="field" style="min-width:100px;flex:1 1 100px;margin-bottom:0;"><label>Price</label><input type="text" data-reassign-field="price" value="' + esc(o.price || "") + '"></div>' +
        '<div class="field" style="min-width:140px;flex:1 1 140px;margin-bottom:0;"><label>Currency</label><select data-reassign-field="currency">' +
        ["EUR", "USD", "GBP", "CHF"].map(function (c) { return '<option value="' + c + '"' + (c === o.currency ? " selected" : "") + '>' + c + "</option>"; }).join("") +
        "</select></div>" +
        '<div style="flex:1 1 100%;display:flex;align-items:center;gap:10px;">' +
        '<button type="button" class="minibtn good" data-order-reassign="' + o.id + '">Reassign &amp; offer to new partner</button>' +
        '<span class="status" id="reassignStatus-' + o.id + '" style="margin:0;"></span>' +
        "</div></div></details>";
    }

    var dateLine = esc(fmtDay(o.orderDate)) + (o.orderTime ? " · pickup " + esc(o.orderTime) : "") + (o.flightBufferMinutes != null ? " · buffer " + esc(o.flightBufferMinutes) + " min" : "") + (o.bufferMinutes != null ? " · waiting " + esc(o.bufferMinutes) + " min" : "");

    var routeBlock =
      '<div style="display:flex;gap:10px;">' +
      '<div class="route-track" style="padding-top:3px;">' +
      '<div class="route-dot"></div>' +
      '<div class="route-dotted" style="min-height:40px;"></div>' +
      '<div class="route-dot end"></div>' +
      "</div>" +
      '<div style="flex:1;min-width:0;padding-bottom:4px;">' +
      '<div style="font-weight:700;font-size:14px;">' + addressLinkHtml(o.pickup) + "</div>" +
      (o.flightNumber
        ? '<div style="margin:7px 0;"><span class="badge" style="background:var(--surface-2);color:var(--ink-2);border:1px solid var(--line);">Flight ' + esc(o.flightNumber) + (o.flightTime ? " · arrives " + esc(o.flightTime) : "") + "</span>" +
          (o.flightStatus ? ' <span class="row-meta" style="display:inline;">' + esc(o.flightStatus) + "</span>" : "") +
          ' <button type="button" class="minibtn" data-flight-refresh="' + o.id + '" style="margin-left:6px;">Refresh flight</button>' +
          ' <span class="status' + (flightMsgs[o.id] ? " " + flightMsgs[o.id].cls : "") + '" id="flightStatus-' + o.id + '" style="margin:0;display:inline;">' + esc(flightMsgs[o.id] ? flightMsgs[o.id].t : "") + "</span>" +
          (o.flightCheckedAt ? '<div class="row-meta" style="margin-top:4px;">Last flight check: ' + esc(new Date(String(o.flightCheckedAt).replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(String(o.flightCheckedAt)) ? "" : "Z")).toLocaleString()) + (o.flightStatus ? " · " + esc(o.flightStatus) : "") + "</div>" : "") +
          (o.flightAutoNote ? '<div class="row-meta" style="margin-top:4px;">✈ ' + esc(o.flightAutoNote) + (o.pickupManual ? " · pickup set by hand (not auto-changed)" : "") + "</div>" : "") +
          "</div>"
        : "") +
      '<div style="font-weight:700;font-size:14px;margin-top:' + (o.flightNumber ? "20" : "7") + 'px;">' + addressLinkHtml(o.dropoff) + "</div>" +
      "</div></div>" +
      '<div class="row-meta" style="margin-top:6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' + dateLine +
      (o.pickup && o.dropoff
        ? ' <a href="' + esc(mapsRouteUrl(o.pickup, o.dropoff)) + '" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:5px;color:var(--accent);text-decoration:none;font-weight:600;">' +
          '<svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 17l5-13 4 9 4-9 1 13" stroke-linecap="round" stroke-linejoin="round"/></svg>Route</a>'
        : "") +
      "</div>";

    var iconRows =
      '<div class="icon-row" style="margin-top:10px;">' +
      '<div class="icon-dot"><svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="10" cy="7" r="3.2"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6"/></svg></div>' +
      esc(o.driverName || "Not assigned") + '<span style="margin-left:auto;color:var(--ink-2);">Driver</span>' +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 10h11l3 4v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-7Z"/><path d="M6.5 13.5h7"/></svg></div>' +
      esc([o.vehicleType, o.vehiclePlate].filter(Boolean).join(" · ") || "Not assigned") + '<span style="margin-left:auto;color:var(--ink-2);">Vehicle</span>' +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="10" cy="7" r="3.2"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6"/></svg></div>' +
      esc(o.passengerName || "—") + (o.passengerPhone ? " · " + esc(o.passengerPhone) : "") + '<span style="margin-left:auto;color:var(--ink-2);">Passenger</span>' +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2 3 6v5c0 4 3 6.5 7 7 4-.5 7-3 7-7V6l-7-4Z"/></svg></div>' +
      esc(o.passengers != null ? o.passengers : "—") + " passengers · " + esc(o.luggage != null ? o.luggage : "—") + " bags" +
      "</div>" +
      '<div class="icon-row">' +
      '<div class="icon-dot"><svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="5" width="16" height="10" rx="2"/><circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none"/></svg></div>' +
      (o.price ? esc(o.price) + " " + esc(o.currency) : "—") +
      "</div>" +
      (o.status === "accepted" || o.status === "completed"
        ? '<div class="row-meta" style="margin-top:8px;">Trip stage: ' + esc(o.tripStage ? STAGE_LABELS[o.tripStage] : "Accepted, not started yet") + "</div>"
        : "");

    var meetGreetBlock = o.meetGreet
      ? '<div class="meetgreet-box">' +
        '<div class="mg-sign">Meet &amp; greet sign</div>' +
        '<div style="display:flex;align-items:flex-start;gap:8px;">' +
        '<svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor" style="margin-top:2px;flex:none;color:var(--warn-ink);" aria-hidden="true"><path d="M3 5h14v2H3zM3 9h14v2H3zM3 13h9v2H3z"/></svg>' +
        '<div class="mg-instruction">' + esc(o.meetGreet) + "</div>" +
        "</div></div>"
      : "";

    var quickCopyBlock =
      '<div class="block" style="margin-top:0;padding-top:0;border-top:0;">' +
      '<div class="dt-grid">' +
      '<div><div class="dt-label">Order number</div><div class="dt-val">' + copyableHtml(o.orderNumber ? "#" + o.orderNumber : "#" + o.id, o.orderNumber || String(o.id)) + "</div></div>" +
      (o.adminNumber
        ? '<div><div class="dt-label">Admin # <span class="tag">Admin only</span></div><div class="dt-val">' + copyableHtml(o.adminNumber, o.adminNumber) + "</div></div>"
        : "") +
      (o.passengerName
        ? '<div><div class="dt-label">Passenger name</div><div class="dt-val">' + copyableHtml(o.passengerName, o.passengerName) + "</div></div>"
        : "") +
      (o.passengerPhone
        ? '<div><div class="dt-label">Passenger phone</div><div class="dt-val mono">' + copyableHtml(o.passengerPhone, o.passengerPhone) + "</div></div>"
        : "") +
      "</div></div>";

    var specialBanner = "";
    if (o.specialRide) {
      var spDone = o.status === "accepted" || o.status === "completed";
      specialBanner = '<div class="sp-banner"><b>Special ride</b>' +
        (spDone
          ? "Driver: " + esc(o.driverName || "—") + " · Vehicle: " + esc(o.vehiclePlate || "—")
          : "The partner must choose a driver and a vehicle from their own fleet before accepting.") +
        (o.notes ? '<div class="sp-req">Special request: ' + esc(o.notes) + "</div>" : "") +
        "</div>";
    }

    el.innerHTML =
      specialBanner +
      changeRequestBlockHtml(o) +
      quickCopyBlock +
      '<div class="block">' +
      routeBlock +
      iconRows +
      meetGreetBlock +
      (o.notes ? '<div class="row-meta" style="margin-top:10px;">Instructions: ' + esc(o.notes) + "</div>" : "") +
      '<div class="row-meta" style="margin-top:10px;">Created ' + esc(fmtDate(o.createdAt)) + (o.respondedAt ? " · responded " + esc(fmtDate(o.respondedAt)) : "") + "</div>" +
      "</div>" +
      evidenceBlock +
      '<div class="block" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' + actions + paxBtnHtml +
      '<button type="button" class="minibtn ghost-crit" data-order-delete="' + o.id + '" data-order-status="' + esc(o.status || "") + '" style="margin-left:auto;">Delete order</button>' +
      "</div>" +
      paxPanelHtml +
      editBlock +
      reassignBlock;
    renderedOrderDetailId = id;
  }

  $("ordersList").addEventListener("click", function (e) {
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      e.stopPropagation();
      copyToClipboard(copyBtn.getAttribute("data-copy"), copyBtn);
      return;
    }
    var toggle = e.target.closest("[data-order-toggle]");
    if (!toggle) return;
    openOrderDetail(Number(toggle.getAttribute("data-order-toggle")));
  });

  $("orderDetailView").addEventListener("click", async function (e) {
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      e.stopPropagation();
      copyToClipboard(copyBtn.getAttribute("data-copy"), copyBtn);
      return;
    }
    var paxToggle = e.target.closest("[data-order-pax-msg]");
    if (paxToggle) {
      e.stopPropagation();
      var paxId = Number(paxToggle.getAttribute("data-order-pax-msg"));
      paxMsgOpenFor = paxMsgOpenFor === paxId ? null : paxId;
      renderOrderDetail(paxId, true);
      return;
    }
    var paxCopyBtn = e.target.closest("[data-pax-copy]");
    if (paxCopyBtn) {
      e.stopPropagation();
      var paxCopyId = Number(paxCopyBtn.getAttribute("data-pax-copy"));
      var paxOrder = orders.filter(function (x) { return x.id === paxCopyId; })[0];
      if (paxOrder) copyPaxMessage(paxMessage(paxOrder), paxCopyBtn);
      return;
    }
    var complete = e.target.closest("[data-order-complete]");
    var cancel = e.target.closest("[data-order-cancel]");
    var lateBtn = e.target.closest("[data-order-late-cancel]");
    var reopenBtn = e.target.closest("[data-order-reopen]");
    var del = e.target.closest("[data-order-delete]");
    var reassign = e.target.closest("[data-order-reassign]");
    var editSave = e.target.closest("[data-order-edit-save], [data-order-edit-send]");
    var noshowConfirm = e.target.closest("[data-noshow-confirm]");
    var noshowReject = e.target.closest("[data-noshow-reject]");

    if (del) {
      e.stopPropagation();
      var delId = Number(del.getAttribute("data-order-delete"));
      var delSt = del.getAttribute("data-order-status") || "";
      var delMsg = "Delete this order everywhere? It will be removed for you and for the partner, and this cannot be undone.";
      if (delSt === "offered" || delSt === "accepted") delMsg += "\n\nThe partner will be notified in WhatsApp that the order is cancelled.";
      if (delSt === "completed") delMsg += "\n\nThis order is completed - deleting it also removes it from earnings and invoices.";
      if (!confirm(delMsg)) return;
      try {
        await api("/api/admin/order-delete", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: delId })
        });
        closeOrderDetail();
        await loadOrders();
      } catch (err) {
        alert("Could not delete the order.");
      }
      return;
    }
    if (reassign) {
      e.stopPropagation();
      var reId = Number(reassign.getAttribute("data-order-reassign"));
      var form = reassign.closest("details");
      var statusEl = $("reassignStatus-" + reId);
      var fields = {};
      form.querySelectorAll("[data-reassign-field]").forEach(function (f) { fields[f.getAttribute("data-reassign-field")] = f.value; });
      if (!fields.partnerId) {
        if (statusEl) { statusEl.textContent = "Pick a partner first."; statusEl.className = "status err"; }
        return;
      }
      reassign.disabled = true;
      if (statusEl) { statusEl.textContent = "Reassigning…"; statusEl.className = "status"; }
      try {
        await api("/api/admin/order-reassign", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: reId, partnerId: Number(fields.partnerId), pickup: fields.pickup, dropoff: fields.dropoff,
            orderDate: fields.orderDate, orderTime: fields.orderTime, price: fields.price, currency: fields.currency
          })
        });
        closeOrderDetail();
        await loadOrders();
      } catch (err) {
        if (statusEl) { statusEl.textContent = "Could not reassign. Try again."; statusEl.className = "status err"; }
        reassign.disabled = false;
      }
      return;
    }
    if (editSave) {
      e.stopPropagation();
      var editId = Number(editSave.getAttribute("data-order-edit-save") || editSave.getAttribute("data-order-edit-send"));
      var sendAfter = editSave.hasAttribute("data-order-edit-send");
      var editForm = editSave.closest("details");
      var editStatusEl = $("editStatus-" + editId);
      var editFields = {};
      editForm.querySelectorAll("[data-edit-field]").forEach(function (f) { editFields[f.getAttribute("data-edit-field")] = f.type === "checkbox" ? f.checked : f.value; });
      if (!editFields.orderNumber || !editFields.pickup || !editFields.dropoff || !editFields.orderDate) {
        if (editStatusEl) { editStatusEl.textContent = "Order number, pickup, dropoff and date are required."; editStatusEl.className = "status err"; }
        return;
      }
      if (sendAfter) {
        var sendSel = editForm.querySelector('[data-edit-field="partnerId"]');
        var sendName = sendSel && sendSel.options[sendSel.selectedIndex] ? sendSel.options[sendSel.selectedIndex].text : "the partner";
        if (!confirm("Save this order and send it to " + sendName + " now? The partner will be notified.")) return;
      }
      editSave.disabled = true;
      if (editStatusEl) { editStatusEl.textContent = sendAfter ? "Saving and sending…" : "Saving…"; editStatusEl.className = "status"; }
      try {
        await api("/api/admin/order-edit", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editId, partnerId: editFields.partnerId, orderNumber: editFields.orderNumber, adminNumber: editFields.adminNumber, pickup: editFields.pickup, dropoff: editFields.dropoff,
            flightNumber: editFields.flightNumber, flightTime: editFields.flightTime, bufferMinutes: editFields.bufferMinutes, flightBufferMinutes: editFields.flightBuffer,
            orderDate: editFields.orderDate, orderTime: editFields.orderTime, vehicleType: editFields.vehicleType,
            vehiclesNeeded: editFields.vehiclesNeeded || "1",
            passengers: editFields.passengers, luggage: editFields.luggage,
            passengerName: editFields.passengerName, passengerPhone: editFields.passengerPhone,
            price: editFields.price, currency: editFields.currency || "EUR",
            meetGreet: editFields.meetGreet, notes: editFields.notes,
            specialRide: editFields.specialRide
          })
        });
        if (sendAfter) {
          await api("/api/admin/order-send-drafts", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: [editId] })
          });
        }
        // The reload below re-renders this same detail panel (it stays open,
        // since openOrderId is unchanged) with the freshly saved values —
        // that's the visible confirmation, so there's no separate "Saved"
        // message that would just be overwritten by it anyway. Forced, since
        // the Edit order panel is still open at this point and would otherwise
        // be skipped by the in-progress-edit guard above.
        await loadOrders(true);
        renderOrderDetail(editId, true);
      } catch (err) {
        var editMsg = (err && err.message === "order_number_taken") ? "This order number is already in use."
          : (err && err.message === "partner_not_active") ? "That partner is not active."
          : sendAfter ? "Could not save and send. Check the order and try again." : "Could not save. Try again.";
        if (editStatusEl) { editStatusEl.textContent = editMsg; editStatusEl.className = "status err"; }
        editSave.disabled = false;
      }
      return;
    }
    if (noshowConfirm) {
      e.stopPropagation();
      var ncId = Number(noshowConfirm.getAttribute("data-noshow-confirm"));
      var ncStatusEl = $("noshowReviewStatus-" + ncId);
      noshowConfirm.disabled = true;
      if (ncStatusEl) { ncStatusEl.textContent = "Confirming…"; ncStatusEl.className = "status"; }
      try {
        await api("/api/admin/order-no-show-review", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: ncId, action: "confirm" })
        });
        closeOrderDetail();
        await loadOrders();
      } catch (err) {
        noshowConfirm.disabled = false;
        if (ncStatusEl) { ncStatusEl.textContent = "Could not confirm. Try again."; ncStatusEl.className = "status err"; }
      }
      return;
    }
    if (noshowReject) {
      e.stopPropagation();
      var nrId = Number(noshowReject.getAttribute("data-noshow-reject"));
      if (!confirm("Reject this no-show report? The order stays marked as a no-show but will no longer need action.")) return;
      var nrStatusEl = $("noshowReviewStatus-" + nrId);
      noshowReject.disabled = true;
      if (nrStatusEl) { nrStatusEl.textContent = "Rejecting…"; nrStatusEl.className = "status"; }
      try {
        await api("/api/admin/order-no-show-review", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: nrId, action: "reject" })
        });
        await loadOrders();
      } catch (err) {
        noshowReject.disabled = false;
        if (nrStatusEl) { nrStatusEl.textContent = "Could not reject. Try again."; nrStatusEl.className = "status err"; }
      }
      return;
    }
    if (!complete && !cancel && !lateBtn && !reopenBtn) return;
    e.stopPropagation();

    if (reopenBtn) {
      var reopenId = Number(reopenBtn.getAttribute("data-order-reopen"));
      if (!confirm("Reopen this order?\n\n" +
        "- It goes back to Accepted and the partner sees it in their active orders again.\n" +
        "- The trip progress is reset, so the partner can walk through the steps again.\n" +
        "- Driver, vehicle and the order details stay as they are.\n" +
        "- It leaves the partner's earnings and invoices until it is completed again. If an invoice was already generated with this order, check it.")) return;
      try {
        await api("/api/admin/order-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: reopenId, reopen: true })
        });
        await loadOrders();
      } catch (err) {
        alert("Could not reopen the order. Only a completed order can be reopened.");
      }
      return;
    }

    if (lateBtn) {
      var lateId = Number(lateBtn.getAttribute("data-order-late-cancel"));
      if (!confirm("Cancel this order and count it as completed?\n\n" +
        "- It becomes Completed with the tag \"Late cancellation\".\n" +
        "- It is included in the partner's invoice and earnings.\n" +
        "- The partner is told in WhatsApp that the order was cancelled.")) return;
      try {
        await api("/api/admin/order-status", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: lateId, lateCancel: true })
        });
        await loadOrders();
      } catch (err) {
        alert("Could not cancel the order. Only an order the partner has accepted can be counted as completed.");
      }
      return;
    }

    try {
      var oid = Number((complete || cancel).getAttribute(complete ? "data-order-complete" : "data-order-cancel"));
      await api("/api/admin/order-status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: oid, status: complete ? "completed" : "cancelled" })
      });
      await loadOrders();
    } catch (err) {
      alert("Could not update the order.");
    }
  });

  wirePagerContainer("ordersPager", function () { return ordersPage; }, function (p) { ordersPage = p; }, renderOrders);
  $("fOrderSearch").addEventListener("input", function () { ordersPage = 1; renderOrders(); });
  $("fOrderPartner").addEventListener("change", function () { ordersPage = 1; renderOrders(); });
  ["change", "input"].forEach(function (ev) {
    $("fDateFrom").addEventListener(ev, function () { ordersPage = 1; renderOrders(); });
    $("fDateTo").addEventListener(ev, function () { ordersPage = 1; renderOrders(); });
  });
  $("fSort").addEventListener("change", function () { ordersPage = 1; renderOrders(); });
  $("fSpecialOnly").addEventListener("change", function () { ordersPage = 1; renderOrders(); });

  /* ---------- gate ---------- */
  function showGate() {
    $("gate").hidden = false;
    $("panelsWrap").hidden = true;
  }

  function tryUnlock() {
    secret = $("secret").value.trim();
    if (!secret) { $("gateStatus").textContent = "Enter the password."; return; }
    try { sessionStorage.setItem("fdi_secret", secret); } catch (e) {}
    $("gateStatus").textContent = "";
    $("gate").hidden = true;
    $("panelsWrap").hidden = false;
    loadPartners();
    loadOrders();
    loadAgreements();
    restoreTabFromHash();
  }
  $("unlock").addEventListener("click", tryUnlock);
  $("secret").addEventListener("keydown", function (e) {
    if (e.key === "Enter") tryUnlock();
  });

  try {
    var saved = sessionStorage.getItem("fdi_secret");
    if (saved) {
      secret = saved;
      $("secret").value = saved;
      $("gate").hidden = true;
      $("panelsWrap").hidden = false;
      loadPartners();
      loadOrders();
      loadAgreements();
      restoreTabFromHash();
    }
  } catch (e) {}

  /* ---------- live updates: poll orders every 30s, pause while the tab is hidden ----------
     (This used to be every 5s. Each refresh reads the whole orders table from the database, and the
     database has a daily limit on rows read, so frequent refreshes of a tab left open all day
     used the limit up. When nobody touches the page for 5 minutes it refreshes only every 2 minutes.) */
  var POLL_MS = 30000;
  var IDLE_AFTER_MS = 5 * 60000;
  var IDLE_POLL_MS = 2 * 60000;
  var lastActive = Date.now();
  var lastPollAt = 0;
  ["mousemove", "keydown", "click", "touchstart", "scroll"].forEach(function (ev) {
    document.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true });
  });
  var pollTicks = 0;
  var pollTimer = setInterval(function () {
    if ($("panelsWrap").hidden || document.hidden) return;
    var now = Date.now();
    if (now - lastActive > IDLE_AFTER_MS && now - lastPollAt < IDLE_POLL_MS) return;
    lastPollAt = now;
    loadOrders(true);
    // Partners change less often (new uploads / registrations), so refresh
    // them quietly about every minute to keep the "to review" flags current.
    // Skipped while a partner's detail is open so a refresh never wipes what's being typed there.
    if (++pollTicks % 2 === 0 && openId == null) loadPartners(true);
  }, POLL_MS);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && !$("panelsWrap").hidden) loadOrders(true);
  });
})();
