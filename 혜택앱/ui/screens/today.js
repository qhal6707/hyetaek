/* 오늘 탭(홈): 열면 3초 안에 '이번 주 할 일'. Core.home.digest 사용.
   ①고정 안내 ②긴급 배너 ③이번 주 챙길 것(브랜드 블록) ④진행 중 요약 ⑤맞을 수 있는 혜택 TOP3 ⑥정확도 올리기 ⑦조건 바꿔보기 ⑧가족 프로필 칩 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, P = HK.p, V = function () { return HK.v; };
  var KIND = { "benefit-deadline": "신청 마감", "benefit-start": "신청 시작", "apply-special": "청약 특별공급", "apply-rank1": "청약 1순위", "apply-rank2": "청약 2순위", "apply-winner": "당첨자 발표", "guide": "할 일" };

  function whenText(e) { return e.dday === 0 ? "오늘" : e.dday === 1 ? "내일" : "D-" + e.dday; }
  function weekItem(e, i) {
    var kind = e.label || KIND[e.kind] || "일정", title = String(e.title || "");
    var sub = kind + (e.state ? " · " + S.TRACK_LABEL(e.state) : e.saved ? " · 알림 저장함" : "");
    return h("li", null, h("button", { type: "button", class: "week-btn" + (i === 0 ? " first" : ""), "data-fk": "wk-" + e.id + "-" + e.kind,
      "aria-label": whenText(e) + " " + u.fmtDate(e.date) + ", " + title + ", " + sub + ". 열기", onclick: function () { P.openItem(e.id); } },
      h("span", { class: "when" }, h("b", { text: whenText(e) }), h("span", { text: u.fmtDate(e.date) })),
      h("span", { class: "what" }, h("b", { text: title }), h("span", { text: sub })),
      h("span", { class: "go", "aria-hidden": "true" }, h("span", { class: "go-t", text: "열기" }), u.icon("right", "sm"))));
  }
  /* 저장하지 않아도 보여 주는 공통 일정(자동차세·장려금 등). 이미 챙기는 것은 뺀다 */
  function commons() { return S.sched({ days: 45 }).filter(function (v) { return !S.isSaved(v.id); }).slice(0, 3); }
  function hasOwn(dg) { return !!((dg.thisWeek || []).length || (dg.soon || []).length); }
  function hero(dg, sub) {   // sub: 위에 청약 블록이 있어 화면 제목은 그쪽이 가진다(웹판)
    var hid = sub ? "wk-h" : "view-title";
    var wk = dg.thisWeek || [], next = (dg.soon || [])[0];
    var common = wk.length || next ? [] : commons();
    var box = h("section", { class: "hero", "aria-labelledby": hid },
      h("h2", { id: hid, tabindex: "-1", text: common.length ? "곧 챙길 날짜는 언제일까요?" : "이번 주 챙길 것은?" }));
    if (wk.length) {
      box.appendChild(h("p", { text: wk.length > 3 ? "가까운 것부터 3건이에요. 모두 " + wk.length + "건이 있어요." : "7일 안에 날짜가 있는 항목이에요." }));
      box.appendChild(h("ul", { class: "week", "aria-label": "이번 주 일정" }, wk.slice(0, 3).map(weekItem)));
      if (wk.length > 3) box.appendChild(h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand", onclick: function () { location.hash = "#/list"; } }, "이번 주 일정 모두 보기")));
    } else {
      box.appendChild(h("p", { text: next ? "이번 주에 급한 건 없어요. 다음 일정은 이거예요." : common.length ? "이 무렵 많이 챙기는 날이에요. 나에게 맞는 것만 알림을 저장하세요." : "이번 주에 급한 건 없어요. 마음 편히 둘러보세요." }));
      if (next) box.appendChild(h("ul", { class: "week", "aria-label": "다음 일정" }, weekItem(next, 0)));
      else if (common.length) {
        box.appendChild(h("ul", { class: "week", "aria-label": "공통 일정" }, common.map(function (v, i) { return weekItem({ id: v.id, kind: "cal", title: v.title, date: v.end, dday: v.dday, label: v.who + " · " + v.label }, i); })));
        box.appendChild(h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand", onclick: function () { location.hash = "#/guide/year"; } }, "1년 일정 모두 보기")));
      } else box.appendChild(h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", onclick: function () { location.hash = "#/benefits"; } }, u.icon("gift", "sm"), "나에게 맞을 혜택 보기")));
    }
    return box;
  }
  /* 7일 뒤~30일 안의 일정. 이번 주가 비어 첫 항목을 위에 이미 보였으면 건너뜀 */
  function later(dg) {
    var list = (dg.soon || []).slice((dg.thisWeek || []).length ? 0 : 1).slice(0, 5);
    if (!list.length) return null;
    return h("section", { class: "card", "aria-labelledby": "lt-h" }, h("h2", { id: "lt-h", text: "그다음 일정은 언제인가요?" }),
      h("ul", { class: "tl" }, list.map(function (e) {
        return h("li", null, h("div", { class: "date" }, u.fmtDate(e.date, true), h("span", { class: "dd", text: u.ddayText(e.dday) })),
          h("button", { type: "button", class: "tl-open", "data-fk": "lt-" + e.id + "-" + e.kind, onclick: function () { P.openItem(e.id); } }, String(e.title || "")),
          h("div", { class: "d", text: e.label || KIND[e.kind] || "일정" }));
      })));
  }
  /* 앱 안 알림: 지난번에 확인한 뒤 새로 '해당될 수 있어요'가 된 혜택(자료 갱신으로 생김). 기기 안에서만 비교한다 */
  function fresh() {
    var xs = S.newMatches(); if (!xs.length) return null;
    var show = xs.slice(0, 3);
    return h("section", { class: "card fresh", "aria-labelledby": "nw-h" },
      h("h2", { id: "nw-h" }, u.icon("gift", "sm"), "새로 맞는 혜택이 " + xs.length + "개 생겼어요"),
      h("p", { class: "sub", style: "margin:6px 0 0", text: "지난번에 확인한 뒤 새로 올라온 것 중 내 조건에 맞을 수 있는 혜택이에요." }),
      h("ul", { class: "rows" }, show.map(function (m) {
        return h("li", null, h("button", { type: "button", class: "tl-open", "data-fk": "nw-" + m.benefit.id, onclick: function () { P.openBenefit(m); } },
          h("b", { text: m.benefit.name }), h("span", { class: "d", text: (m.benefit.agency || "") + (m.dday != null && m.dday >= 0 ? " · " + u.ddayText(m.dday) : "") })));
      })),
      h("div", { class: "actions" },
        xs.length > show.length ? h("button", { type: "button", class: "btn soft", onclick: function () { location.hash = "#/benefits/match"; } }, "모두 보기") : null,
        h("button", { type: "button", class: "btn ghost", "data-fk": "nw-done", onclick: function () { S.markSeen(); u.toast("확인했어요. 다음에 새로 생기면 다시 알려 드릴게요."); HK.rerender(); } }, u.icon("check", "sm"), "확인했어요")));
  }
  function progress(dg) {
    var c = (dg.progress && dg.progress.counts) || S.trackCounts(), parts = [];
    if (c.preparing) parts.push("신청 준비 " + c.preparing + "건"); if (c.applied) parts.push("신청함 " + c.applied + "건");
    if (c.waiting) parts.push("결과 기다림 " + c.waiting + "건"); if (c.interested) parts.push("관심 " + c.interested + "건");
    var nx = dg.progress && dg.progress.next;
    if (!parts.length && !S.profile.saved.length) return null;
    return h("section", { class: "card", "aria-labelledby": "pg-h" },
      h("h2", { id: "pg-h", text: "진행 중인 건 어떻게 됐나요?" }),
      h("p", { class: "sub", style: "margin:6px 0 0", text: parts.length ? parts.join(" · ") : "알림 저장한 항목 " + S.profile.saved.length + "건이 있어요." }),
      nx ? h("p", { class: "small", style: "margin-top:6px" }, "다음 할 일: ", h("b", { text: nx.title }), " (" + S.TRACK_LABEL(nx.state) + ")") : null,
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn ghost", onclick: function () { location.hash = "#/list"; } }, u.icon("list", "sm"), "내 목록에서 보기")));
  }
  function topCard(m) {
    var b = m.benefit;
    return h("article", { class: "bcard", "aria-labelledby": "tt-" + b.id.replace(/[^A-Za-z0-9]/g, "-") },
      h("div", { class: "top" }, P.level(m), P.dday(m)),
      h("h3", { id: "tt-" + b.id.replace(/[^A-Za-z0-9]/g, "-"), style: "font-size:1.1875rem", text: b.name }),
      h("p", { class: "small muted", style: "margin-top:2px", text: b.agency || "" }),
      P.amount(b),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn soft", "data-fk": "top-" + b.id, onclick: function () { P.openBenefit(m); } }, "자세히 보기"),
        P.linkBtn(b)));
  }
  var FIELD_LABEL = { birth: "나이", gender: "성별", sido: "사는 곳", incomeBand: "소득 구간", household: "가구 형태", status: "지금 상황" };
  function accuracy(dg) {
    var c = dg.completeness; if (!c) return null;
    var miss = (c.missing || []).filter(function (x) { return x.gain > 0; }).slice(0, 2);
    if (c.pct >= 100 && !miss.length) return null;   // 다 넣었으면 할 일이 없으니 카드를 빼요
    var bar = h("i"); bar.style.width = Math.max(0, Math.min(100, c.pct)) + "%";
    return h("section", { class: "card", "aria-labelledby": "ac-h" },
      h("h2", { id: "ac-h", text: "결과를 더 정확하게 하려면?" }),
      h("p", { class: "sub", style: "margin:6px 0 4px", text: c.pct >= 100 ? "필요한 조건을 모두 넣었어요." : "조건 " + c.total + "개 중 " + c.filled + "개를 넣었어요." }),
      h("div", { class: "meter", role: "progressbar", "aria-label": "조건 입력 정도", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(c.pct), "aria-valuetext": c.pct + "%" }, bar),
      miss.length ? h("div", { class: "actions", style: "flex-direction:column" }, miss.map(function (x) {
        var lbl = FIELD_LABEL[x.field] || x.label || "조건";
        return h("button", { type: "button", class: "btn ghost block", style: "justify-content:flex-start;text-align:left", onclick: function () { S.editFrom = "today"; location.hash = "#/edit/" + (S.FIELD_STEP[x.field] || 1); } },
          u.icon("plus", "sm"), h("span", null, h("b", { text: lbl + " 넣기" }), h("span", { class: "muted", text: " · 혜택 " + x.gain + "개가 더 정확해져요" })));
      })) : null);
  }
  /* 조건 바꿔보기: 가정만 해 보고 원래 정보는 그대로 */
  var BANDS = ["b50", "b75", "b100", "b200", "b200p"];
  function whatIfSheet(title, patch) {
    var r = S.whatIf(patch);
    if (!r) { u.toast("계산하지 못했어요."); return; }
    var gained = (r.gained || []).concat(r.upgraded || []).slice(0, 8), lost = (r.lost || []).concat(r.downgraded || []).slice(0, 5);
    var body = h("div", { class: "whatif" },
      h("span", { class: "assume" }, u.icon("swap", "sm"), "가정이에요. 내 정보는 바뀌지 않아요"),
      h("div", { class: "ba" },
        h("div", null, h("span", { text: "지금" }), h("b", { text: String(r.before.maybe) }), h("span", { text: "해당될 수 있어요" })),
        h("span", { class: "arrow", "aria-hidden": "true" }, u.icon("right")),
        h("div", { class: "after" }, h("span", { text: "바꾸면" }), h("b", { text: String(r.after.maybe) }), h("span", { text: "해당될 수 있어요" }))),
      h("p", { class: "small muted", text: "전체 후보는 " + r.before.total + "개에서 " + r.after.total + "개가 돼요." }),
      h("h3", { style: "margin:16px 0 6px", text: gained.length ? "새로 보이거나 더 맞는 혜택" : "새로 늘어나는 혜택은 없어요" }),
      gained.length ? h("ul", { class: "rows" }, gained.map(function (m) { return h("li", null, h("span", { class: "stat-ic ok", "aria-hidden": "true" }, u.icon("plus")), h("div", { class: "grow" }, h("div", { class: "t", text: m.benefit.name }), h("div", { class: "d", text: m.benefit.agency || "" }))); })) : null,
      lost.length ? h("h3", { style: "margin:16px 0 6px", text: "빠지거나 덜 맞게 되는 혜택" }) : null,
      lost.length ? h("ul", { class: "rows" }, lost.map(function (m) { return h("li", null, h("span", { class: "stat-ic no", "aria-hidden": "true" }, u.icon("close")), h("div", { class: "grow" }, h("div", { class: "t", text: m.benefit.name }))); })) : null,
      h("p", { class: "hint", style: "margin-top:14px", text: "실제 자격은 소득·재산 조사 등을 거쳐 소관 기관이 정해요." }));
    HK.sheet.open({ title: title, body: body, foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { HK.sheet.closeTop(); } }, "닫기")] });
  }
  function pickSido() {
    var list = root.Core.region.SIDO.filter(function (s) { return s !== S.profile.sido; });
    var body = h("div", null, h("p", { class: "sub muted", style: "margin-bottom:12px", text: "어디로 이사한다고 가정해 볼까요?" }),
      h("div", { class: "chips" }, list.map(function (s) { return h("button", { type: "button", class: "chip", onclick: function () { HK.sheet.closeTop(true); whatIfSheet(s + "로 이사하면?", { sido: s, sigungu: null }); } }, s); })));
    HK.sheet.open({ title: "다른 지역으로 이사하면?", body: body });
  }
  function whatIf() {
    var p = S.profile, btns = [];
    var bi = BANDS.indexOf(p.incomeBand);
    if (bi > 0) btns.push(h("button", { type: "button", class: "btn ghost block", style: "justify-content:flex-start", "data-fk": "wi-income", onclick: function () { whatIfSheet("소득 구간이 한 단계 낮다면?", { incomeBand: BANDS[bi - 1] }); } }, u.icon("swap", "sm"), "소득 구간이 한 단계 낮다면?"));
    else if (bi < 0) btns.push(h("button", { type: "button", class: "btn ghost block", style: "justify-content:flex-start", "data-fk": "wi-income", onclick: function () { whatIfSheet("소득이 중위소득 76~100%라면?", { incomeBand: "b100" }); } }, u.icon("swap", "sm"), "소득이 중위소득 76~100%라면?"));
    btns.push(h("button", { type: "button", class: "btn ghost block", style: "justify-content:flex-start", "data-fk": "wi-move", onclick: pickSido }, u.icon("pin", "sm"), "다른 지역으로 이사하면?"));
    if ((p.status || []).indexOf("jobseeker") < 0) btns.push(h("button", { type: "button", class: "btn ghost block", style: "justify-content:flex-start", "data-fk": "wi-job", onclick: function () { whatIfSheet("일을 쉬고 구직 중이라면?", { status: (p.status || []).filter(function (x) { return x !== "worker"; }).concat(["jobseeker"]) }); } }, u.icon("swap", "sm"), "일을 쉬고 구직 중이라면?"));
    return h("section", { class: "card", "aria-labelledby": "wi-h" },
      h("h2", { id: "wi-h", text: "조건이 바뀌면 어떻게 될까요?" }),
      h("p", { class: "sub", style: "margin:6px 0 0", text: "가정해 보기만 해요. 내 정보는 바뀌지 않아요." }),
      h("div", { class: "actions", style: "flex-direction:column" }, btns));
  }

  function render(view) {
    var who = P.whoChips(); if (who) view.appendChild(who);
    view.appendChild(V().disclaimer());
    var st = S.data.status, ok = st === "ok";
    if (st === "loading" || st === "idle") { V().dataGate(view); view.insertBefore(h("h2", { id: "view-title", tabindex: "-1", class: "sr-only", text: "오늘" }), view.firstChild); return; }
    var dg = S.digest();
    if (!dg) {
      view.appendChild(h("h2", { id: "view-title", tabindex: "-1", class: "sr-only", text: "오늘" }));
      view.appendChild(V().empty({ tone: "err", icon: "alert", title: "오늘 할 일을 정리하지 못했어요", text: "혜택 탭에서 목록을 직접 볼 수 있어요.", actions: [V().btn("혜택 보기", function () { location.hash = "#/benefits"; }, "primary", "gift")] }));
      return;
    }
    if (dg.banner) view.appendChild(h("div", { class: "urgent" + (dg.banner.tone === "urgent" ? "" : " info"), role: "status" }, u.icon(dg.banner.tone === "urgent" ? "alert" : "info"), h("span", { text: dg.banner.text })));
    var web = ok && !!HK.applyHero;   // 웹판은 청약이 먼저(토스판에는 청약이 없다)
    if (web) HK.applyHero(view);
    if (!web || hasOwn(dg)) view.appendChild(hero(dg, web));
    if (ok) { var nw = fresh(); if (nw) view.appendChild(nw); }
    var stale = V().staleNotice(); if (stale) view.appendChild(stale);
    var lt = later(dg); if (lt) view.appendChild(lt);
    if (ok) topBlock(view, dg);
    view.appendChild(P.situationCard(S.ui.simple ? 4 : 6));
    if (!ok) view.appendChild(V().dataCard());
    view.appendChild(P.moneyBlock());
    if (web || hasOwn(dg)) { var cc = P.calCard(commons()); if (cc) view.appendChild(cc); }
    var pg = progress(dg); if (pg) view.appendChild(pg);
    if (ok) { var ac = accuracy(dg); if (ac) view.appendChild(ac); view.appendChild(whatIf()); }
  }
  function topBlock(view, dg) {
    var top = dg.top || [];
    view.appendChild(h("div", { class: "section-h" }, h("h2", { id: "top-h", text: "나에게 맞을 수 있는 혜택" }),
      h("button", { type: "button", class: "btn text", onclick: function () { location.hash = "#/benefits/match"; } }, "더 보기", u.icon("right", "sm"))));
    if (top.length) top.forEach(function (m) { view.appendChild(topCard(m)); });
    else view.appendChild(V().empty({ icon: "filter", title: "지금 조건에 맞는 후보가 없어요", text: "조건을 바꾸거나 혜택 탭에서 검색해 보세요.", actions: [V().btn("혜택 탭 열기", function () { location.hash = "#/benefits"; }, "ghost", "gift")] }));
  }
  HK.screens.today = { title: "오늘", tab: "today", render: render };
})(window);
