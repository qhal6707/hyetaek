/* 내 목록 탭(구 알림): 목록/달력. 목록 = 다가오는 일정 + 진행 상태별 묶음(서류 진행도·메모·상태 바꾸기).
   달력 = Core.calendar.month 월간 보기(오늘 강조, 날짜 누르면 그날 항목, 이전/다음 달). 아래에 알림 설정·.ics·네이티브 안내. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, P = HK.p, V = function () { return HK.v; };
  var LEADS = [[0, "당일"], [1, "1일 전"], [3, "3일 전"], [7, "7일 전"], [14, "14일 전"]];
  var MODE = "list", YM = null, SEL = null, showSkip = false;
  var GROUPS = [["preparing", "준비하는 중"], ["applied", "신청했어요"], ["waiting", "결과 기다려요"], ["interested", "관심 있어요"], ["done", "끝났어요"]];

  function icsButton(cls) {
    return h("button", { type: "button", class: "btn " + (cls || "ghost"), onclick: function () {
      var r = S.ics();
      if (!r.text) { u.toast("캘린더 파일을 만들지 못했어요."); return; }
      if (!r.count) { u.toast("넣을 날짜가 없어요. 마감일이 있는 항목을 저장해 보세요."); return; }
      u.download("혜택챙김_일정.ics", r.text, "text/calendar;charset=utf-8");
      u.toast(r.count + "개 일정을 담은 파일을 받았어요. 열면 캘린더에 추가돼요.");
    } }, u.icon("download", "sm"), "전체 일정 캘린더 파일 받기");
  }
  function settings() {
    var st = S.profile.settings;
    var hour = h("select", { class: "input", id: "n-hour", onchange: function () { st.notifyHour = +hour.value; S.saveProfile(); u.toast("알림 시각을 바꿨어요."); } });
    for (var i = 8; i <= 20; i++) hour.appendChild(h("option", { value: String(i), text: (i < 12 ? "오전 " + i : i === 12 ? "낮 12" : "오후 " + (i - 12)) + "시", selected: i === st.notifyHour }));
    if (st.notifyHour < 8 || st.notifyHour > 20) hour.value = "9";
    var lc = h("div", { class: "chips", role: "group", "aria-labelledby": "n-lead" });
    LEADS.forEach(function (l) {
      lc.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": st.leadDays.indexOf(l[0]) >= 0 ? "true" : "false", onclick: function (e) {
        var i = st.leadDays.indexOf(l[0]);
        if (i >= 0 && st.leadDays.length === 1) { u.toast("하나 이상은 골라 주세요."); return; }
        if (i >= 0) st.leadDays.splice(i, 1); else st.leadDays.push(l[0]);
        st.leadDays.sort(function (a, b) { return b - a; });
        e.currentTarget.setAttribute("aria-pressed", i >= 0 ? "false" : "true"); S.saveProfile(); u.toast("알림 날짜를 바꿨어요.");
      } }, l[1]));
    });
    var native = S.native(), plan = S.data.status === "ok" ? S.plan() : [];
    return h("section", { class: "card", "aria-labelledby": "n-h" }, h("h2", { id: "n-h", text: "언제, 어떻게 알려 드릴까요?" }),
      native ? h("p", { class: "sub", text: "이 기기의 알림으로 " + plan.length + "건을 예약했어요. 저장한 항목이나 설정을 바꾸면 다시 예약해요." })
        : h("p", { class: "sub", text: "이 앱은 서버가 없어 알림은 내 캘린더 앱이 보내요. 아래 파일을 받아 열면 챙기는 일정이 캘린더에 들어가고, 고른 날짜에 미리 알려 줘요." }),
      h("div", { class: "field", style: "margin-top:12px" }, h("label", { for: "n-hour", text: "알림 시각" }), hour),
      h("div", { class: "field" }, h("span", { class: "lbl", id: "n-lead", text: "며칠 전에 알릴까요? (여러 개 선택)" }), lc),
      h("div", { class: "notice info", style: "margin:0" }, u.icon("clock"), h("span", { class: "grow", text: "밤 9시부터 아침 8시까지는 보내지 않아요. 그 시간에 걸리는 알림은 낮 시간으로 옮겨요." })),
      native ? null : h("div", { class: "actions" }, icsButton()),
      !native && plan.length ? h("p", { class: "hint", text: "지금 설정으로는 알림 " + plan.length + "건이 생겨요. 가장 가까운 알림은 " + u.fmtDate(plan[0].fireAt.slice(0, 10)) + " " + plan[0].fireAt.slice(11, 16) + "이에요." }) : null);
  }

  function subText(f) {
    var it = f.item;
    if (f.kind === "ann") { var ev = S.annUpcoming(it)[0]; return "청약 · " + it.sido + (ev ? " · " + ev.label + " " + u.fmtDate(ev.date) + " " + u.ddayText(u.diffDays(S.today, ev.date)) : ""); }
    var d = it.deadline || {};
    if (f.kind === "guide") { var g = d.end ? u.diffDays(S.today, d.end) : null; return it.agency + (d.end ? " · " + u.fmtDate(d.end) + " " + (d.endLabel || "기한") + (g >= 0 ? " · " + u.ddayText(g) : " · 지남") : ""); }
    var pe = P.period(it), t = pe ? pe.text : d.type === "always" ? "상시 신청" : d.type === "unknown" ? "마감 알 수 없음" : !d.end ? "마감 없음" : (function () { var n = u.diffDays(S.today, d.end); return "마감 " + u.fmtDate(d.end) + (n >= 0 ? " · " + u.ddayText(n) : " · 지남"); })();
    return (it.agency || "혜택") + " · " + t;
  }
  function row(id) {
    var f = S.find(id), t = S.trackGet(id);
    if (!f && S.data.status !== "ok" && !S.isGuide(id)) return h("div", { class: "track-row" }, h("div", { class: "t", text: "저장한 혜택·공고" }), h("div", { class: "d", text: "지금은 자료를 불러오지 못해 이름을 보여 드릴 수 없어요. 저장은 그대로 있어요." }));
    if (f && f.kind === "guide") return h("div", { class: "track-row" }, h("div", { class: "t", text: f.item.name }), h("div", { class: "d", text: subText(f) }),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn soft", "data-fk": "ls-" + id, onclick: function () { P.openItem(id); } }, "자세히"),
        h("button", { type: "button", class: "btn ghost", "aria-label": f.item.name + " 알림 끄기", onclick: function () { S.toggleSave(id); HK.rerender(); u.toast("알림 저장을 풀었어요."); } }, "알림 끄기")));
    if (!f) return h("div", { class: "track-row" }, h("div", { class: "t", text: "찾을 수 없는 항목" }), h("div", { class: "d", text: "자료에서 빠졌거나 마감됐을 수 있어요." }),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn ghost", onclick: function () { if (S.isSaved(id)) S.toggleSave(id); S.trackClear(id); HK.rerender(); u.toast("목록에서 지웠어요."); } }, u.icon("trash", "sm"), "목록에서 지우기")));
    var dc = f.kind === "benefit" ? P.docsCount(f.item) : null;
    var tags = [t && t.s ? P.tstate(id) : null, S.isSaved(id) ? h("span", { class: "tstate", style: "background:var(--brand-soft);color:var(--brand-soft-ink)" }, u.icon("bookmarkOn"), "알림 저장") : null,
      dc ? h("span", { class: "dday", text: "서류 " + dc.n + "/" + dc.total }) : null].filter(Boolean);
    return h("div", { class: "track-row" },
      h("div", { class: "t", text: f.item.name }), h("div", { class: "d", text: subText(f) }),
      tags.length ? h("div", { style: "display:flex;gap:6px;flex-wrap:wrap" }, tags) : null,
      t && t.n ? h("p", { class: "memo" }, h("span", { class: "sr-only", text: "메모: " }), t.n) : null,
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn soft", "data-fk": "ls-" + id, onclick: function () { P.openItem(id); } }, "자세히"),
        h("button", { type: "button", class: "btn ghost", "data-fk": "lt-" + id, onclick: function () { P.openTrack(id, f.item.name, function () { HK.rerender(); HK.refocus("lt-" + id); }); } }, u.icon("flag", "sm"), t && t.s ? "상태 바꾸기" : "진행 상태 표시")));
  }
  function listView(view) {
    var ev = S.events(), ids = S.agendaIds(), tr = S.profile.track || {}, plans = S.safe(function () { return S.guide.activePlans(S.profile, S.today); }) || [];
    // 다가오는 일정
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: "다가오는 일정" }), h("span", { class: "count", text: ev.length + "개" })));
    if (!ids.length && !plans.length) {
      view.appendChild(V().empty({ tone: "brand", icon: "bookmark", title: "아직 챙기는 항목이 없어요",
        text: "이사·퇴사·출산처럼 지금 겪는 일의 날짜를 넣거나, " + (S.toss ? "혜택" : "혜택·청약 공고") + "에서 '알림 저장'을 누르면 날짜가 여기에 모여요.",
        actions: [V().btn("상황별 할 일 고르기", function () { location.hash = "#/benefits/guide"; }, "primary", "check"),
          S.toss ? V().btn("맞춤 혜택 보기", function () { location.hash = "#/benefits"; }, "ghost", "gift") : V().btn("청약 공고 보기", function () { location.hash = "#/apply"; }, "ghost", "home")] }));
    } else if (!ev.length) {
      view.appendChild(V().empty({ icon: "calendar", title: "다가오는 날짜가 없어요", text: "챙기는 항목이 상시 신청이거나 마감일을 알 수 없어요. 아래 목록에서 공식 안내를 확인하세요." }));
    } else {
      var tl = h("ul", { class: "tl card", style: "padding:18px 16px 4px" });
      ev.slice(0, 8).forEach(function (e) {
        var dd = u.diffDays(S.today, e.date);
        tl.appendChild(h("li", { class: dd <= 7 ? "soon" : "" },
          h("div", { class: "date" }, u.fmtDate(e.date, true), h("span", { class: "dd", text: u.ddayText(dd) })),
          h("button", { type: "button", class: "tl-open", "data-fk": "ev-" + e.id + e.key, onclick: function () { P.openItem(e.id); } }, e.item.name), h("div", { class: "d", text: (e.kind === "benefit" ? "혜택" : e.kind === "guide" ? e.item.agency : "청약") + " · " + e.label })));
      });
      view.appendChild(tl);
      if (ev.length > 8) view.appendChild(h("p", { class: "hint", text: "가까운 8개만 보여 드려요. 달력과 캘린더 파일에는 모두 들어가요." }));
    }
    // 상황별 할 일
    if (plans.length) {
      view.appendChild(h("h2", { class: "group-h" }, "지금 챙기는 상황", h("span", { class: "n", text: plans.length + "개" })));
      view.appendChild(P.situations(plans.length));
    }
    // 진행 상태별
    var placed = {};
    GROUPS.forEach(function (g) {
      var list = Object.keys(tr).filter(function (id) { return tr[id] && tr[id].s === g[0]; });
      if (!list.length) return;
      view.appendChild(h("h2", { class: "group-h" }, g[1], h("span", { class: "n", text: list.length + "개" })));
      view.appendChild(h("div", { class: "card", style: "padding:10px 16px" }, list.map(function (id) { placed[id] = 1; return row(id); })));
    });
    var savedOnly = S.profile.saved.filter(function (id) { return !placed[id] && !(tr[id] && tr[id].s === "skip"); });
    if (savedOnly.length) {
      view.appendChild(h("h2", { class: "group-h" }, "알림만 저장했어요", h("span", { class: "n", text: savedOnly.length + "개" })));
      view.appendChild(h("div", { class: "card", style: "padding:10px 16px" }, savedOnly.map(row)));
    }
    var skip = Object.keys(tr).filter(function (id) { return tr[id] && tr[id].s === "skip"; });
    if (skip.length) {
      var sb = h("div", { hidden: !showSkip, id: "skip-box" }, h("div", { class: "card", style: "padding:10px 16px" }, skip.map(row)));
      view.appendChild(h("button", { type: "button", class: "btn text", "aria-expanded": showSkip ? "true" : "false", "aria-controls": "skip-box", onclick: function (e) { showSkip = !showSkip; sb.hidden = !showSkip; e.currentTarget.setAttribute("aria-expanded", showSkip ? "true" : "false"); } },
        "'관심 없어요'로 숨긴 항목 " + skip.length + "개"));
      view.appendChild(sb);
    }
    if (ids.length) view.appendChild(h("div", { class: "actions" }, h("button", { type: "button", class: "btn ghost", onclick: function () {
      var items = ids.map(function (id) { var f = S.find(id); return f && f.item; }).filter(Boolean);
      var txt = S.safe(function () { return root.Core.share.listText(items, S.today); }); if (!txt) { u.toast("공유할 글을 만들지 못했어요."); return; }
      P.share("챙기는 목록", txt);
    } }, u.icon("share", "sm"), "목록 공유"), h("button", { type: "button", class: "btn ghost", onclick: function () { root.print(); } }, u.icon("print", "sm"), "인쇄")));
  }

  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  function calView(view) {
    if (!YM) { var p = u.parts(S.today); YM = [p[0], p[1]]; }
    var mo = S.month(YM[0], YM[1]);
    if (!mo) { view.appendChild(V().empty({ tone: "err", icon: "alert", title: "달력을 만들지 못했어요", text: "목록 보기에서 일정을 확인해 주세요." })); return; }
    function go(d) { var m = YM[1] + d, y = YM[0]; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } YM = [y, m]; SEL = null; HK.rerender(); HK.refocus(d < 0 ? "cal-prev" : "cal-next"); }
    var card = h("section", { class: "card cal-card", "aria-labelledby": "cal-h", style: "padding:12px 10px" });
    card.appendChild(h("div", { class: "cal-head" },
      h("button", { type: "button", class: "iconbtn", "data-fk": "cal-prev", "aria-label": "이전 달", onclick: function () { go(-1); } }, u.icon("left"), h("span", { text: "이전" })),
      h("h3", { id: "cal-h", "aria-live": "polite", text: YM[0] + "년 " + YM[1] + "월" }),
      h("button", { type: "button", class: "iconbtn", "data-fk": "cal-next", "aria-label": "다음 달", onclick: function () { go(1); } }, h("span", { text: "다음" }), u.icon("right"))));
    var tb = h("tbody");
    var monthItems = [];
    (mo.weeks || []).forEach(function (wk) {
      var tr = h("tr");
      wk.forEach(function (c) {
        if (!c || !c.date || c.inMonth === false) { tr.appendChild(h("td", null)); return; }
        var d = +c.date.slice(8, 10), n = (c.items || []).length;
        if (n) monthItems.push(c);
        var label = u.fmtDate(c.date) + (c.today ? ", 오늘" : "") + (n ? ", 일정 " + n + "개" : "");
        var inner = [h("span", { text: String(d) }), n ? h("span", { class: "dots", "aria-hidden": "true" }, (c.items || []).slice(0, 3).map(function () { return h("i"); })) : null];
        var cell = n ? h("button", { type: "button", class: "day" + (c.today ? " today" : ""), "aria-label": label, "aria-pressed": SEL === c.date ? "true" : "false", "data-fk": "d-" + c.date,
          onclick: function () { SEL = SEL === c.date ? null : c.date; HK.rerender(); HK.refocus("d-" + c.date); } }, inner)
          : h("span", { class: "day" + (c.today ? " today" : ""), "aria-label": label, role: "img" }, inner);
        if (c.today) cell.setAttribute("aria-current", "date");
        tr.appendChild(h("td", null, cell));
      });
      tb.appendChild(tr);
    });
    card.appendChild(h("table", { class: "cal" },h("caption", { class: "sr-only", text: YM[0] + "년 " + YM[1] + "월 달력. 색이 칠해진 날짜에 일정이 있어요." }),
      h("thead", null, h("tr", null, WD.map(function (w, i) { return h("th", { scope: "col", class: i === 0 ? "sun" : "", text: w }); }))), tb));
    card.appendChild(h("p", { class: "hint", text: "색이 칠해진 날짜에 일정이 있어요. 누르면 그날 항목만 보여요." }));
    view.appendChild(card);
    // 그날 / 이번 달 항목
    var cells = SEL ? monthItems.filter(function (c) { return c.date === SEL; }) : monthItems;
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: SEL ? u.fmtDate(SEL, true) + " 일정" : YM[1] + "월 일정 모두" }),
      SEL ? h("button", { type: "button", class: "btn text", onclick: function () { SEL = null; HK.rerender(); } }, "이번 달 모두 보기") : h("span", { class: "count", text: monthItems.reduce(function (s, c) { return s + c.items.length; }, 0) + "개" })));
    if (!cells.length) { view.appendChild(V().empty({ icon: "calendar", title: "이번 달엔 챙길 날짜가 없어요", text: "다음 달 버튼으로 넘겨 보거나 목록 보기에서 확인하세요." })); return; }
    var ul = h("ul", { class: "rows card cal-list", style: "padding:14px 16px" });
    cells.forEach(function (c) {
      c.items.forEach(function (it) {
        var dd = u.diffDays(S.today, c.date);
        ul.appendChild(h("li", null, h("div", { class: "grow" }, h("div", { class: "t", text: it.title }), h("div", { class: "d", text: u.fmtDate(c.date) + (dd >= 0 ? " · " + u.ddayText(dd) : " · 지남") })),
          h("button", { type: "button", class: "btn soft end", "data-fk": "ci-" + it.id + c.date, "aria-label": it.title + " 열기", onclick: function () { P.openItem(it.id); } }, "열기")));
      });
    });
    view.appendChild(ul);
  }

  function render(view) {
    view.appendChild(h("h2", { id: "view-title", tabindex: "-1", class: "sr-only", text: "내 목록" }));
    view.appendChild(h("div", { style: "margin:6px 0 4px" }, P.radioGroup("보기 방식", [["list", "목록"], ["cal", "달력"]], MODE, function (v) { MODE = v; HK.rerender(); var b = document.querySelector('[role=radiogroup][aria-label="보기 방식"] [aria-checked=true]'); if (b) b.focus(); }, "seg big")));
    if (S.data.status === "loading" || S.data.status === "idle") { V().dataGate(view); view.appendChild(settings()); return; }
    var stl = V().staleNotice(); if (stl) view.appendChild(stl);
    if (MODE === "cal") calView(view); else listView(view);
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: "알림 설정" })));
    view.appendChild(settings());
  }
  HK.screens.list = { title: "내 목록", tab: "list", render: render };
})(window);
