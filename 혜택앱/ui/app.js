/* 앱 틀: 해시 라우터, 상단 바(가족 프로필 버튼), 하단 탭 5개(aria-current), 화면 설정 적용, 시작, 서비스 워커 등록 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S;
  var TABS = [["today", "오늘", "sun"], ["benefits", "혜택", "gift"], ["apply", "청약", "home"], ["list", "내 목록", "list"], ["me", "내 정보", "user"]];
  if (S.toss) { TABS = TABS.filter(function (t) { return t[0] !== "apply"; }); delete HK.screens.apply; }   // 토스판: 청약 없음(앱인토스 부동산 분양 온보딩 제한)
  var app, bar, view, tabbar, current = null;

  function route() {
    var m = /^#\/([a-z]+)(?:\/(\w+))?/.exec(location.hash || "");
    var name = m ? m[1] : null, arg = m ? m[2] : null;
    if (name === "alerts") name = "list";   // v1 주소 호환
    if (!name || !HK.screens[name]) name = S.onboarded() ? "today" : "start";
    return { name: name, arg: arg };
  }
  function buildShell() {
    app = document.getElementById("app");
    app.innerHTML = "";
    if (S.demo) app.appendChild(h("div", { class: "demo-banner", role: "note" }, S.demo.banner, h("small", { text: S.demo.sub })));
    bar = h("header", { class: "appbar" }, h("h1", { id: "bar-title", text: "" }), h("span", { id: "bar-who" }));
    view = h("main", { class: "view", id: "view" });
    tabbar = h("nav", { class: "tabbar", "aria-label": "주요 메뉴" }, h("ul", null, TABS.map(function (t) {
      return h("li", null, h("a", { href: "#/" + t[0], "data-tab": t[0] }, h("span", { class: "ic-wrap" }, u.icon(t[2])), h("span", { class: "tl-label", text: t[1] })));
    })));
    app.appendChild(bar); app.appendChild(view); app.appendChild(tabbar);
    if (root.ResizeObserver) {
      new ResizeObserver(function () { document.documentElement.style.setProperty("--tabbar-h", tabbar.offsetHeight + "px"); }).observe(tabbar);
      new ResizeObserver(function () { document.documentElement.style.setProperty("--appbar-h", bar.offsetHeight + "px"); }).observe(bar);
    }
  }
  function paintBar() {
    var w = document.getElementById("bar-who"), list = S.profiles();
    w.innerHTML = "";
    if (list.length > 1) w.appendChild(h("button", { type: "button", class: "who-btn", "aria-label": "지금 " + S.whoLabel() + " 정보로 보는 중. 바꾸기", onclick: HK.p.openWho }, u.icon("users"), S.whoLabel()));
  }
  function paintTabs(name) {
    var n = S.agendaIds().length;
    Array.prototype.forEach.call(tabbar.querySelectorAll("a"), function (a) {
      var on = a.dataset.tab === name;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      if (a.dataset.tab === "list") {
        var w = a.querySelector(".ic-wrap"), d = w.querySelector(".dot");
        if (n && !d) { d = h("span", { class: "dot", "aria-hidden": "true" }); w.appendChild(d); }
        if (d) { if (n) d.textContent = n > 99 ? "99+" : String(n); else d.remove(); }
        a.setAttribute("aria-label", "내 목록" + (n ? ", 챙기는 항목 " + n + "개" : ""));
      }
    });
  }
  function render(focus) {
    var r = route(), sc = HK.screens[r.name];
    if (r.name !== "step" && r.name !== "edit") HK.resetDraft && HK.resetDraft();
    if (HK.sheet.isOpen()) HK.sheet.close(true);
    var full = !!sc.full, title = typeof sc.title === "function" ? sc.title(r.arg) : sc.title;
    app.setAttribute("data-route", r.name);
    bar.hidden = full; tabbar.hidden = full;
    var y = current === r.name + (r.arg || "") ? root.scrollY : 0;
    var nv = h("main", { class: full ? "" : "view", id: "view" });
    view.replaceWith(nv); view = nv;
    if (!full) { document.getElementById("bar-title").textContent = title; paintTabs(sc.tab); paintBar(); }
    try { sc.render(view, r.arg); }
    catch (e) {
      root.console && console.error(e);
      view.innerHTML = ""; view.appendChild(HK.v.empty({ tone: "err", icon: "alert", title: "화면을 그리지 못했어요", text: "잠시 뒤 다시 시도해 주세요. 계속되면 내 정보에서 '새 자료 확인'을 눌러 보세요.", actions: [HK.v.btn("다시 시도", function () { HK.rerender(); })] }));
    }
    document.title = (full ? "시작하기" : title) + " · 혜택챙김";
    var same = current === r.name + (r.arg || ""); current = r.name + (r.arg || "");
    if (same) root.scrollTo(0, y);
    else { root.scrollTo(0, 0); if (focus !== false) { var t = document.getElementById("view-title"); if (t) t.focus({ preventScroll: true }); } }
  }
  HK.rerender = function () { render(false); };
  /* 다시 그린 뒤 같은 역할의 버튼(data-fk)으로 포커스를 돌려준다(시트를 닫은 뒤 등) */
  HK.refocus = function (fk) {
    if (!fk) return;
    var sel = '[data-fk="' + (root.CSS && CSS.escape ? CSS.escape(fk) : fk.replace(/"/g, "")) + '"]';
    var el = document.querySelector(sel); if (el) try { el.focus({ preventScroll: false }); } catch (e) { /* 무시 */ }
  };

  function boot() {
    S.loadUi();
    S.loadProfile();
    buildShell();
    root.addEventListener("hashchange", function () { render(true); });
    HK.on("data", function () { if (S.ensureRegions()) return;   /* 처음 받는 도중에 사는 곳을 넣었으면 그 시도 자료를 이어 받는다 */ var r = route(); if (!HK.sheet.isOpen() && !HK.screens[r.name].full) render(false); });
    HK.on("saved", function () { paintTabs(route().name); });
    HK.on("track", function () { paintTabs(route().name); });
    HK.on("profile", function () { if (S.ensureRegions()) return; var r = route(); if (!HK.sheet.isOpen() && !HK.screens[r.name].full) render(false); });
    /* 글자 크기·고대비는 CSS 만으로 바뀐다. 간편 보기는 카드 구성이 달라 다시 그린다. */
    HK.on("ui", function (patch) {
      if (!patch || !("simple" in patch) || HK.sheet.isOpen()) return;
      var a = document.activeElement, fk = a && a.getAttribute && a.getAttribute("data-fk"); render(false); HK.refocus(fk);
    });
    if (!location.hash) location.replace("#/" + (S.onboarded() ? "today" : "start"));
    render(false);
    S.loadData(false);
    var loadedAt = Date.now();
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible") return;
      var today = u.todayISO(), newDay = today !== S.today;
      if (!newDay && Date.now() - loadedAt < 6 * 3600 * 1000) return;
      S.today = today; loadedAt = Date.now(); S.loadData(false);
    });
    if (!S.toss && "serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register("sw.js").catch(function () { /* 오프라인 기능만 빠짐 */ });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})(window);
