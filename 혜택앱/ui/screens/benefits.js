/* 혜택 탭: 검색(초성), 접는 필터, 정렬, 카드(보통·간편), 펼치면 원문 하이라이트·서류·진행 상태, 공유, 인쇄용 보기 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, P = HK.p, V = function () { return HK.v; };
  var F0 = { maybe: false, soon: false, online: false, saved: false, special: false, cat: "" };
  var F = JSON.parse(JSON.stringify(F0)), Q = "", SORT = "rec", moreOpen = false;
  var TAB = null;   // 마지막으로 본 보기(맞춤 혜택·상황별 할 일·숨은 돈 찾기)
  var open = {}, shown = 20, PAGE = 20, FIRST = 10, whole = false;   // whole: 먼저 볼 10개 다음까지 펼쳤는지

  function sid(id) { return id.replace(/[^A-Za-z0-9]/g, "-"); }
  function card(m) {
    var b = m.benefit, id = b.id, oid = "o-" + sid(id), simple = S.ui.simple;
    var d = b.deadline || {};
    var meta = [h("span", { text: b.agency || "소관기관 정보 없음" })];
    var where = b.region && b.region.sido ? b.region.sido + (b.region.sigungu ? " " + b.region.sigungu : "") : "전국";
    if ((b.agency || "").replace(/\s/g, "").indexOf(where.replace(/\s/g, "")) < 0) meta.push(h("span", { text: where }));   // 기관명에 지역이 이미 있으면 한 번만
    meta.push(h("span", { text: b.online ? "온라인 신청" : "방문·기타 신청" }));
    if (d.type === "date" && d.start && d.start > S.today) meta.push(h("span", { text: u.fmtDate(d.start) + "부터 신청" }));
    var dc = P.docsCount(b);
    if (dc) meta.push(h("span", { text: "서류 " + dc.n + "/" + dc.total }));
    var el = h("article", { class: "bcard", "aria-labelledby": "t-" + oid });
    el.appendChild(h("div", { class: "top" }, P.level(m), h("span", { style: "display:flex;gap:6px;flex-wrap:wrap" }, P.tstate(id), P.dday(m))));
    el.appendChild(h("h3", { id: "t-" + oid, text: b.name }));
    if (simple) {
      el.appendChild(h("div", { class: "actions" },
        h("button", { type: "button", class: "btn soft", "data-fk": "more-" + id, onclick: function () { P.openBenefit(m); } }, "자세히"),
        P.linkBtn(b) || h("button", { type: "button", class: "btn ghost", onclick: function () { P.openBenefit(m); } }, "문의처 보기")));
      return el;
    }
    el.appendChild(h("p", { class: "meta" }, meta));
    var am = P.amount(b); if (am) el.appendChild(am);
    if (b.summary) el.appendChild(h("p", { class: "summary", text: b.summary }));
    if (m.reasons && m.reasons.length) el.appendChild(h("ul", { class: "reasons", "aria-label": "맞는 조건" }, m.reasons.map(function (r) { return h("li", null, u.icon("check"), r.label); })));
    if (m.needs && m.needs.length) el.appendChild(h("div", { class: "needs" }, h("b", { text: "확인할 것" }), h("ul", null, m.needs.map(function (n) { return h("li", { text: n }); }))));
    var isOpen = !!open[id];
    var orig = h("div", { class: "orig", id: oid, hidden: !isOpen });
    function fill() { orig.innerHTML = ""; orig.appendChild(P.detail(m, { inline: true, refresh: function () { var n = card(m); el.replaceWith(n); var x = n.querySelector(".expander"); if (x) x.focus(); } })); }
    if (isOpen) fill();
    var exp = h("button", { type: "button", class: "expander", "aria-expanded": isOpen ? "true" : "false", "aria-controls": oid, "data-fk": "exp-" + id, onclick: function () {
      var on = exp.getAttribute("aria-expanded") !== "true"; exp.setAttribute("aria-expanded", on ? "true" : "false"); orig.hidden = !on;
      if (on) { open[id] = 1; if (!orig.firstChild) fill(); } else delete open[id];
    } }, h("span", { text: "선정기준·서류·진행 상태 보기" }), u.icon("down"));
    el.appendChild(exp); el.appendChild(orig);
    el.appendChild(h("div", { class: "actions" },
      P.linkBtn(b) || h("span", { class: "small muted", text: "온라인 신청 주소가 없어요. 소관기관에 문의하세요." }),
      P.saveBtn(id)));
    return el;
  }

  function applyFilters(list) {
    return list.filter(function (m) {
      var b = m.benefit, t = S.trackGet(b.id);
      if (t && t.s === "skip" && !F.saved) return false;
      if (m.special && !F.special && !F.saved && !Q.trim()) return false;   // 특정인용은 접어 둔다(검색하면 나온다)
      if (F.maybe && m.level !== "maybe") return false;
      if (F.soon && !(m.dday != null && m.dday >= 0 && m.dday <= 14)) return false;
      if (F.online && !b.online) return false;
      if (F.saved && !S.isSaved(b.id) && !(t && t.s)) return false;
      if (F.cat && S.category(b) !== F.cat) return false;
      return true;
    });
  }
  function anyFilter() { return F.special || F.maybe || F.soon || F.online || F.saved || !!F.cat; }
  function sorted(list) {
    if (SORT !== "due") return list;
    return list.slice().sort(function (a, b) { var x = a.dday == null || a.dday < 0 ? 1e9 : a.dday, y = b.dday == null || b.dday < 0 ? 1e9 : b.dday; return x - y; });
  }
  /* 검색어가 있으면 Core.search 순서(이름 > 기관 > 요약)로, 조건에 맞는 후보만 */
  function searched(all) {
    if (!Q.trim()) return { list: all, hidden: 0 };
    var by = {}; all.forEach(function (m) { by[m.benefit.id] = m; });
    var hits = S.search(Q), out = [], hidden = 0;
    hits.forEach(function (b) { if (by[b.id]) out.push(by[b.id]); else hidden++; });
    return { list: out, hidden: hidden };
  }

  function render(view, arg) {
    if (arg === "match" || arg === "guide" || arg === "money") TAB = arg;
    var tab = TAB || (S.data.status === "missing" ? "guide" : "match");
    view.appendChild(h("div", { style: "margin:6px 0 10px" }, P.radioGroup("혜택 보기", [["match", "맞춤 혜택"], ["guide", "상황별 할\u00a0일"], ["money", "숨은 돈 찾기"]], tab, function (v) {
      TAB = v; if (location.hash === "#/benefits/" + v) HK.rerender(); else location.hash = "#/benefits/" + v;
      setTimeout(function () { var b = document.querySelector('[role=radiogroup][aria-label="혜택 보기"] [aria-checked=true]'); if (b) b.focus(); }, 0);
    }, "seg big three")));
    if (tab === "guide") P.guideScreen(view); else if (tab === "money") P.moneyScreen(view); else match(view);
  }
  function match(view) {
    view.appendChild(V().disclaimer());
    if (V().dataGate(view)) { view.insertBefore(h("h2", { id: "view-title", tabindex: "-1", class: "sr-only", text: "혜택" }), view.firstChild); return; }
    var all = S.matches(), maybe = all.filter(function (m) { return m.level === "maybe"; }).length, nSpecial = all.filter(function (m) { return m.special; }).length;
    var who = S.profileLine(), miss = S.missingFields();
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: (S.isFamily() ? S.whoLabel() + "에게 " : "나에게 ") + "해당될 수 있는 혜택은?" }),
      h("p", { text: who.length ? who.slice(0, 3).join(" · ") + " 기준" : "아직 조건이 없어 모든 혜택을 '확인이 필요해요'로 보여 드려요." }),
      h("div", { class: "stats" },
        h("div", { class: "stat" }, h("b", { text: String(maybe) }), h("span", { text: "해당될 수 있어요" })),
        h("div", { class: "stat" }, h("b", { text: String(all.length - maybe - nSpecial) }), h("span", { text: "확인이 필요해요" }))),
      miss.length ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", onclick: function () { S.editFrom = "benefits"; location.hash = "#/edit/" + (miss[0] === "나이" ? 1 : miss[0] === "사는 곳" ? 2 : 4); } },
        u.icon("plus", "sm"), miss.join("·") + " 넣고 더 정확하게")) : null));
    var stale = V().staleNotice(); if (stale) view.appendChild(stale);

    // 검색
    var inp = h("input", { type: "search", id: "q", value: Q, placeholder: "혜택·기관 검색 (예: ㅊㄴ)", autocomplete: "off", enterkeyhint: "search", "aria-describedby": "q-help" });
    var clr = h("button", { type: "button", class: "iconbtn clear", "aria-label": "검색어 지우기", hidden: !Q, onclick: function () { Q = ""; inp.value = ""; clr.hidden = true; paintList(); inp.focus(); } }, u.icon("close"));
    var t = null;
    inp.addEventListener("input", function () { clr.hidden = !inp.value; clearTimeout(t); t = setTimeout(function () { Q = inp.value; shown = PAGE; paintList(); }, 180); });
    view.appendChild(h("div", { class: "search", role: "search" }, h("label", { for: "q", class: "sr-only", text: "혜택 검색" }), u.icon("search", "lead"), inp, clr));
    view.appendChild(h("p", { class: "sr-only", id: "q-help", text: "첫 글자 자음만 넣어도 찾아요." }));

    // 필터(기본 1줄 + 더보기) · 정렬
    var cats = {}; all.forEach(function (m) { if (m.special && !F.special) return; var c = S.category(m.benefit); cats[c] = (cats[c] || 0) + 1; });
    function tchip(key, label, ic) { return h("button", { type: "button", class: "chip", "aria-pressed": F[key] ? "true" : "false", "data-fk": "f-" + key, onclick: function () { F[key] = !F[key]; shown = PAGE; HK.rerender(); HK.refocus("f-" + key); } }, ic ? u.icon(ic) : null, label); }
    var more = h("div", { class: "filters-more", id: "f-more", hidden: !moreOpen });
    more.appendChild(h("div", { class: "chips", role: "group", "aria-label": "더 거르기" }, tchip("online", "온라인 신청", "phoneApp"), tchip("saved", "저장·진행 중", "bookmark"), nSpecial ? tchip("special", "특정 대상용 " + nSpecial + "개도 보기") : null));
    var cg = h("div", { class: "chips", role: "group", "aria-label": "분야" });
    [""].concat(S.CATS).forEach(function (c) {
      var n = c ? cats[c] || 0 : all.length - (F.special ? 0 : nSpecial); if (c && !n) return;
      cg.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": F.cat === c ? "true" : "false", "data-fk": "c-" + c, onclick: function () { F.cat = c; shown = PAGE; HK.rerender(); HK.refocus("c-" + c); } }, c || "전체 분야", " ", h("span", { class: "n", text: String(n) })));
    });
    more.appendChild(cg);
    var mb = h("button", { type: "button", class: "chip", "aria-expanded": moreOpen ? "true" : "false", "aria-controls": "f-more", onclick: function () { moreOpen = !moreOpen; more.hidden = !moreOpen; mb.setAttribute("aria-expanded", moreOpen ? "true" : "false"); mbl.textContent = moreOpen ? "필터 접기" : "필터 더보기"; } },
      u.icon("filter"));
    var mbl = h("span", { text: moreOpen ? "필터 접기" : "필터 더보기" }); mb.appendChild(mbl);
    view.appendChild(h("div", { class: "filters" },
      h("div", { class: "chips", role: "group", "aria-label": "결과 거르기" }, tchip("maybe", "해당 가능만"), tchip("soon", "마감 임박"), S.ui.simple ? null : mb),
      S.ui.simple ? null : more));
    view.appendChild(h("div", { class: "toolbar" },
      P.radioGroup("정렬", [["rec", "추천순"], ["due", "마감 가까운 순"]], SORT, function (v) { SORT = v; shown = PAGE; paintList(); })));

    var bar = h("div", { class: "resultbar", role: "status", "aria-live": "polite" });
    var box = h("div", { class: "cards" });
    var after = h("div");
    view.appendChild(bar); view.appendChild(box); view.appendChild(after);
    if (nSpecial && !F.special) view.appendChild(h("p", { class: "hint no-print", style: "margin:4px 2px 12px" }, "북한이탈주민·군인·산재·범죄 피해처럼 특정한 분만 받는 혜택 " + nSpecial + "개는 접어 뒀어요. ",
      h("button", { type: "button", class: "btn text", "data-fk": "sp-open", onclick: function () { F.special = true; shown = PAGE; HK.rerender(); HK.refocus("f-special"); } }, "같이 보기")));
    view.appendChild(h("div", { class: "toolbar tail no-print" },
      h("button", { type: "button", class: "btn ghost", onclick: shareList }, u.icon("share", "sm"), "목록 공유"),
      h("button", { type: "button", class: "btn ghost", onclick: function () { root.print(); } }, u.icon("print", "sm"), "인쇄")));
    if (!S.ui.simple) view.appendChild(h("p", { class: "hint no-print", style: "margin:-4px 2px 8px", text: "공유하는 글에는 나이·소득·사는 곳 같은 내 조건이 들어가지 않아요." }));
    view.appendChild(P.sites("직접 신청하거나 더 찾아보려면?", "benefit"));
    view.appendChild(h("p", { class: "foot-note", text: "'해당될 수 있어요'는 입력한 조건과 공공데이터에 적힌 조건이 겹친다는 뜻이에요. 실제 선정은 소득·재산 조사 등을 거쳐 소관 기관이 정해요." }));

    var current = [];
    function paintList() {
      var s = searched(all), list = sorted(applyFilters(s.list));
      current = list;
      bar.innerHTML = "";
      bar.appendChild(h("span", null, Q.trim() ? "'" + Q.trim() + "' 검색 결과 " : "결과 ", h("b", { text: list.length + "개" }), anyFilter() ? " (필터 적용)" : "",
        s.hidden ? " · 내 조건과 다르거나 사업자용·체험이라 뺀 " + s.hidden + "개" : ""));
      if (anyFilter()) bar.appendChild(h("button", { type: "button", class: "btn text", onclick: function () { F = JSON.parse(JSON.stringify(F0)); HK.rerender(); } }, "필터 해제"));
      box.innerHTML = ""; after.innerHTML = "";
      if (!all.length) {
        box.appendChild(V().empty({ tone: "brand", icon: "filter", title: "지금 조건에 맞는 후보가 없어요",
          text: "조건이 좁으면 후보가 적을 수 있어요. 가구·상황이나 사는 곳을 다시 확인해 보세요. 새 자료가 들어오면 다시 찾아 드려요.",
          actions: [V().btn("조건 다시 보기", function () { S.editFrom = "benefits"; location.hash = "#/edit/3"; }, "primary", "edit")] }));
        return;
      }
      if (!list.length) {
        box.appendChild(V().empty({ icon: Q ? "search" : "filter", title: Q ? "'" + Q.trim() + "'에 맞는 혜택이 없어요" : F.saved ? "저장하거나 진행 중인 혜택이 없어요" : "이 필터에 맞는 혜택이 없어요",
          text: Q ? "다른 낱말이나 첫 자음(예: ㅊㄴ)으로 찾아보세요." : "필터를 줄이면 더 많은 후보를 볼 수 있어요.",
          actions: [V().btn(Q ? "검색어 지우기" : "필터 해제", function () { if (Q) { Q = ""; inp.value = ""; clr.hidden = true; paintList(); inp.focus(); } else { F = JSON.parse(JSON.stringify(F0)); HK.rerender(); } }, "ghost")] }));
        return;
      }
      if (!whole && !Q.trim() && !anyFilter() && SORT === "rec" && list.length > FIRST + 5) {
        var top = S.safe(function () { return root.Core.worth.first(list, FIRST); }) || list.slice(0, FIRST);
        bar.innerHTML = ""; bar.appendChild(h("span", null, "돈으로 받는 것·급한 것부터 ", h("b", { text: top.length + "개" }), "예요"));
        top.forEach(function (m) { box.appendChild(card(m)); });
        after.appendChild(h("button", { type: "button", class: "btn ghost block", "data-fk": "b-all", onclick: function () { whole = true; shown = PAGE; paintList(); bar.scrollIntoView({ block: "center" }); } }, "후보 " + list.length + "개 모두 보기"));
        return;
      }
      list.slice(0, shown).forEach(function (m) { box.appendChild(card(m)); });
      if (list.length > shown) after.appendChild(h("button", { type: "button", class: "btn ghost block", onclick: function (e) {
        var from = shown; shown += PAGE; list.slice(from, shown).forEach(function (m) { box.appendChild(card(m)); });
        if (list.length <= shown) e.currentTarget.remove(); else e.currentTarget.textContent = "더 보기 (" + (list.length - shown) + "개 남음)";
      } }, "더 보기 (" + (list.length - shown) + "개 남음)"));
    }
    function shareList() {
      var txt = S.safe(function () { return root.Core.share.summaryText(S.profile, current, S.today, { limit: 10, includeLabel: false }); });
      if (!txt) { u.toast("공유할 글을 만들지 못했어요."); return; }
      P.share("혜택 후보 목록", txt);
    }
    paintList();
  }
  HK.screens.benefits = { title: "혜택", tab: "benefits", render: render };
})(window);
