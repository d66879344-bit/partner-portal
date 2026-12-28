(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var app = $("app");

  var T = {
    en: { title: "Academy", sub: "Short video lessons that show you how to work in the partner portal.", portal: "Open partner portal", all: "All lessons", guide: "Step-by-step guide", share: "Share", copied: "Link copied", speed: "Speed", next: "Next lesson", more: "Lessons", empty: "The lessons are coming soon.", narr: "The narration is in English.", loadErr: "Could not load the lessons. Please try again.", min: "min",
      sec: { "Getting started": "Getting started", "Working with orders": "Working with orders", "Money": "Money" } },
    es: { title: "Academia", sub: "Lecciones en vídeo cortas que le muestran cómo trabajar en el portal de socios.", portal: "Abrir el portal de socios", all: "Todas las lecciones", guide: "Guía paso a paso", share: "Compartir", copied: "Enlace copiado", speed: "Velocidad", next: "Siguiente lección", more: "Lecciones", empty: "Las lecciones estarán disponibles pronto.", narr: "La narración está en inglés.", loadErr: "No se pudieron cargar las lecciones. Inténtelo de nuevo.", min: "min",
      sec: { "Getting started": "Primeros pasos", "Working with orders": "Trabajar con pedidos", "Money": "Pagos" } },
    el: { title: "Academy", sub: "Σύντομα βίντεο που δείχνουν πώς να εργάζεστε στην πύλη συνεργατών.", portal: "Άνοιγμα της πύλης συνεργατών", all: "Όλα τα μαθήματα", guide: "Οδηγός βήμα προς βήμα", share: "Κοινοποίηση", copied: "Ο σύνδεσμος αντιγράφηκε", speed: "Ταχύτητα", next: "Επόμενο μάθημα", more: "Μαθήματα", empty: "Τα μαθήματα έρχονται σύντομα.", narr: "Η αφήγηση είναι στα αγγλικά.", loadErr: "Δεν ήταν δυνατή η φόρτωση των μαθημάτων. Δοκιμάστε ξανά.", min: "λ.",
      sec: { "Getting started": "Πρώτα βήματα", "Working with orders": "Εργασία με παραγγελίες", "Money": "Πληρωμές" } },
    fr: { title: "Académie", sub: "De courtes leçons vidéo qui montrent comment travailler dans le portail partenaire.", portal: "Ouvrir le portail partenaire", all: "Toutes les leçons", guide: "Guide pas à pas", share: "Partager", copied: "Lien copié", speed: "Vitesse", next: "Leçon suivante", more: "Leçons", empty: "Les leçons arrivent bientôt.", narr: "La narration est en anglais.", loadErr: "Impossible de charger les leçons. Veuillez réessayer.", min: "min",
      sec: { "Getting started": "Pour commencer", "Working with orders": "Travailler avec les commandes", "Money": "Paiements" } },
    pt: { title: "Academia", sub: "Aulas em vídeo curtas que mostram como trabalhar no portal de parceiros.", portal: "Abrir o portal de parceiros", all: "Todas as aulas", guide: "Guia passo a passo", share: "Partilhar", copied: "Link copiado", speed: "Velocidade", next: "Próxima aula", more: "Aulas", empty: "As aulas estarão disponíveis em breve.", narr: "A narração é em inglês.", loadErr: "Não foi possível carregar as aulas. Tente novamente.", min: "min",
      sec: { "Getting started": "Primeiros passos", "Working with orders": "Trabalhar com pedidos", "Money": "Pagamentos" } }
  };
  var LANGS = ["en", "es", "el", "fr", "pt"];

  function pickLang() {
    var m = /[?&]lang=([a-z]{2})/i.exec(location.search);
    if (m && LANGS.indexOf(m[1].toLowerCase()) !== -1) return m[1].toLowerCase();
    try { var s = localStorage.getItem("academy_lang"); if (s && LANGS.indexOf(s) !== -1) return s; } catch (e) {}
    var nav = (navigator.language || "en").slice(0, 2).toLowerCase();
    return LANGS.indexOf(nav) !== -1 ? nav : "en";
  }
  var lang = pickLang();
  var lessons = [];
  var loaded = false;
  var failed = false;

  function t(k) { return (T[lang] && T[lang][k]) || T.en[k] || k; }
  function secName(s) { return (T[lang].sec && T[lang].sec[s]) || s; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function fmtDur(sec) {
    sec = Math.round(Number(sec) || 0);
    if (!sec) return "";
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function toast(msg) {
    var el = $("toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove("show"); }, 2000);
  }

  var PLAY = '<span class="play"><svg width="18" height="18" viewBox="0 0 20 20" fill="#0B1E35" aria-hidden="true"><path d="M5 3.2v13.6a.6.6 0 0 0 .9.5l11-6.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z"/></svg></span>';

  function applyChrome() {
    document.documentElement.lang = lang;
    document.title = t("title") + " — " + document.title.split("—").slice(-1)[0].trim();
    $("brandSub").textContent = t("title");
    $("portalBtn").textContent = t("portal");
    $("langSel").value = lang;
  }

  function thumbHtml(l) {
    return '<span class="thumb">' + (l.posterUrl ? '<img src="' + esc(l.posterUrl) + '" alt="" loading="lazy">' : "") + PLAY +
      (l.duration ? '<span class="dur">' + esc(fmtDur(l.duration)) + "</span>" : "") + "</span>";
  }

  function renderList() {
    var html = '<div class="hero"><h1>' + esc(t("title")) + "</h1><p>" + esc(t("sub")) + "</p></div>";
    if (failed) html += '<div class="empty">' + esc(t("loadErr")) + "</div>";
    else if (loaded && !lessons.length) html += '<div class="empty">' + esc(t("empty")) + "</div>";
    else {
      var order = [], by = {};
      lessons.forEach(function (l) {
        var k = l.section || "";
        if (!by[k]) { by[k] = []; order.push(k); }
        by[k].push(l);
      });
      order.forEach(function (k) {
        html += '<section class="section">' + (k ? "<h2>" + esc(secName(k)) + "</h2>" : "") + '<div class="grid">';
        by[k].forEach(function (l) {
          html += '<a class="card" href="#' + esc(l.slug) + '">' + thumbHtml(l) +
            '<span class="card-body"><span class="card-title">' + esc(l.title) + '</span><span class="card-desc">' + esc(l.description) + "</span></span></a>";
        });
        html += "</div></section>";
      });
    }
    app.innerHTML = html;
  }

  var speedValue = "1";
  function renderLesson(l) {
    var idx = lessons.indexOf(l);
    var nextL = lessons[idx + 1];
    var steps = (l.steps || []).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    var side = lessons.map(function (x) {
      return '<button type="button" class="side-item' + (x === l ? " cur" : "") + '" data-slug="' + esc(x.slug) + '">' +
        '<span class="st">' + (x.posterUrl ? '<img src="' + esc(x.posterUrl) + '" alt="" loading="lazy">' : "") + (x.duration ? '<span class="sd">' + esc(fmtDur(x.duration)) + "</span>" : "") + "</span>" +
        '<span class="sn">' + esc(x.title) + "</span></button>";
    }).join("");
    app.innerHTML =
      '<button type="button" class="back" id="backBtn"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4 6 10l6 6"/></svg>' + esc(t("all")) + "</button>" +
      '<div class="player-wrap"><div>' +
      '<div class="video-box"><video id="vid" controls playsinline preload="metadata"' + (l.posterUrl ? ' poster="' + esc(l.posterUrl) + '"' : "") + ' src="' + esc(l.videoUrl) + '"></video></div>' +
      '<div class="tools">' +
      (steps ? '<button type="button" class="tool-btn" id="guideBtn" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01"/></svg>' + esc(t("guide")) + "</button>" : "") +
      '<button type="button" class="tool-btn" id="shareBtn"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12a4 4 0 0 1 0-5.6l2-2a4 4 0 0 1 5.6 5.6l-1 1M12 8a4 4 0 0 1 0 5.6l-2 2a4 4 0 0 1-5.6-5.6l1-1"/></svg>' + esc(t("share")) + "</button>" +
      '<label class="speed">' + esc(t("speed")) + ' <select id="speedSel"><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select></label>' +
      "</div>" +
      (steps ? '<div class="guide" id="guideBox" hidden><ol>' + steps + "</ol></div>" : "") +
      '<h1 class="lesson-title">' + esc(l.title) + "</h1>" +
      '<p class="lesson-desc">' + esc(l.description) + "</p>" +
      (lang !== "en" ? '<p class="note">' + esc(t("narr")) + "</p>" : "") +
      (nextL ? '<div class="next"><button type="button" class="tool-btn" id="nextBtn">' + esc(t("next")) + ": " + esc(nextL.title) + "</button></div>" : "") +
      '</div><aside class="side"><h3>' + esc(t("more")) + "</h3>" + side + "</aside></div>";

    var vid = $("vid"), sel = $("speedSel");
    sel.value = speedValue;
    vid.playbackRate = Number(speedValue);
    vid.addEventListener("loadedmetadata", function () { vid.playbackRate = Number(speedValue); });
    sel.addEventListener("change", function () { speedValue = sel.value; vid.playbackRate = Number(speedValue); });
    $("backBtn").addEventListener("click", function () { location.hash = ""; });
    var gb = $("guideBtn");
    if (gb) gb.addEventListener("click", function () {
      var box = $("guideBox"); var open = box.hidden;
      box.hidden = !open; gb.setAttribute("aria-expanded", String(open));
    });
    $("shareBtn").addEventListener("click", function () {
      var link = location.origin + location.pathname + "#" + l.slug;
      var done = function () { toast(t("copied")); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, function () { fallbackCopy(link); done(); });
      else { fallbackCopy(link); done(); }
    });
    var nb = $("nextBtn");
    if (nb) nb.addEventListener("click", function () { location.hash = nextL.slug; });
    app.querySelectorAll(".side-item").forEach(function (b) {
      b.addEventListener("click", function () { location.hash = b.getAttribute("data-slug"); });
    });
    window.scrollTo(0, 0);
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) {}
  }

  function route() {
    var slug = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    var cur = null;
    if (slug) lessons.forEach(function (l) { if (l.slug === slug) cur = l; });
    var v = document.getElementById("vid");
    if (v) { try { v.pause(); } catch (e) {} }
    if (cur) renderLesson(cur); else { renderList(); if (!slug) window.scrollTo(0, 0); }
  }

  $("langSel").addEventListener("change", function () {
    lang = this.value;
    try { localStorage.setItem("academy_lang", lang); } catch (e) {}
    applyChrome(); route();
  });
  window.addEventListener("hashchange", route);

  applyChrome();
  renderList();
  fetch("/api/academy/lessons", { cache: "no-store" })
    .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
    .then(function (res) {
      if (!res.ok || !res.d || !res.d.lessons) throw new Error("bad");
      lessons = res.d.lessons; loaded = true; route();
    })
    .catch(function () { failed = true; loaded = true; route(); });
})();
