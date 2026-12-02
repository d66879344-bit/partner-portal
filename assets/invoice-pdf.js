/* Invoice PDF generator — no external libraries.
   Builds a real A4 PDF in the browser (embedded Open Sans subset: Latin, Greek
   and Cyrillic) from the invoice "doc" the server returns
   (GET /api/partner/invoice or /api/admin/invoice-doc):
     { invoice, issuer: {name, brand, legal, lines, logo?}, supplier, trips }
   Public API:  InvoicePdf.download(doc)   InvoicePdf.open(doc)   InvoicePdf.build(doc) -> Promise<Blob> */
(function () {
  "use strict";

  var W = 595.28, H = 841.89, MX = 42, TOP = 40, BOTTOM = 52;
  var FONT_URL = { regular: "/assets/fonts/invoice-regular.ttf", bold: "/assets/fonts/invoice-bold.ttf" };
  var fontCache = {};
  var logoCache = {};

  var STATUS_LABEL = { generated: "Generated", accepted: "Accepted", processing: "Processing", paid: "Paid" };
  var NOTES = "Invoice covers the 30-day trial period. Trips completed after the trial are not included. Payment is processed within 3–7 business days.";

  /* ---------- TrueType parsing (just what PDF embedding needs) ---------- */
  function parseTTF(buf) {
    var dv = new DataView(buf);
    var n = dv.getUint16(4), t = {};
    for (var i = 0; i < n; i++) {
      var o = 12 + i * 16;
      var tag = String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
      t[tag] = { off: dv.getUint32(o + 8), len: dv.getUint32(o + 12) };
    }
    var head = t.head.off, hhea = t.hhea.off;
    var f = {
      buf: buf, dv: dv,
      upm: dv.getUint16(head + 18),
      bbox: [dv.getInt16(head + 36), dv.getInt16(head + 38), dv.getInt16(head + 40), dv.getInt16(head + 42)],
      asc: dv.getInt16(hhea + 4), desc: dv.getInt16(hhea + 6),
      nHM: dv.getUint16(hhea + 34),
      hmtx: t.hmtx.off,
      used: {}
    };
    // cmap: prefer (3,10) format 12, then (3,1) format 4
    var cm = t.cmap.off, nt = dv.getUint16(cm + 2), best = null;
    for (var k = 0; k < nt; k++) {
      var pid = dv.getUint16(cm + 4 + k * 8), eid = dv.getUint16(cm + 6 + k * 8), so = cm + dv.getUint32(cm + 8 + k * 8);
      var fmt = dv.getUint16(so);
      if (pid === 3 && eid === 10 && fmt === 12) { best = { off: so, fmt: 12 }; break; }
      if (pid === 3 && eid === 1 && fmt === 4) best = best || { off: so, fmt: 4 };
    }
    if (!best) throw new Error("font has no usable cmap");
    f.cmap = best;
    return f;
  }
  function gidOf(f, cp) {
    var dv = f.dv, o = f.cmap.off, i;
    if (f.cmap.fmt === 12) {
      var ng = dv.getUint32(o + 12);
      for (i = 0; i < ng; i++) {
        var g = o + 16 + i * 12, s = dv.getUint32(g), e = dv.getUint32(g + 4);
        if (cp >= s && cp <= e) return dv.getUint32(g + 8) + (cp - s);
      }
      return 0;
    }
    var segX2 = dv.getUint16(o + 6), seg = segX2 / 2;
    var endO = o + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
    for (i = 0; i < seg; i++) {
      if (cp <= dv.getUint16(endO + i * 2)) {
        var st = dv.getUint16(startO + i * 2);
        if (cp < st) return 0;
        var ro = dv.getUint16(rangeO + i * 2), dl = dv.getInt16(deltaO + i * 2);
        if (ro === 0) return (cp + dl) & 0xffff;
        var ga = dv.getUint16(rangeO + i * 2 + ro + (cp - st) * 2);
        return ga === 0 ? 0 : (ga + dl) & 0xffff;
      }
    }
    return 0;
  }
  function advOf(f, gid) {
    var idx = gid < f.nHM ? gid : f.nHM - 1;
    return f.dv.getUint16(f.hmtx + idx * 4);
  }
  // Maps a string to glyph ids; characters the font lacks degrade gracefully.
  var SUBST = { "→": ">", "←": "<", " ": " ", "−": "-" };
  function glyphs(f, str) {
    var out = [], i, cp, g;
    for (i = 0; i < str.length; i++) {
      cp = str.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp < 32) continue;
      g = gidOf(f, cp);
      if (!g && SUBST[String.fromCodePoint(cp)]) { cp = SUBST[String.fromCodePoint(cp)].charCodeAt(0); g = gidOf(f, cp); }
      if (!g) { cp = 63; g = gidOf(f, 63); }
      f.used[g] = cp;
      out.push(g);
    }
    return out;
  }
  function width(f, str, size) {
    var g = glyphs(f, str), w = 0;
    for (var i = 0; i < g.length; i++) w += advOf(f, g[i]);
    return w * size / f.upm;
  }

  /* ---------- page content builder (top-down coordinates) ---------- */
  function hex2(n) { return (n < 16 ? "0" : "") + n.toString(16); }
  function rgb(c) {
    var m = /^#?([0-9a-f]{6})$/i.exec(c || "#000000"); var h = m ? m[1] : "000000";
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]
      .map(function (v) { return v.toFixed(3); }).join(" ");
  }
  function num(v) { return (Math.round(v * 100) / 100).toString(); }

  function Page() { this.ops = []; this.fonts = {}; this.images = {}; }
  Page.prototype.rect = function (x, y, w, h, fill) {
    this.ops.push(rgb(fill) + " rg " + num(x) + " " + num(H - y - h) + " " + num(w) + " " + num(h) + " re f");
  };
  Page.prototype.line = function (x1, y1, x2, y2, wd, col) {
    this.ops.push(rgb(col) + " RG " + num(wd) + " w " + num(x1) + " " + num(H - y1) + " m " + num(x2) + " " + num(H - y2) + " l S");
  };
  Page.prototype.text = function (x, baseY, str, font, size, col) {
    if (!str) return;
    var g = glyphs(font.f, str), hexs = "";
    for (var i = 0; i < g.length; i++) hexs += ("000" + g[i].toString(16)).slice(-4);
    this.fonts[font.name] = font;
    this.ops.push("BT " + rgb(col) + " rg /" + font.name + " " + num(size) + " Tf " + num(x) + " " + num(H - baseY) + " Td <" + hexs + "> Tj ET");
  };
  Page.prototype.image = function (img, x, y, w, h) {
    this.images[img.name] = img;
    this.ops.push("q " + num(w) + " 0 0 " + num(h) + " " + num(x) + " " + num(H - y - h) + " cm /" + img.name + " Do Q");
  };

  function wrap(font, str, size, maxW) {
    var out = [], paras = String(str == null ? "" : str).split(/\r?\n/);
    paras.forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = "";
      if (!words.length) { out.push(""); return; }
      words.forEach(function (w) {
        while (width(font.f, w, size) > maxW) { // hard-break very long tokens
          var cut = w.length - 1;
          while (cut > 1 && width(font.f, w.slice(0, cut), size) > maxW) cut--;
          if (line) { out.push(line); line = ""; }
          out.push(w.slice(0, cut)); w = w.slice(cut);
        }
        var test = line ? line + " " + w : w;
        if (width(font.f, test, size) <= maxW) line = test;
        else { out.push(line); line = w; }
      });
      if (line) out.push(line);
    });
    return out;
  }

  /* ---------- helpers ---------- */
  function fmtDay(d) {
    if (!d) return "";
    var p = String(d).slice(0, 10).split("-");
    return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : String(d);
  }
  function money(v) { return (Math.round(Number(v) * 100) / 100).toFixed(2); }

  /* ---------- layout ---------- */
  var INK = "#16202e", MUTED = "#6b7686", LINE = "#e3e8ef";

  function layout(doc, fonts, logo) {
    var R = fonts.regular, B = fonts.bold;
    var inv = doc.invoice || {}, iss = doc.issuer || {}, sup = doc.supplier || {};
    var brand = iss.brand || "#1a6fd1";
    var pages = [], p, y;
    var CW = W - MX * 2;

    function newPage() { p = new Page(); pages.push(p); y = TOP; }
    newPage();

    // Header: brand (or logo) left, INVOICE + number right
    var headTop = y, headH = logo ? 54 : 34;
    if (logo) {
      var lh = 54, lw = logo.w * lh / logo.h;
      p.image(logo, MX, y, lw, lh);
    } else {
      p.text(MX, y + 22, iss.name || "", B, 17, brand);
    }
    var title = "INVOICE", tw = width(B.f, title, 20);
    p.text(W - MX - tw, y + 16, title, B, 20, INK);
    var no = "No. " + (inv.invoiceNumber || ""), nw = width(R.f, no, 9);
    p.text(W - MX - nw, y + 30, no, R, 9, MUTED);
    y += headH + 8;
    p.rect(MX, y, CW, 2.2, brand);
    y += 2.2 + 16;

    // Parties
    var colW = (CW - 24) / 2, x2 = MX + colW + 24;
    function party(x, label, name, lines) {
      var yy = y;
      p.text(x, yy + 7, label.toUpperCase(), B, 7, MUTED); yy += 14;
      wrap(B, name, 10.5, colW).forEach(function (l) { p.text(x, yy + 8, l, B, 10.5, INK); yy += 13; });
      lines.forEach(function (ln) { wrap(R, ln, 9, colW).forEach(function (l) { p.text(x, yy + 7, l, R, 9, INK); yy += 12; }); });
      return yy;
    }
    var supLines = [];
    if (sup.accountId) supLines.push("Account ID: " + sup.accountId);
    if (sup.location) supLines.push(sup.location);
    if (sup.email) supLines.push(sup.email);
    if (sup.phone) supLines.push(sup.phone);
    var y1 = party(MX, "Supplier (partner)", sup.companyName || "", supLines);
    var y2 = party(x2, "Bill to", iss.legal || iss.name || "", iss.lines || []);
    y = Math.max(y1, y2) + 12;

    // Meta strip
    var currency = inv.payCurrency || "";
    var meta = [
      ["Issued", fmtDay(inv.generatedAt)],
      ["Period", fmtDay(inv.periodStart) + " – " + fmtDay(inv.periodEnd)],
      ["Currency", currency],
      ["Status", STATUS_LABEL[inv.status] || inv.status || ""]
    ];
    var mh = 36;
    p.rect(MX, y, CW, mh, "#f4f7fb");
    var cw4 = [CW * 0.2, CW * 0.38, CW * 0.2, CW * 0.22], cx = MX + 10;
    meta.forEach(function (m, i) {
      p.text(cx, y + 13, m[0].toUpperCase(), B, 7, MUTED);
      p.text(cx, y + 27, m[1], B, 9.5, INK);
      cx += cw4[i];
    });
    y += mh + 16;

    // Trips table
    var cols = { n: MX + 4, date: MX + 30, trip: MX + 100, veh: MX + 330, amt: W - MX - 4 };
    var tripW = cols.veh - cols.trip - 10, vehW = cols.amt - 80 - cols.veh;
    function tableHead() {
      p.text(cols.n, y + 8, "#", B, 7, MUTED);
      p.text(cols.date, y + 8, "DATE", B, 7, MUTED);
      p.text(cols.trip, y + 8, "TRIP", B, 7, MUTED);
      p.text(cols.veh, y + 8, "VEHICLE", B, 7, MUTED);
      var aw = width(B.f, "AMOUNT", 7);
      p.text(cols.amt - aw, y + 8, "AMOUNT", B, 7, MUTED);
      y += 13;
      p.line(MX, y, W - MX, y, 1.4, INK);
      y += 2;
    }
    tableHead();

    var trips = doc.trips || [], totals = {}, order = [];
    if (!trips.length) {
      p.text(cols.n, y + 16, "No completed trips in this period.", R, 9, MUTED);
      y += 26;
    }
    trips.forEach(function (t, idx) {
      var pick = wrap(R, t.pickup || "", 9, tripW - 12 > 40 ? tripW : tripW);
      var drop = wrap(R, t.dropoff || "", 9, tripW - 14);
      var veh = wrap(R, t.vehicle || "—", 9, vehW);
      var tripH = pick.length * 11.5 + drop.length * 11.5 + (t.lateCancel ? 14 : 0);
      var rowH = Math.max(tripH, veh.length * 11.5) + 11;
      if (y + rowH > H - BOTTOM - 20) { newPage(); tableHead(); }
      var by = y + 6;
      p.text(cols.n, by + 8, String(idx + 1), R, 9, INK);
      p.text(cols.date, by + 8, fmtDay(t.date), R, 9, INK);
      var ty = by;
      pick.forEach(function (l) { p.text(cols.trip, ty + 8, l, R, 9, INK); ty += 11.5; });
      // small drawn arrow in front of the destination (the font has no arrow glyph)
      var ay = ty + 4.5;
      p.line(cols.trip, ay, cols.trip + 7, ay, 0.8, MUTED);
      p.line(cols.trip + 4.6, ay - 2.4, cols.trip + 7, ay, 0.8, MUTED);
      p.line(cols.trip + 4.6, ay + 2.4, cols.trip + 7, ay, 0.8, MUTED);
      drop.forEach(function (l) { p.text(cols.trip + 14, ty + 8, l, R, 9, INK); ty += 11.5; });
      if (t.lateCancel) {
        var tag = "Late cancellation", tgw = width(B.f, tag, 7) + 10;
        p.rect(cols.trip, ty + 2, tgw, 10.5, "#fff4d6");
        p.text(cols.trip + 5, ty + 9.6, tag, B, 7, "#8a6100");
      }
      var vy = by;
      veh.forEach(function (l) { p.text(cols.veh, vy + 8, l, R, 9, INK); vy += 11.5; });
      var amt = t.price == null ? "—" : money(t.price) + " " + (t.currency || currency);
      var aw2 = width(R.f, amt, 9);
      p.text(cols.amt - aw2, by + 8, amt, R, 9, INK);
      if (t.price != null) {
        var cur = t.currency || currency || "";
        if (!(cur in totals)) { totals[cur] = 0; order.push(cur); }
        totals[cur] += Number(t.price);
      }
      y += rowH;
      p.line(MX, y, W - MX, y, 0.6, LINE);
    });

    // Total(s)
    if (!order.length) { order.push(currency || ""); totals[order[0]] = 0; }
    var totH = order.length * 20 + 8;
    if (y + totH > H - BOTTOM - 20) { newPage(); }
    y += 10;
    var boxW = 210, bx = W - MX - boxW;
    p.line(bx, y, W - MX, y, 1.4, INK);
    order.forEach(function (cur, i) {
      var lbl = i === 0 ? "Total" : "", val = money(totals[cur]) + (cur ? " " + cur : "");
      var vw = width(B.f, val, 12);
      if (lbl) p.text(bx, y + 17, lbl, B, 12, INK);
      p.text(W - MX - vw, y + 17, val, B, 12, INK);
      y += 20;
    });
    y += 16;

    // Pay to + Notes
    var payLines = [];
    if (inv.payBankName) payLines.push(inv.payBankName);
    if (inv.payAccountNumber) payLines.push("IBAN / account: " + inv.payAccountNumber);
    var sw = [];
    if (inv.paySwift) sw.push("SWIFT: " + inv.paySwift);
    if (inv.payCurrency) sw.push(inv.payCurrency);
    if (sw.length) payLines.push(sw.join(" · "));
    var payH = 14 + 14 + payLines.length * 12 + 14;
    var noteLines = wrap(R, NOTES, 9, colW);
    payH = Math.max(payH, 14 + noteLines.length * 12 + 14);
    if (y + payH > H - BOTTOM - 10) newPage();
    p.line(MX, y, W - MX, y, 0.6, LINE);
    y += 12;
    var py = y;
    p.text(MX, py + 7, "PAY TO", B, 7, MUTED); py += 14;
    wrap(B, inv.payAccountHolder || "", 10, colW).forEach(function (l) { p.text(MX, py + 8, l, B, 10, INK); py += 13; });
    payLines.forEach(function (ln) { wrap(R, ln, 9, colW).forEach(function (l) { p.text(MX, py + 7, l, R, 9, INK); py += 12; }); });
    var ny = y;
    p.text(x2, ny + 7, "NOTES", B, 7, MUTED); ny += 14;
    noteLines.forEach(function (l) { p.text(x2, ny + 7, l, R, 9, INK); ny += 12; });

    // Footer on every page
    var total = pages.length;
    pages.forEach(function (pg, i) {
      var fy = H - BOTTOM + 8;
      pg.line(MX, fy, W - MX, fy, 0.6, LINE);
      pg.text(MX, fy + 14, (iss.name || "") + " · Partner platform", R, 8, MUTED);
      var pn = "Page " + (i + 1) + " of " + total, pw = width(R.f, pn, 8);
      pg.text(W - MX - pw, fy + 14, pn, R, 8, MUTED);
    });
    return pages;
  }

  /* ---------- PDF serialisation ---------- */
  function enc(s) {
    var u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255;
    return u;
  }
  function deflate(u8) {
    if (typeof CompressionStream === "undefined") return Promise.resolve(null);
    try {
      var cs = new CompressionStream("deflate");
      var w = cs.writable.getWriter(); w.write(u8); w.close();
      return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function pdfStr(s) { return "(" + String(s).replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1") + ")"; }

  function serialise(pages, fonts, logo, doc) {
    var objs = [];                     // objs[n-1] = { dict, data }
    function add(dict, data) { objs.push({ dict: dict, data: data || null }); return objs.length; }
    var jobs = [];                     // streams to try compressing
    function addStream(dict, bytes) {
      var n = add(dict, bytes); jobs.push(n - 1); return n;
    }
    add(null); add(null);              // 1 = catalog, 2 = pages (filled at the end)
    var info = add("<< /Title " + pdfStr("Invoice " + ((doc.invoice && doc.invoice.invoiceNumber) || "")) + " /Producer " + pdfStr("Partner platform") + " >>");

    var fontRefs = {};
    ["regular", "bold"].forEach(function (k) {
      var fo = fonts[k], f = fo.f, base = "OpenSans-" + (k === "bold" ? "Bold" : "Regular");
      var gids = Object.keys(f.used).map(Number).sort(function (a, b) { return a - b; });
      if (gids.indexOf(0) === -1) gids.unshift(0);
      var wArr = gids.map(function (g) { return g + " [" + Math.round(advOf(f, g) * 1000 / f.upm) + "]"; }).join(" ");
      var cmap = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n";
      var entries = gids.filter(function (g) { return f.used[g]; });
      for (var i = 0; i < entries.length; i += 100) {
        var chunk = entries.slice(i, i + 100);
        cmap += chunk.length + " beginbfchar\n" + chunk.map(function (g) {
          var cp = f.used[g]; return "<" + ("000" + g.toString(16)).slice(-4) + "> <" + ("000" + cp.toString(16)).slice(-4) + ">";
        }).join("\n") + "\nendbfchar\n";
      }
      cmap += "endcmap CMapName currentdict /CMap defineresource pop end end";
      var base0 = objs.length;
      var t0 = base0 + 1, cid = base0 + 2, desc = base0 + 3, ff = base0 + 4, tu = base0 + 5;
      add("<< /Type /Font /Subtype /Type0 /BaseFont /" + base + " /Encoding /Identity-H /DescendantFonts [" + cid + " 0 R] /ToUnicode " + tu + " 0 R >>");
      add("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /" + base + " /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor " + desc + " 0 R /DW 600 /W [ " + wArr + " ] /CIDToGIDMap /Identity >>");
      add("<< /Type /FontDescriptor /FontName /" + base + " /Flags 32 /FontBBox [" + f.bbox.map(function (v) { return Math.round(v * 1000 / f.upm); }).join(" ") + "] /ItalicAngle 0 /Ascent " + Math.round(f.asc * 1000 / f.upm) + " /Descent " + Math.round(f.desc * 1000 / f.upm) + " /CapHeight 714 /StemV " + (k === "bold" ? 140 : 80) + " /FontFile2 " + ff + " 0 R >>");
      addStream("<< /Length1 " + f.buf.byteLength + " ", new Uint8Array(f.buf));
      addStream("<< ", enc(unescape(encodeURIComponent(cmap))));
      fontRefs[fo.name] = t0;
    });

    var logoRef = null;
    if (logo) logoRef = add("<< /Type /XObject /Subtype /Image /Width " + logo.w + " /Height " + logo.h + " /ColorSpace " + (logo.comps === 1 ? "/DeviceGray" : logo.comps === 4 ? "/DeviceCMYK" : "/DeviceRGB") + " /BitsPerComponent 8 /Filter /DCTDecode", logo.bytes);
    if (logo) objs[logoRef - 1].raw = true;

    var kids = [];
    pages.forEach(function (pg) {
      var content = addStream("<< ", enc(pg.ops.join("\n")));
      var fontRes = Object.keys(pg.fonts).map(function (nm) { return "/" + nm + " " + fontRefs[nm] + " 0 R"; }).join(" ");
      var imgRes = Object.keys(pg.images).length ? " /XObject << /" + logo.name + " " + logoRef + " 0 R >>" : "";
      kids.push(add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /Font << " + fontRes + " >>" + imgRes + " >> /Contents " + content + " 0 R >>"));
    });
    objs[1] = { dict: "<< /Type /Pages /Count " + kids.length + " /Kids [" + kids.map(function (k) { return k + " 0 R"; }).join(" ") + "] >>", data: null };
    objs[0] = { dict: "<< /Type /Catalog /Pages 2 0 R >>", data: null };

    // compress streams (best effort), then write the file
    return Promise.all(jobs.map(function (i) {
      return deflate(objs[i].data).then(function (z) { if (z && z.length < objs[i].data.length) { objs[i].z = z; } });
    })).then(function () {
      var parts = [], offs = [], pos = 0;
      function push(u) { parts.push(u); pos += u.length; }
      push(enc("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"));
      objs.forEach(function (o, i) {
        offs[i] = pos;
        push(enc((i + 1) + " 0 obj\n"));
        if (o.data) {
          var body = o.z || o.data;
          var d = o.dict.replace(/\s*>>\s*$/, " ");
          if (o.z) d += "/Filter /FlateDecode ";
          if (o.raw) d += "";
          push(enc(d + "/Length " + body.length + " >>\nstream\n")); push(body); push(enc("\nendstream\nendobj\n"));
        } else {
          push(enc(o.dict + "\nendobj\n"));
        }
      });
      var xref = pos;
      var x = "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
      offs.forEach(function (o) { x += ("0000000000" + o).slice(-10) + " 00000 n \n"; });
      x += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R /Info " + info + " 0 R >>\nstartxref\n" + xref + "\n%%EOF";
      push(enc(x));
      return new Blob(parts, { type: "application/pdf" });
    });
  }

  /* ---------- assets ---------- */
  function loadFont(key) {
    if (!fontCache[key]) {
      fontCache[key] = fetch(FONT_URL[key], { credentials: "same-origin" }).then(function (r) {
        if (!r.ok) throw new Error("font " + r.status);
        return r.arrayBuffer();
      }).then(function (b) { return b; });
      fontCache[key].catch(function () { delete fontCache[key]; });
    }
    return fontCache[key];
  }
  function parseJpeg(u8) {
    var i = 2;
    while (i < u8.length) {
      if (u8[i] !== 0xff) { i++; continue; }
      var m = u8[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], comps: u8[i + 9] };
      }
      i += 2 + ((u8[i + 2] << 8) | u8[i + 3]);
    }
    throw new Error("bad jpeg");
  }
  function loadLogo(url) {
    if (!url) return Promise.resolve(null);
    if (!logoCache[url]) {
      logoCache[url] = fetch(url, { credentials: "same-origin" }).then(function (r) {
        if (!r.ok) throw new Error("logo " + r.status);
        return r.arrayBuffer();
      }).then(function (b) {
        var u8 = new Uint8Array(b), info = parseJpeg(u8);
        return { name: "Im1", bytes: u8, w: info.w, h: info.h, comps: info.comps };
      }).catch(function () { return null; });   // a missing logo just falls back to the text brand
    }
    return logoCache[url];
  }

  function build(doc) {
    var logoUrl = doc && doc.issuer && doc.issuer.logo;
    return Promise.all([loadFont("regular"), loadFont("bold"), loadLogo(logoUrl)]).then(function (r) {
      // parse fresh each time so the "used glyphs" bookkeeping starts empty
      var fonts = {
        regular: { name: "F1", f: parseTTF(r[0]) },
        bold: { name: "F2", f: parseTTF(r[1]) }
      };
      var pages = layout(doc, fonts, r[2]);
      return serialise(pages, fonts, r[2], doc);
    });
  }

  function fileName(doc) {
    var n = (doc && doc.invoice && doc.invoice.invoiceNumber) || "invoice";
    return "Invoice-" + String(n).replace(/[^A-Za-z0-9._-]+/g, "_") + ".pdf";
  }

  window.InvoicePdf = {
    build: build,
    fileName: fileName,
    download: function (doc) {
      return build(doc).then(function (blob) {
        var url = URL.createObjectURL(blob), a = document.createElement("a");
        a.href = url; a.download = fileName(doc);
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      });
    },
    // Opens the PDF in a new tab (its viewer has the print button).
    // Pass a window opened synchronously inside the click (popup blockers).
    open: function (doc, preWin) {
      var w = preWin || null;
      if (!w) { try { w = window.open("", "_blank"); } catch (e) { w = null; } }
      return build(doc).then(function (blob) {
        var url = URL.createObjectURL(blob);
        if (w) { w.location.href = url; } else { window.location.href = url; }
        setTimeout(function () { URL.revokeObjectURL(url); }, 120000);
      }, function (e) { if (w) w.close(); throw e; });
    }
  };
})();
