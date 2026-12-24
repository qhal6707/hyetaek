/* 화면 공통 도구: DOM 만들기, 아이콘(인라인 SVG), 날짜, 토스트, 내려받기 */
(function (root) {
  "use strict";
  var HK = root.HK = root.HK || {};
  var NS = "http://www.w3.org/2000/svg";

  /* 아이콘: 24px 격자, 선 1.8 — 모든 아이콘 옆에는 텍스트 라벨을 함께 둔다(아이콘은 aria-hidden) */
  var P = {
    gift: "M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9ZM3 7h18v4H3zM12 7v14M12 7c-1.5-3.5-5.5-4-5.5-1.5S9.5 7 12 7Zm0 0c1.5-3.5 5.5-4 5.5-1.5S14.5 7 12 7Z",
    home: "M3.5 10.5 12 3.5l8.5 7M5.5 9v11h13V9M10 20v-6h4v6",
    bell: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20.5a2.2 2.2 0 0 0 4 0",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5",
    check: "M5 12.5 10 17.5 19 7",
    checkCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12.3l2.7 2.7L16.2 9.5",
    xCircle: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 9l6 6M15 9l-6 6",
    help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.5M12 17h.01",
    alert: "M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17.2h.01",
    info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.8h.01",
    ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
    bookmark: "M6.5 3.5h11v17L12 16.5l-5.5 4v-17Z",
    bookmarkOn: "M6.5 3.5h11v17L12 16.5l-5.5 4v-17ZM9.3 9.8l1.9 1.9 3.6-3.6",
    down: "M6 9l6 6 6-6",
    left: "M15 5l-7 7 7 7",
    right: "M9 5l7 7-7 7",
    close: "M6 6l12 12M18 6 6 18",
    calendar: "M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v5M15.5 3.5v5",
    download: "M12 4v11M7 10.5l5 5 5-5M5 19.5h14",
    upload: "M12 15.5V4.5M7 9l5-5 5 5M5 19.5h14",
    trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5",
    refresh: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.5H15",
    clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5V12l3 2",
    shield: "M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3ZM9 12l2.2 2.2L15.5 10",
    pin: "M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 1 1 13 0c0 4.9-6.5 11-6.5 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
    offline: "M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.4M19 13a10 10 0 0 0-2.3-1.6M2 9.5a15 15 0 0 1 4.5-2.8M12 6a15 15 0 0 1 10 3.5M12 20h.01",
    database: "M12 9c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3ZM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
    edit: "M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4",
    filter: "M4 5.5h16M7 12h10M10 18.5h4",
    sparkle: "M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8L12 3.5ZM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z",
    lock: "M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
    phone: "M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.5 20 4 13.5 3.5 5.6A1.5 1.5 0 0 1 5 4Z",
    plus: "M12 5v14M5 12h14",
    building: "M5 20.5V5.5l7-2.5v17.5M12 8.5l7 2.5v9.5M3.5 20.5h17M8 8h1M8 11.5h1M8 15h1M15 13.5h1M15 17h1",
    phoneApp: "M7.5 3h9v18h-9zM11 18h2",
    sun: "M12 2.8v2.4M12 18.8v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.8 12h2.4M18.8 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7M12 16.4a4.4 4.4 0 1 0 0-8.8 4.4 4.4 0 0 0 0 8.8Z",
    list: "M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01",
    search: "M10.8 17.6a6.8 6.8 0 1 0 0-13.6 6.8 6.8 0 0 0 0 13.6ZM20 20l-4.4-4.4",
    share: "M12 3.5v11.5M7.5 8 12 3.5 16.5 8M5 12.5v7.5h14v-7.5",
    print: "M7 9V3.5h10V9M7 17.5H4.5v-7A1.5 1.5 0 0 1 6 9h12a1.5 1.5 0 0 1 1.5 1.5v7H17M7 14h10v6.5H7z",
    users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.6-3.2 3.2-5 6.5-5s5.9 1.8 6.5 5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2 .7 3.2 2.5 3.5 5.4",
    text: "M3.5 19 8.5 5h1l5 14M5.6 14h6.8M15.8 19l2.7-7.5 2.7 7.5M16.8 16.6h3.4",
    contrast: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 3v18M12 7.5h5M12 12h6M12 16.5h5",
    simple: "M4 4.5h16v6H4zM4 13.5h16v6H4z",
    memo: "M5.5 3.5h13v17h-13zM9 8.5h6M9 12.5h6M9 16.5h3.5",
    flag: "M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11",
    docs: "M7 3.5h7l4 4v13H7zM14 3.5V8h4M9.5 12.5h6M9.5 16h6",
    swap: "M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5",
    book: "M4.5 5.5c2.5-1.3 5-1.3 7.5 0v14c-2.5-1.3-5-1.3-7.5 0zM12 5.5c2.5-1.3 5-1.3 7.5 0v14c-2.5-1.3-5-1.3-7.5 0z"
  };
  function icon(name, cls) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "1.8"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); s.setAttribute("class", "icon" + (cls ? " " + cls : ""));
    var p = document.createElementNS(NS, "path"); p.setAttribute("d", P[name] || P.info); s.appendChild(p);
    return s;
  }

  /* h("div", {class:"x", onclick:fn, "aria-label":"..."}, child, "text", [children]) */
  function h(tag, attrs) {
    var el = document.createElement(tag), a = attrs || {};
    for (var k in a) {
      var v = a[k]; if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") for (var d in v) el.dataset[d] = v[d];
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
  }
  /* 외부 링크는 항상 새 탭 + noopener noreferrer */
  function extLink(href, label, cls) {
    return h("a", { class: (cls || "ext"), href: href, target: "_blank", rel: "noopener noreferrer" }, label, icon("ext"), h("span", { class: "sr-only", text: " (새 창)" }));
  }

  /* 날짜: 'YYYY-MM-DD' 문자열을 기준으로 다룬다(시간대 영향 없음) */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayISO() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parts(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? [+m[1], +m[2], +m[3]] : null; }
  function diffDays(a, b) { var x = parts(a), y = parts(b); if (!x || !y) return null; return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  function fmtDate(s, withYear) {
    var p = parts(s); if (!p) return "날짜 미정";
    var wd = WD[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    return (withYear ? p[0] + "년 " : "") + p[1] + "월 " + p[2] + "일(" + wd + ")";
  }
  function addDays(s, n) { var p = parts(s); if (!p) return s; var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  /* 글 복사: clipboard API → 숨긴 textarea 순서로 시도. 성공 여부를 Promise<boolean>으로 */
  function copyText(text) {
    function legacy() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;width:1px;height:1px";
      document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; } ta.remove(); return ok;
    }
    if (navigator.clipboard && root.isSecureContext) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    return Promise.resolve(legacy());
  }
  function fmtShort(s) { var p = parts(s); return p ? p[1] + "." + p[2] : "미정"; }
  function ddayText(n) { return n == null ? "" : n === 0 ? "오늘" : n > 0 ? "D-" + n : "D+" + (-n); }

  /* 토스트(aria-live) */
  var tEl, tTimer;
  function toast(msg) {
    if (!tEl) { tEl = h("div", { class: "toast", role: "status", "aria-live": "polite" }); document.body.appendChild(tEl); }
    tEl.textContent = msg; tEl.classList.add("on");
    clearTimeout(tTimer); tTimer = setTimeout(function () { tEl.classList.remove("on"); }, 2600);
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "application/octet-stream" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function stripTest(s) { return String(s || ""); }

  HK.u = { h: h, icon: icon, extLink: extLink, pad: pad, todayISO: todayISO, parts: parts, diffDays: diffDays, fmtDate: fmtDate, fmtShort: fmtShort,
    ddayText: ddayText, toast: toast, download: download, stripTest: stripTest, addDays: addDays, copyText: copyText };
})(window);
