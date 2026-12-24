/* 바텀 시트: role=dialog, aria-modal, Esc·뒤 배경으로 닫기, 포커스 가두기, 닫으면 연 버튼으로 포커스 복귀.
   시트 위에 시트(예: 공고 시트 안에서 용어 풀이)를 겹쳐 열 수 있다 — 맨 위 시트만 키보드를 받는다. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h;
  var stack = [], seq = 0;
  function focusables(el) {
    return Array.prototype.filter.call(el.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,summary,[tabindex]:not([tabindex="-1"])'),
      function (x) { return x.offsetParent !== null || x === document.activeElement; });
  }
  function onKey(e) {
    var c = stack[stack.length - 1]; if (!c) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeTop(); return; }
    if (e.key !== "Tab") return;
    var f = focusables(c.sheet); if (!f.length) { e.preventDefault(); return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || !c.sheet.contains(a))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (a === last || !c.sheet.contains(a))) { e.preventDefault(); first.focus(); }
  }
  function setInert(on) {
    var app = document.getElementById("app"); if (!app) return;
    if (on) app.setAttribute("aria-hidden", "true"); else app.removeAttribute("aria-hidden");
    try { app.inert = on; } catch (e) { /* 오래된 브라우저 */ }
  }
  function remove(c, silent) {
    var i = stack.indexOf(c); if (i < 0) return;
    stack.splice(i, 1);
    c.sheet.classList.remove("on"); c.back.classList.remove("on");
    var done = function () { c.back.remove(); c.sheet.remove(); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) done(); else setTimeout(done, 330);
    var below = stack[stack.length - 1];
    if (below) { below.sheet.removeAttribute("aria-hidden"); try { below.sheet.inert = false; } catch (e) { /* 무시 */ } }
    if (!stack.length) { document.removeEventListener("keydown", onKey, true); document.body.classList.remove("locked"); setInert(false); }
    if (c.opener && document.contains(c.opener)) try { c.opener.focus(); } catch (e) { /* 무시 */ }
    if (!silent && c.onClose) c.onClose();
  }
  function closeTop(silent) { var c = stack[stack.length - 1]; if (c) remove(c, silent); }
  function closeAll(silent) { while (stack.length) remove(stack[stack.length - 1], silent); }
  /* open({title, body: Node, foot: Node|Node[]|null, onClose, stack: true면 위에 겹침}) → {close, setBody, el} */
  function open(o) {
    if (stack.length && !o.stack) closeAll(true);
    var id = "sh" + (++seq);
    var c = {};
    var back = h("div", { class: "sheet-back", onclick: function () { remove(c); } });
    var body = h("div", { class: "sheet-body" });
    var sheet = h("div", { class: "sheet" + (o.cls ? " " + o.cls : ""), role: "dialog", "aria-modal": "true", "aria-labelledby": id + "t" },
      h("div", { class: "sheet-head" },
        h("h2", { id: id + "t", tabindex: "-1", text: o.title }),
        h("button", { type: "button", class: "iconbtn", "aria-label": "닫기", onclick: function () { remove(c); } }, u.icon("close"))),
      body);
    function setBody(n, foot) {
      body.innerHTML = ""; body.appendChild(n); body.scrollTop = 0;
      var f = sheet.querySelector(".sheet-foot"); if (f) f.remove();
      if (foot) sheet.appendChild(h("div", { class: "sheet-foot" }, foot));
    }
    setBody(o.body, o.foot);
    c.sheet = sheet; c.back = back; c.opener = document.activeElement; c.onClose = o.onClose;
    var below = stack[stack.length - 1];
    if (below) { below.sheet.setAttribute("aria-hidden", "true"); try { below.sheet.inert = true; } catch (e) { /* 무시 */ } }
    if (!stack.length) { document.addEventListener("keydown", onKey, true); document.body.classList.add("locked"); setInert(true); }
    stack.push(c);
    var z = 60 + stack.length * 2; back.style.zIndex = z; sheet.style.zIndex = z + 1;
    document.body.appendChild(back); document.body.appendChild(sheet);
    requestAnimationFrame(function () { back.classList.add("on"); sheet.classList.add("on"); sheet.querySelector("h2").focus(); });
    return { close: function (silent) { remove(c, silent); }, setBody: setBody, el: sheet };
  }
  HK.sheet = { open: open, close: closeAll, closeTop: closeTop, isOpen: function () { return stack.length > 0; } };
})(window);
