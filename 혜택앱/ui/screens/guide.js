/* 안내 화면: 상황별 할 일(#/guide/<상황>), 해마다 오는 일정(#/guide/year), 숨은 돈 찾기, 상담 전화.
   자료(공공데이터) 연결과 상관없이 동작한다. 날짜 계산은 Core.guide, 저장은 S.planDate·planDone·calDone. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, P = HK.p, V = function () { return HK.v; }, G = function () { return S.guide; };
  var YEAR_ALL = false, TEL_N = 6, telAll = false;
  HK.screens = HK.screens || {};

  /* ---------- 작은 부품 ---------- */
  P.tel = function (n, cls) {
    var p = G().phone(n);
    return h("a", { class: "btn " + (cls || "ghost"), href: "tel:" + n.replace(/[^0-9]/g, ""), "aria-label": (p ? p.t + " " : "") + n + " 전화 걸기" }, u.icon("phone", "sm"), n);
  };
  function route(to) { return function () { if (/^edit\//.test(to)) S.editFrom = (location.hash || "").replace(/^#\//, ""); HK.sheet.close(true); location.hash = "#/" + to; }; }
  function goBtn(g, cls) {
    if (!g) return null;
    return g.url ? u.extLink(g.url, g.label, "btn " + (cls || "soft")) : h("button", { type: "button", class: "btn " + (cls || "soft"), onclick: route(g.route) }, g.label, u.icon("right", "sm"));
  }
  function srcLine(src) { return src ? h("p", { class: "src-line" }, "근거: ", u.extLink(src.url, src.name)) : null; }
  /* 근거 조문이 바뀐 것을 자동 대조가 찾았으면 날짜·금액을 그대로 믿지 않게 알린다 */
  P.lawNote = function (src) {
    var c = src && S.safe(function () { return G().srcChange(src.name, S.law); }); if (!c) return null;
    return h("div", { class: "notice warn", style: "margin:10px 0 0" }, u.icon("alert"), h("span", { class: "grow", text: "근거 법이 " + (c.ef ? u.fmtDate(c.ef, true) + "에 " : "") + "바뀌었어요. 기한이나 금액이 달라졌을 수 있으니 공식 안내에서 확인하세요." }));
  };
  function when(start, end) { return (start ? u.fmtDate(start, true) + " ~ " : "") + u.fmtDate(end, !start); }
  function pill(text, cls) { return h("span", { class: "dday" + (cls ? " " + cls : ""), text: text }); }
  function checkedNote() {
    var s = S.safe(function () { return G().stale(S.today, S.law); }); if (!s) return null;
    return s.old ? h("div", { class: "notice warn", role: "status" }, u.icon("clock"), h("span", { class: "grow", text: "이 안내는 " + u.fmtDate(s.checked, true) + "에 확인한 내용이에요. 그 뒤 제도가 바뀌었을 수 있으니 공식 안내를 꼭 확인하세요." }))
      : h("p", { class: "foot-note", text: "법령 원문과 기관 안내를 " + u.fmtDate(s.checked, true) + "에 확인했어요. " + (s.law ? "근거 법 조문은 " + u.fmtDate(s.law, true) + "에 자동으로 다시 대조했어요. " : "") + "날짜 계산은 참고용이고, 마지막 날이 토·일·공휴일이면 다음 평일까지인 경우가 많아요." });
  }

  /* ---------- 상황 고르기 ---------- */
  function sitButton(s) {
    var pr = G().progress(s.id, S.profile, S.today), nx = pr.next;
    var sub = !pr.on ? s.sub : nx ? nx.task.t + " " + (nx.dday === 0 ? "오늘" : "D-" + nx.dday) : pr.done + "/" + pr.total + " 했어요";
    return h("button", { type: "button", class: "sit" + (pr.on ? " on" : ""), "data-fk": "sit-" + s.id, onclick: function () { location.hash = "#/guide/" + s.id; } },
      h("span", { class: "ic", "aria-hidden": "true" }, u.icon(s.icon)),
      h("span", { class: "tx" }, h("b", { text: s.title }), h("small", { text: sub })));
  }
  /* limit 개만 보이고 나머지는 '모두 보기'. 진행 중인 상황이 먼저 */
  P.situations = function (limit) {
    var all = G().SITUATIONS.slice(), on = all.filter(function (s) { return G().progress(s.id, S.profile, S.today).on; });
    var list = on.concat(all.filter(function (s) { return on.indexOf(s) < 0; }));
    return h("div", { class: "sits" }, (limit ? list.slice(0, limit) : list).map(sitButton));
  };
  P.situationCard = function (limit) {
    return h("section", { "aria-labelledby": "sit-h" },
      h("div", { class: "section-h" }, h("h2", { id: "sit-h", text: "요즘 어떤 일이 있으세요?" }),
        limit ? h("button", { type: "button", class: "btn text", onclick: function () { location.hash = "#/benefits/guide"; } }, "모두 보기", u.icon("right", "sm")) : null),
      h("p", { class: "lead", text: "날짜 하나만 넣으면 언제까지 무엇을 해야 하는지 세어 드려요." }),
      P.situations(limit));
  };

  /* ---------- 할 일 카드 ---------- */
  function statePill(v) {
    if (v.done) return pill("했어요", "none");
    if (v.state === "need" || v.state === "todo") return null;
    if (v.state === "past") return pill("기한 지남 · " + u.fmtDate(v.end), "none");
    if (v.state === "later") return pill(u.fmtDate(v.start) + "부터", "none");
    return pill(v.dday === 0 ? "오늘까지" : "D-" + v.dday, v.dday <= 7 ? "soon" : "");
  }
  function taskBody(s, v) {
    var t = v.task, label = t.end || "기한", out = [];
    if (v.end) out.push(h("p", { class: "task-when" }, h("b", { text: label + " " + u.fmtDate(v.end, true) }), v.start ? h("span", { text: " · " + u.fmtDate(v.start, true) + "부터" }) : null));
    else if (v.state === "need") {
      var f = s.dates.filter(function (d) { return d.key === t.rule.base; })[0];
      out.push(h("p", { class: "task-when need" }, h("span", { text: "'" + (f ? f.label : "날짜") + "'을 넣으면 기한을 세어 드려요." })));
    }
    if (v.note) out.push(h("p", { class: "task-when" }, h("b", { text: v.note })));
    out.push(h("p", { class: "task-d", text: t.d }));
    var acts = [t.go ? goBtn(t.go) : null, t.tel ? P.tel(t.tel) : null].filter(Boolean);
    if (acts.length) out.push(h("div", { class: "actions" }, acts));
    out.push(P.lawNote(t.src), srcLine(t.src));
    return out;
  }
  function taskCard(s, v) {
    var id = "tk-" + s.id + "-" + v.id, fk = "tk-" + v.id;
    var cb = h("input", { type: "checkbox", id: id, checked: v.done, "data-fk": fk });
    cb.addEventListener("change", function () { if (S.planDone(s.id, v.id, cb.checked)) { HK.refocus(fk); u.toast(cb.checked ? "했어요로 표시했어요." : "다시 할 일로 돌렸어요."); } });
    return h("li", { class: "task" + (v.done ? " done" : "") },
      h("label", { class: "checkrow", for: id }, cb, h("b", { text: v.task.t })),
      h("div", { class: "task-tags" }, statePill(v), v.task.money ? h("span", { class: "money-tag" }, u.icon("gift"), "돈과 관련된 일") : null),
      v.done ? null : taskBody(s, v));
  }
  function dateField(s, f) {
    var cur = G().plan(S.profile, s.id).dates[f.key] || "", id = "gd-" + f.key;
    var inp = h("input", { class: "input", type: "date", id: id, value: cur, min: f.birth ? "1900-01-01" : "2000-01-01", max: "2099-12-31", "aria-describedby": id + "-h", "data-fk": id });
    var wait = null;
    inp.addEventListener("change", function () {
      clearTimeout(wait);
      wait = setTimeout(function () {
        if (!document.contains(inp) || inp.value === cur || (inp.value && (inp.value < inp.min || inp.value > inp.max))) return;
        if (S.planDate(s.id, f.key, inp.value)) { HK.refocus(id); u.toast(inp.value ? "기한을 계산해 내 목록에도 담았어요." : "날짜를 지웠어요."); }
      }, 450);
    });
    return h("div", { class: "field" }, h("label", { for: id, text: f.label + (f.opt ? " (해당할 때만)" : "") }), inp, h("p", { class: "hint", id: id + "-h", text: f.hint }));
  }
  function situationScreen(view, s) {
    var vs = G().tasks(s.id, S.profile, S.today), pr = G().progress(s.id, S.profile, S.today), nx = pr.next;
    view.appendChild(back("#/benefits/guide", "모든 상황"));
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: s.q }),
      h("p", { text: nx ? "가장 가까운 일은 '" + nx.task.t + "'이에요. " + u.fmtDate(nx.end) + (nx.dday === 0 ? ", 오늘이에요." : "까지 " + nx.dday + "일 남았어요.") : vs.length + "가지를 순서대로 정리했어요." }),
      pr.on ? h("div", { class: "meter on-brand", role: "progressbar", "aria-label": "끝낸 할 일", "aria-valuemin": "0", "aria-valuemax": String(pr.total), "aria-valuenow": String(pr.done), "aria-valuetext": pr.total + "개 중 " + pr.done + "개" }, bar(pr.done / pr.total)) : null,
      pr.on ? h("p", { class: "small", text: pr.total + "개 중 " + pr.done + "개 했어요" }) : null));
    if (s.dates.length) view.appendChild(h("section", { class: "card", "aria-labelledby": "gd-h" }, h("h2", { id: "gd-h", text: "날짜를 알려 주세요" }),
      h("p", { class: "sub", text: "넣은 날짜는 이 기기에만 저장돼요. 넣지 않아도 할 일은 볼 수 있어요." }), s.dates.map(function (f) { return dateField(s, f); })));
    var late = vs.filter(function (v) { return v.state === "past" && !v.done; }).length;
    if (late) view.appendChild(h("div", { class: "notice warn", role: "status" }, u.icon("alert"), h("span", { class: "grow", text: "기한이 지난 일이 " + late + "개 있어요. 늦었더라도 되는 경우가 있으니 기관에 먼저 물어보세요." })));
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: "이렇게 하면 돼요" }), h("span", { class: "count", text: pr.done + "/" + pr.total })));
    view.appendChild(h("ul", { class: "tasks" }, vs.map(function (v) { return taskCard(s, v); })));
    if (pr.on) view.appendChild(h("div", { class: "actions" },
      pr.next ? h("button", { type: "button", class: "btn ghost", onclick: function () { location.hash = "#/list"; } }, u.icon("calendar", "sm"), "내 목록에서 보기") : null,
      h("button", { type: "button", class: "btn ghost", onclick: function () {
        var sh = HK.sheet.open({ title: "이 상황을 지울까요?", body: h("p", { text: "'" + s.title + "'에 넣은 날짜와 체크를 이 기기에서 지워요." }),
          foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "취소"), h("button", { type: "button", class: "btn danger", onclick: function () { sh.close(true); S.planClear(s.id); HK.rerender(); u.toast("지웠어요."); } }, "지우기")] });
      } }, u.icon("trash", "sm"), "이 상황 지우기")));
    var n = checkedNote(); if (n) view.appendChild(n);
  }
  function bar(r) { var i = h("i"); i.style.width = Math.round(Math.max(0, Math.min(1, r)) * 100) + "%"; return i; }
  function back(hash, label) { return h("button", { type: "button", class: "btn text back", onclick: function () { location.hash = hash; } }, u.icon("left", "sm"), label); }

  /* ---------- 해마다 오는 일정 ---------- */
  P.calRow = function (v) {
    var on = S.isSaved(v.id), near = v.open || v.dday <= 60;
    return h("li", null, h("button", { type: "button", class: "cal-btn" + (near ? "" : " far"), "data-fk": "cb-" + v.key, onclick: function () { P.openGuideItem(v.id); } },
      h("span", { class: "grow" }, h("b", { text: v.title }), h("small", { text: v.who + " · " + (near ? u.fmtDate(v.end) + " " + v.label : u.fmtDate(v.start) + " ~ " + u.fmtDate(v.end)) })),
      on ? h("span", { class: "tstate" }, u.icon("bookmarkOn"), "알림") : null,
      near ? pill(v.dday === 0 ? "오늘" : "D-" + v.dday, v.dday <= 7 ? "soon" : v.open ? "" : "none") : null, u.icon("right", "sm")));
  };
  P.openCal = function (key) {
    var v = G().calendarItem(key, S.profile, S.today); if (!v) { u.toast("지난 일정이에요."); return; }
    var opener = document.activeElement, fk = opener && opener.getAttribute && opener.getAttribute("data-fk"), sh;
    var body = h("div", null,
      h("div", { class: "task-tags" }, pill(v.dday < 0 ? "지남" : v.dday === 0 ? "오늘까지" : "D-" + v.dday, v.dday <= 7 ? "soon" : ""), v.money ? h("span", { class: "money-tag" }, u.icon("gift"), "돈과 관련된 일") : null),
      h("p", { class: "task-when" }, h("b", { text: when(v.start, v.end) }), h("span", { text: " · " + v.label })),
      h("p", { class: "task-d" }, h("b", { text: v.who + " " }), v.desc),
      h("div", { class: "actions" }, [v.go ? goBtn(v.go) : null, v.tel ? P.tel(v.tel) : null].filter(Boolean)),
      P.lawNote(v.src), srcLine(v.src),
      h("p", { class: "hint", text: "마지막 날이 토·일·공휴일이면 다음 평일까지인 경우가 많아요. 정확한 날은 공식 안내에서 확인하세요." }),
      h("button", { type: "button", class: "btn ghost block", style: "margin-top:14px", onclick: function () { S.calDone(key, true); sh.close(true); HK.rerender(); u.toast(v.kind === "yearly" ? "끝냈어요. 다음 해에 다시 알려 드릴게요." : "끝냈어요로 표시했어요."); } }, u.icon("check", "sm"), "나는 끝냈거나 해당 없어요"));
    sh = HK.sheet.open({ title: v.title, body: body, foot: [P.saveBtn(v.id)], onClose: function () { HK.rerender(); HK.refocus(fk); } });
  };
  P.openTask = function (sid, tid) {
    var s = G().situation(sid), v = G().tasks(sid, S.profile, S.today).filter(function (x) { return x.id === tid; })[0]; if (!v) return;
    var opener = document.activeElement, fk = opener && opener.getAttribute && opener.getAttribute("data-fk");
    var sh = HK.sheet.open({ title: v.task.t, body: h("div", null, h("div", { class: "task-tags" }, statePill(v)), taskBody(s, v)),
      foot: [h("button", { type: "button", class: "btn primary", onclick: function () { S.planDone(sid, tid, true); sh.close(true); HK.rerender(); u.toast("했어요로 표시했어요."); } }, u.icon("check", "sm"), "했어요"),
        h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(true); location.hash = "#/guide/" + sid; } }, "'" + s.title + "' 전체 보기")],
      onClose: function () { HK.rerender(); HK.refocus(fk); } });
  };
  P.openGuideItem = function (id) { var m = /^(cal|do):([a-z0-9-]+)(?::([a-z0-9-]+))?$/.exec(id); if (!m) return; if (m[1] === "cal") P.openCal(m[2]); else P.openTask(m[2], m[3]); };

  function yearScreen(view) {
    view.appendChild(back("#/benefits/guide", "상황별 할 일"));
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" }, h("h2", { id: "view-title", tabindex: "-1", text: "1년 동안 챙길 날짜는 언제일까요?" }),
      h("p", { text: "세금·장려금·바우처처럼 해마다 돌아오는 날이에요. 필요한 것만 알림 저장을 누르세요." })));
    view.appendChild(P.radioGroup("일정 범위", [["me", "나와 맞는 것"], ["all", "전체"]], YEAR_ALL ? "all" : "me", function (v) { YEAR_ALL = v === "all"; HK.rerender(); var b = document.querySelector('[role=radiogroup][aria-label="일정 범위"] [aria-checked=true]'); if (b) b.focus(); }, "seg"));
    var list = S.sched({ all: true, days: 366 }).filter(function (v) { return YEAR_ALL || v.rel > 0; }), by = {}, order = [];
    list.forEach(function (v) { var k = v.end.slice(0, 7); if (!by[k]) { by[k] = []; order.push(k); } by[k].push(v); });
    order.forEach(function (k) {
      view.appendChild(h("h2", { class: "group-h" }, (k.slice(0, 4) !== S.today.slice(0, 4) ? k.slice(0, 4) + "년 " : "") + (+k.slice(5)) + "월에 끝나요", h("span", { class: "n", text: by[k].length + "개" })));
      view.appendChild(h("ul", { class: "cals card" }, by[k].map(P.calRow)));
    });
    view.appendChild(approxBlock());
    view.appendChild(checkedNote());
  }
  function approxBlock() {
    var l = S.safe(function () { return G().approx(S.profile, S.today); }) || [], f = document.createDocumentFragment();
    l.forEach(function (x) { f.appendChild(h("div", { class: "card", style: "margin-top:14px" }, h("h3", { text: x.t }), h("p", { class: "sub", text: x.when + " · " + x.who }), h("p", { text: x.d }), h("div", { class: "actions" }, goBtn(x.go)))); });
    return f;
  }
  /* 오늘 화면용: 가까운 공통 일정 카드 */
  P.calCard = function (list) {
    if (!list.length) return null;
    return h("section", { class: "card", "aria-labelledby": "cc-h" }, h("h2", { id: "cc-h", text: "이 무렵 다들 챙기는 날은?" }),
      h("ul", { class: "cals" }, list.map(P.calRow)),
      h("button", { type: "button", class: "btn text", onclick: function () { location.hash = "#/guide/year"; } }, "1년 일정 모두 보기", u.icon("right", "sm")));
  };

  /* ---------- 숨은 돈 찾기 ---------- */
  P.moneyBlock = function () {
    return h("section", { class: "hero mini money", "aria-labelledby": "mn-h" }, h("h2", { id: "mn-h", text: "잊고 있던 내 돈이 있을까요?" }),
      h("p", { text: "잠자는 예금, 안 받은 보험금, 카드 포인트, 세금 환급금을 공식 사이트에서 무료로 찾아봐요." }),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", onclick: function () { location.hash = "#/benefits/money"; } }, u.icon("search", "sm"), "숨은 돈 찾기")));
  };
  P.moneyScreen = function (view) {
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" }, h("h2", { id: "view-title", tabindex: "-1", text: "잊고 있던 내 돈, 어디서 찾을까요?" }),
      h("p", { text: "모두 공공·공적 기관이 무료로 운영하는 조회 서비스예요. 이 앱은 주소만 알려 드리고 조회 결과를 보지 않아요." })));
    view.appendChild(h("div", { class: "notice warn" }, u.icon("shield"), h("span", { class: "grow", text: "수수료를 달라거나 문자로 링크를 보내면 사기예요. 반드시 아래 공식 주소로 들어가세요." })));
    view.appendChild(h("div", { class: "finds" }, G().HIDDEN.map(function (x) {
      return h("article", { class: "find" }, h("span", { class: "ic", "aria-hidden": "true" }, u.icon(x.icon)),
        h("div", { class: "tx" }, h("h3", { text: x.t }), h("p", { text: x.d }), h("p", { class: "by", text: x.by + " 운영" })),
        u.extLink(x.url, x.name + " 열기", "btn soft block"));
    })));
    view.appendChild(checkedNote());
  };
  P.guideScreen = function (view) {
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" }, h("h2", { id: "view-title", tabindex: "-1", text: "요즘 어떤 일이 있으세요?" }),
      h("p", { text: "하나를 고르고 날짜를 넣으면 기한을 세어 내 목록에 담아 드려요." })));
    view.appendChild(P.situations());
    var near = S.sched({ days: 60 });
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: "곧 다가오는 공통 일정" }), h("button", { type: "button", class: "btn text", onclick: function () { location.hash = "#/guide/year"; } }, "1년 모두", u.icon("right", "sm"))));
    if (near.length) view.appendChild(h("ul", { class: "cals card" }, near.map(P.calRow)));
    else view.appendChild(h("p", { class: "lead", text: "60일 안에 끝나는 일정이 없어요." }));
    view.appendChild(checkedNote());
  };

  /* ---------- 상담 전화 ---------- */
  P.phonesCard = function () {
    return h("section", { class: "card", "aria-labelledby": "ph-h" }, h("h2", { id: "ph-h", text: "어디에 전화하면 될까요?" }),
      h("p", { class: "sub", text: "모두 공공기관 상담 번호예요. 누르면 전화가 걸려요." }),
      h("ul", { class: "tels" }, G().PHONES.map(function (p, i) {
        return h("li", { hidden: i >= TEL_N && !telAll }, h("a", { href: "tel:" + p.n.replace(/[^0-9]/g, "") }, h("span", { class: "grow" }, h("b", { text: p.t }), h("small", { text: p.d })), h("span", { class: "num" }, u.icon("phone", "sm"), p.n)));
      })),
      telAll ? null : h("button", { type: "button", class: "btn text", onclick: function (e) {
        telAll = true; var l = e.currentTarget.parentNode.querySelectorAll(".tels li"); Array.prototype.forEach.call(l, function (x) { x.hidden = false; });
        e.currentTarget.remove(); var a = l[TEL_N] && l[TEL_N].querySelector("a"); if (a) a.focus();
      } }, "번호 " + (G().PHONES.length - TEL_N) + "개 더 보기", u.icon("down", "sm")));
  };

  HK.screens.guide = { title: function (arg) { return arg === "year" ? "1년 일정" : "상황별 할 일"; }, tab: "benefits", render: function (view, arg) {
    var s = arg ? G().situation(arg) : null;
    if (arg === "year") yearScreen(view); else if (s) situationScreen(view, s); else P.guideScreen(view);
  } };
})(window);
