/* 청약 탭: [공고 | 내 가점] 전환. 공고(Core.apply.filter)가 기본, 가점(window.Gajum 이식)은 풀이·점수 오르는 날·부적격 점검. 공고 상세 시트(rankChecklist) */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, G = function () { return root.Gajum; }, V = function () { return HK.v; };
  var notice = null, vet = {}, MODE = "ann", KIND = "all";   // ann: 공고, score: 내 가점 · KIND: 공고 종류

  function iso(d) { return d ? d.toISOString().slice(0, 10) : ""; }
  function input() {
    var p = S.profile, a = p.apply || {}, g = G();
    var miss = [];
    if (!p.birth) miss.push("생년월일"); if (a.hasBank && !a.bankJoin) miss.push("청약통장 가입일");
    if (!g || miss.length) return { ok: false, miss: miss };
    var o = { birth: g.parseDate(p.birth), notice: g.parseDate(notice || S.today), married: !!a.married, marriage: a.married ? g.parseDate(a.marriage) : null,
      lastDisposal: g.parseDate(a.lastDisposal), ownsNow: !!a.ownsNow, dependents: +a.dependents || 0, has: !!a.hasBank, join: a.hasBank ? g.parseDate(a.bankJoin) : null,
      spouseJoin: a.hasBank && a.married ? g.parseDate(a.spouseJoin) : null };
    return { ok: true, o: o };
  }

  /* ---------- 가점 입력 시트 ---------- */
  function field(id, label, el, hint) { return h("div", { class: "field" }, h("label", { for: id, text: label }), el, hint ? h("p", { class: "hint", text: hint }) : null); }
  function dateInput(id, v) { return h("input", { class: "input", type: "date", id: id, value: v || "", min: "1900-01-01", max: "2100-12-31" }); }
  function checkRow(id, label, on) { return h("label", { class: "checkrow", for: id }, h("input", { type: "checkbox", id: id, checked: !!on }), h("span", { text: label })); }
  function tri(id, label, v) {
    var s = h("select", { class: "input", id: id }, h("option", { value: "", text: "모르겠어요" }), h("option", { value: "y", text: "예" }), h("option", { value: "n", text: "아니요" }));
    s.value = v === true ? "y" : v === false ? "n" : ""; return field(id, label, s);
  }
  function openForm() {
    var p = S.profile, a = p.apply;
    var deps = h("select", { class: "input", id: "g-deps" }); for (var i = 0; i <= 6; i++) deps.appendChild(h("option", { value: String(i), text: i === 6 ? "6명 이상" : i + "명" }));
    deps.value = String(Math.min(6, +a.dependents || 0));
    var married = h("select", { class: "input", id: "g-married" }, h("option", { value: "n", text: "미혼" }), h("option", { value: "y", text: "기혼" })); married.value = a.married ? "y" : "n";
    var houses = h("select", { class: "input", id: "g-houses" }, h("option", { value: "", text: "모르겠어요" }), h("option", { value: "0", text: "없어요" }), h("option", { value: "1", text: "1채" }), h("option", { value: "2", text: "2채 이상" }));
    houses.value = a.housesOwned == null ? "" : String(Math.min(2, a.housesOwned));
    var err = h("p", { class: "err-msg", role: "alert" });
    var mBox = h("div", null, field("g-marriage", "혼인신고일", dateInput("g-marriage", a.marriage), "만 30세 전에 혼인했다면 혼인신고일부터 무주택기간을 세요."),
      checkRow("g-spouse", "배우자 청약통장 기간을 합산해요", !!a.spouseJoin));
    var spBox = field("g-spouseJoin", "배우자 최초 가입일", dateInput("g-spouseJoin", a.spouseJoin), "배우자 가입기간의 50%에 해당하는 점수를 최대 3점까지 더해요. 합계 17점이 상한이에요.");
    var dispBox = field("g-disp", "가장 최근 처분일", dateInput("g-disp", a.lastDisposal), "여러 번이면 가장 늦은 날짜예요.");
    var bankBox = field("g-join", "청약통장 최초 가입일", dateInput("g-join", a.bankJoin), "종류나 금액을 바꿨어도 최초 가입일이 기준이에요.");
    var body = h("form", { id: "g-form", novalidate: true, onsubmit: function (e) { e.preventDefault(); save(); } },
      field("g-notice", "입주자모집공고일", dateInput("g-notice", notice || S.today), "점수는 이 날짜 기준이에요. 청약할 단지의 공고일로 바꿔 보세요."),
      h("p", { class: "group-label", text: "무주택기간 (최대 32점)" }),
      field("g-birth", "내 생년월일", dateInput("g-birth", p.birth)),
      field("g-married", "혼인 여부", married), mBox,
      checkRow("g-owns", "지금 본인 또는 배우자가 주택을 가지고 있어요", a.ownsNow),
      checkRow("g-had", "예전에 주택을 가졌다가 판 적이 있어요", !!a.lastDisposal), dispBox,
      h("p", { class: "group-label", text: "부양가족 (최대 35점)" }),
      field("g-deps", "부양가족 수 (나 제외, 배우자 포함)", deps, "공고일 현재 같은 세대별 주민등록표에 있는 사람이 기준이에요. 직계존속은 3년 이상, 30세 이상 자녀는 1년 이상 같은 등본에 있어야 해요."),
      h("p", { class: "group-label", text: "청약통장 (최대 17점)" }),
      checkRow("g-has", "주택청약종합저축이 있어요", a.hasBank), bankBox, spBox,
      h("p", { class: "group-label", text: "1순위 점검용 (선택)" }),
      tri("g-hh", "세대주인가요?", a.householder), tri("g-won", "과거 5년 안에 당첨된 세대원이 있나요?", a.wonWithin5y),
      field("g-houses", "세대가 가진 주택 수", houses), err);
    function sync() {
      var m = married.value === "y", has = body.querySelector("#g-has").checked;
      mBox.hidden = !m; bankBox.hidden = !has; spBox.hidden = !(m && has && body.querySelector("#g-spouse").checked);
      dispBox.hidden = !body.querySelector("#g-had").checked;
    }
    body.addEventListener("change", sync); sync();
    function val(id) { var e = body.querySelector("#" + id); return e && e.value ? e.value : null; }
    function triVal(id) { var v = val(id); return v === "y" ? true : v === "n" ? false : null; }
    function fail(msg, id) { err.textContent = msg; var e = body.querySelector("#" + id); if (e) e.focus(); }
    function save() {
      err.textContent = "";
      var m = married.value === "y", has = body.querySelector("#g-has").checked, had = body.querySelector("#g-had").checked, sp = m && has && body.querySelector("#g-spouse").checked;
      if (!val("g-notice")) return fail("입주자모집공고일을 넣어 주세요.", "g-notice");
      if (!val("g-birth")) return fail("생년월일을 넣어 주세요.", "g-birth");
      if (had && !val("g-disp")) return fail("가장 최근 처분일을 넣어 주세요.", "g-disp");
      if (has && !val("g-join")) return fail("청약통장 최초 가입일을 넣어 주세요.", "g-join");
      if (sp && !val("g-spouseJoin")) return fail("배우자 최초 가입일을 넣어 주세요.", "g-spouseJoin");
      notice = val("g-notice");
      p.birth = val("g-birth");
      a.married = m; a.marriage = m ? val("g-marriage") : null; a.ownsNow = body.querySelector("#g-owns").checked; a.lastDisposal = had ? val("g-disp") : null;
      a.dependents = +deps.value; a.hasBank = has; a.bankJoin = has ? val("g-join") : null; a.spouseJoin = sp ? val("g-spouseJoin") : null;
      a.householder = triVal("g-hh"); a.wonWithin5y = triVal("g-won"); a.housesOwned = houses.value === "" ? null : +houses.value;
      S.saveProfile(); sh.close(true); HK.rerender(); u.toast("가점을 다시 계산했어요.");
      setTimeout(function () { var t = document.getElementById("view-title"); if (t) t.focus(); }, 50);
    }
    var sh = HK.sheet.open({ title: "가점 계산 정보", body: body,
      foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "취소"), h("button", { type: "submit", form: "g-form", class: "btn primary" }, "계산하기")] });
  }

  /* ---------- 간편 입력: 한 번에 하나씩(무주택 → 부양가족 → 통장) ---------- */
  function openEasy() {
    var p = S.profile, a = p.apply, P = HK.p, n = 1, sh;
    var tmp = { birth: p.birth, ownsNow: !!a.ownsNow, married: !!a.married, marriage: a.marriage, dependents: +a.dependents || 0, hasBank: !!a.hasBank, bankJoin: a.bankJoin };
    var err = h("p", { class: "err-msg", role: "alert" });
    function q(title, help, body) { return h("div", null, h("p", { class: "ob-step", style: "margin:0 0 6px", text: n + " / 3단계" }), h("h3", { style: "font-size:1.375rem;margin-bottom:6px", text: title }), h("p", { class: "ob-help", text: help }), body, err); }
    function step() {
      err.textContent = "";
      var body;
      if (n === 1) {
        var bi = h("input", { class: "input", type: "date", id: "ez-birth", value: tmp.birth || "", min: "1900-01-01", max: S.today, onchange: function () { tmp.birth = bi.value || null; } });
        var mi = h("input", { class: "input", type: "date", id: "ez-mar", value: tmp.marriage || "", min: "1900-01-01", max: S.today, onchange: function () { tmp.marriage = mi.value || null; } });
        var mbox = h("div", { class: "field", hidden: !tmp.married }, h("label", { for: "ez-mar", text: "혼인신고일" }), mi);
        body = q("지금 집이 있나요?", "본인과 배우자 기준이에요. 무주택기간 점수(최대 32점)를 계산해요.", h("div", null,
          h("div", { class: "field" }, h("span", { class: "lbl", text: "집이 있나요?" }), P.radioGroup("집이 있나요", [["n", "없어요"], ["y", "있어요"]], tmp.ownsNow ? "y" : "n", function (v) { tmp.ownsNow = v === "y"; }, "seg big")),
          h("div", { class: "field" }, h("label", { for: "ez-birth", text: "내 생년월일" }), bi),
          h("div", { class: "field" }, h("span", { class: "lbl", text: "결혼했나요?" }), P.radioGroup("혼인 여부", [["n", "미혼"], ["y", "기혼"]], tmp.married ? "y" : "n", function (v) { tmp.married = v === "y"; mbox.hidden = !tmp.married; }, "seg big")),
          mbox));
      } else if (n === 2) {
        var opts = []; for (var i = 0; i <= 6; i++) opts.push([String(i), i === 6 ? "6명 이상" : i + "명"]);
        body = q("함께 사는 부양가족은 몇 명인가요?", "나는 빼고, 배우자는 넣어요. 같은 주민등록등본에 있는 가족이 기준이에요.", P.radioGroup("부양가족 수", opts, String(Math.min(6, tmp.dependents)), function (v) { tmp.dependents = +v; }, "opts"));
      } else {
        var ji = h("input", { class: "input", type: "date", id: "ez-join", value: tmp.bankJoin || "", min: "1900-01-01", max: S.today, onchange: function () { tmp.bankJoin = ji.value || null; } });
        var jbox = h("div", { class: "field", hidden: !tmp.hasBank }, h("label", { for: "ez-join", text: "청약통장 처음 가입한 날" }), ji, h("p", { class: "hint", text: "종류나 금액을 바꿨어도 처음 가입한 날이 기준이에요." }));
        body = q("청약통장이 있나요?", "주택청약종합저축 가입기간으로 최대 17점을 계산해요.", h("div", null,
          P.radioGroup("청약통장", [["y", "있어요"], ["n", "없어요"]], tmp.hasBank ? "y" : "n", function (v) { tmp.hasBank = v === "y"; jbox.hidden = !tmp.hasBank; }, "seg big"), h("div", { style: "height:14px" }), jbox));
      }
      var foot = [n > 1 ? h("button", { type: "button", class: "btn ghost", onclick: function () { n--; step(); } }, "이전") : null,
        h("button", { type: "button", class: "btn primary", onclick: next }, n < 3 ? "다음" : "점수 보기")].filter(Boolean);
      if (!sh) sh = HK.sheet.open({ title: "간편 입력", body: body, foot: foot });
      else { sh.setBody(body, foot); var t = sh.el.querySelector("h3"); if (t) { t.tabIndex = -1; t.focus(); } }
    }
    function next() {
      if (n === 1 && !tmp.birth) { err.textContent = "생년월일을 넣어 주세요. 무주택기간을 세는 데 필요해요."; var b = document.getElementById("ez-birth"); if (b) b.focus(); return; }
      if (n === 1 && tmp.married && !tmp.marriage) { err.textContent = "혼인신고일을 넣어 주세요."; var m = document.getElementById("ez-mar"); if (m) m.focus(); return; }
      if (n === 3 && tmp.hasBank && !tmp.bankJoin) { err.textContent = "청약통장 가입일을 넣어 주세요."; var j = document.getElementById("ez-join"); if (j) j.focus(); return; }
      if (n < 3) { n++; step(); return; }
      p.birth = tmp.birth; a.ownsNow = tmp.ownsNow; a.married = tmp.married; a.marriage = tmp.married ? tmp.marriage : null;
      a.dependents = tmp.dependents; a.hasBank = tmp.hasBank; a.bankJoin = tmp.hasBank ? tmp.bankJoin : null; if (!tmp.hasBank || !tmp.married) a.spouseJoin = null;
      S.saveProfile(); sh.close(true); HK.rerender(); u.toast("가점을 계산했어요.");
      setTimeout(function () { var t = document.getElementById("view-title"); if (t) t.focus(); }, 50);
    }
    step();
  }

  /* ---------- 가점 결과 ---------- */
  function li(text, tag) {
    return h("li", null, tag ? h("span", { class: "stat-word " + (tag === "err" ? "no" : tag === "warn" ? "check" : "ok"), text: tag === "err" ? "확인" : tag === "warn" ? "주의" : "완료" }) : null,
      h("span", { class: "grow", style: tag ? "margin-left:8px" : null, text: text }));
  }
  function scoreBlock(view) {
    var inp = input(), g = G();
    if (!inp.ok) {
      view.appendChild(h("section", { class: "hero", "aria-labelledby": "view-title" },
        h("h2", { id: "view-title", tabindex: "-1", text: "내 청약 가점은 몇 점일까요?" }),
        h("p", { text: "무주택기간·부양가족·청약통장으로 84점 만점 가점을 계산해요. 계산은 이 기기 안에서만 해요." }),
        h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", "data-fk": "g-easy", onclick: openEasy }, u.icon("edit", "sm"), "간편 입력으로 계산하기"),
          h("button", { type: "button", class: "btn on-brand", "data-fk": "g-form", onclick: openForm }, "한 화면에서 모두 입력"))));
      return;
    }
    var o = inp.o, r = g.total(o);
    function part(n, max, label) { return h("div", null, h("b", null, String(n), h("small", { text: "/ " + max })), h("span", { text: label })); }
    view.appendChild(h("section", { class: "hero", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: (S.isFamily() ? S.whoLabel() + "의 " : "내 ") + "청약 가점은 몇 점일까요?" }),
      h("div", { class: "score", "aria-label": "가점 " + r.total + "점, 84점 만점" }, h("b", { text: String(r.total) }), h("span", { text: "/ 84점" })),
      h("p", { text: u.fmtDate(iso(o.notice), true) + " 공고일 기준 · 민영주택 가점제" }),
      h("div", { class: "parts" }, part(r.h.score, 32, "무주택기간"), part(r.d, 35, "부양가족"), part(r.b.score, 17, "청약통장")),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand", "data-fk": "g-easy", onclick: openEasy }, u.icon("edit", "sm"), "간편 입력으로 고치기"),
        h("button", { type: "button", class: "btn on-brand", "data-fk": "g-form", onclick: openForm }, "모두 보며 고치기"))));
    var tc = HK.p.termChips("무주택 부양가족 청약통장 가점제 입주자모집공고");
    if (tc) view.appendChild(h("div", { style: "margin:-4px 0 12px" }, tc));

    var why = h("ul", { class: "rows" });
    if (r.h.why === "owns") why.appendChild(li("무주택기간: 주택을 가진 상태라 0점이에요.", "err"));
    else if (r.h.why === "under30") why.appendChild(li("무주택기간: 만 30세(30세 전 혼인이면 혼인신고일)가 아직 안 돼 0점이에요. 계산 시작일은 " + iso(r.h.start) + "이에요.", "warn"));
    else why.appendChild(li("무주택기간: " + iso(r.h.start) + "부터 " + r.h.years + "년" + (r.h.years < 1 ? " 미만이라 2점" : "이라 " + r.h.score + "점") + "이에요. 1년마다 2점씩 늘어 15년 이상 32점이에요."));
    why.appendChild(li("부양가족: " + (o.dependents >= 6 ? "6명 이상" : o.dependents + "명") + "이면 " + r.d + "점이에요. 0명 5점에서 1명마다 5점씩 늘어요."));
    if (!o.has) why.appendChild(li("청약통장: 통장이 없어 0점이에요.", "err"));
    else why.appendChild(li("청약통장: 가입 " + Math.floor(r.b.months / 12) + "년 " + (r.b.months % 12) + "개월이라 " + r.b.own + "점이에요." + (r.b.add ? " 배우자 합산 +" + r.b.add + "점이 더해졌어요." : "")));
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "어떻게 계산했나요?" }), why));

    // 점수가 오르는 날
    var pts = g.timeline(o, 3660), tl = h("ul", { class: "tl" });
    if (!pts.length) tl.appendChild(h("li", null, h("div", { class: "t", text: "앞으로 10년 안에 오르는 날이 없어요." }), h("div", { class: "d", text: "이미 상한이거나 통장이 없어요." })));
    pts.slice(0, 5).forEach(function (pt, i) {
      var parts = []; if (pt.h) parts.push("무주택 +" + pt.h); if (pt.b) parts.push("통장 +" + pt.b);
      var dd = u.diffDays(S.today, iso(pt.date));
      tl.appendChild(h("li", { class: i === 0 ? "soon" : "" }, h("div", { class: "date" }, u.fmtDate(iso(pt.date), true), h("span", { class: "dd", text: u.ddayText(dd) })),
        h("div", { class: "t", text: pt.total + "점으로 올라요" }), h("div", { class: "d", text: parts.join(", ") })));
    });
    var se = g.spouseEffect(o);
    var icsMsg = h("p", { class: "hint", role: "status" });
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "점수는 언제 오를까요?" }),
      h("p", { class: "sub", text: "부양가족 수와 주택 상태가 지금과 같다고 보고 10년 안에 합계가 오르는 날을 찾았어요." }), tl,
      pts.length > 5 ? h("p", { class: "hint", text: "이후 " + (pts.length - 5) + "번 더 올라 10년 뒤 " + pts[pts.length - 1].total + "점이에요." }) : null,
      h("div", { class: "notice info", style: "margin:14px 0 0" }, u.icon("info"), h("span", { class: "grow", text: o.spouseJoin ? "배우자 통장 합산이 지금 점수에 " + se + "점을 더하고 있어요. 합산을 빼면 " + (r.total - se) + "점이에요." : "배우자 통장 합산을 켜면 최대 3점이 더해질 수 있어요(배우자가 청약통장 가입자일 때, 합계 17점 상한)." })),
      pts.length ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn ghost", onclick: function () {
        u.download("청약가점_오르는날.ics", g.icsBuild(pts.slice(0, 8), { notice: iso(o.notice) }), "text/calendar;charset=utf-8");
        icsMsg.textContent = Math.min(8, pts.length) + "개 날짜를 담은 파일을 받았어요. 열면 캘린더에 추가돼요.";
      } }, u.icon("calendar", "sm"), "오르는 날 캘린더에 넣기")) : null, icsMsg));

    // 부적격 사전 점검
    var items = ["부양가족 수에 나 자신을 넣지 않았어요", "같은 세대 모든 사람에게 주택·분양권·입주권이 없고, 과거 보유·처분 날짜도 확인했어요",
      "직계존속을 넣었다면 내가 세대주이고 3년 이상 같은 등본에 있어요", "30세 이상 자녀를 넣었다면 공고일 기준 1년 이상 같은 등본에 있어요", "거주지역 요건과 필요한 서류를 이번 공고문에서 확인했어요"];
    var cnt = h("p", { class: "hint", role: "status", style: "font-weight:700" });
    function vc() { var n = 0; items.forEach(function (_, i) { if (vet[i]) n++; }); cnt.textContent = n + " / " + items.length + " 확인" + (n === items.length ? " · 모두 확인했어요" : ""); }
    var derived = h("ul", { class: "rows", style: "margin-bottom:8px" });
    if (r.h.start) derived.appendChild(li("무주택기간을 " + iso(r.h.start) + "부터로 계산했어요. 만 30세 생일(30세 전 혼인이면 혼인신고일), 집을 팔았다면 처분일이 기준이에요.", "warn"));
    if (o.spouseJoin) derived.appendChild(li("배우자 통장 합산은 배우자가 청약통장 가입자일 때만 돼요. 특별공급 일부에는 적용되지 않아요.", "warn"));
    if (o.ownsNow) derived.appendChild(li("주택을 가진 세대는 가점제 대상에서 빠질 수 있어요(추첨제는 별도).", "err"));
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "부적격이 될 만한 건 없을까요?" }),
      h("p", { class: "sub", text: "부적격 사유로 자주 꼽히는 유형이에요. 신청 전에 하나씩 확인해 보세요." }), derived,
      items.map(function (t, i) { return h("label", { class: "checkrow" }, h("input", { type: "checkbox", checked: !!vet[i], onchange: function (e) { vet[i] = e.target.checked; vc(); } }), h("span", { text: t })); }), cnt,
      h("p", { class: "hint", text: "가점을 실제보다 높게 입력해 당첨되면 부적격으로 취소되고 일정 기간 청약이 제한될 수 있어요." })));
    vc();
  }

  /* ---------- 공고 ---------- */
  var TYPE = { remainder: "무순위·잔여세대", optional: "임의공급" };
  function isRest(a) { return a.type === "remainder" || a.type === "optional"; }
  function nf(n) { return n.toLocaleString("ko-KR"); }
  /* 붙어 온 전화번호에 줄표: 15995350 → 1599-5350, 0212345678 → 02-1234-5678. 이미 줄표가 있거나 모양이 다르면 그대로. */
  function telLabel(p) {
    var s = String(p || "").trim(), d = s.replace(/[^0-9]/g, "");
    if (/[-\s]/.test(s) || d !== s) return s;
    if (/^1[5-9]\d{6}$/.test(d)) return d.slice(0, 4) + "-" + d.slice(4);
    if (/^02\d{7,8}$/.test(d)) return "02-" + d.slice(2, d.length - 4) + "-" + d.slice(-4);
    if (/^0\d{9,10}$/.test(d)) return d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4);
    return s;
  }
  /* 청약홈 주택형 "084.6824A" → 짧게 "84A", 길게 "84A · 전용 84.68㎡". 모양이 다르면 받은 그대로. */
  function tyLabel(s, long) {
    var m = /^0*(\d+)(?:\.(\d+))?\s*([A-Za-z가-힣]*)$/.exec(String(s || "").trim());
    if (!m) return s || "-";
    var area = parseFloat(m[1] + "." + (m[2] || "0")), short = Math.floor(area) + m[3];
    return long ? short + " · 전용 " + (Math.round(area * 100) / 100) + "㎡" : short;
  }
  /* 만원 → '9억 8,000만원' */
  function money(m) { var e = Math.floor(m / 10000), r = m % 10000; return (e ? e + "억" + (r ? " " : "") : "") + (r || !e ? nf(r) + "만" : "") + "원"; }
  function ym(s) { return +s.slice(0, 4) + "년 " + +s.slice(5, 7) + "월"; }
  function priceRange(a) {
    var v = (a.types || []).map(function (t) { return t.price; }).filter(function (x) { return x != null; }); if (!v.length) return null;
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v); return lo === hi ? money(lo) : money(lo) + " ~ " + money(hi);
  }
  function facts(a) {
    var pr = priceRange(a), l = [pr ? ["분양가(최고가 기준)", pr] : null, a.moveIn ? ["입주 예정", ym(a.moveIn)] : null].filter(Boolean);
    return l.length ? h("dl", { class: "facts" }, l.map(function (x) { return h("div", null, h("dt", { text: x[0] }), h("dd", { text: x[1] })); })) : null;
  }
  /* 공고 시트: 주택형별 세대수·분양가, 계약일, 시행·시공, 문의 */
  function typesBlock(a) {
    var t = a.types || []; if (!t.length) return null;
    return h("div", null, h("h3", { style: "margin:20px 0 4px", text: "얼마이고 몇 세대인가요?" }),
      h("p", { class: "small muted", text: "주택형별 최고 분양가예요. 층과 선택 품목에 따라 달라져요." }),
      h("ul", { class: "rows types" }, t.map(function (x) {
        var n = [x.general != null ? "일반 " + nf(x.general) + "세대" : null, x.special ? "특별 " + nf(x.special) + "세대" : null].filter(Boolean).join(" · ");
        return h("li", null, h("div", { class: "grow" }, h("div", { class: "t", text: tyLabel(x.ty, true) }), n ? h("div", { class: "d", text: n }) : null), h("b", { class: "end", text: x.price != null ? money(x.price) : "공고문 확인" }));
      })));
  }
  function extraBlock(a) {
    var l = [a.moveIn ? ["입주 예정", ym(a.moveIn)] : null, a.contract && a.contract.start ? ["계약", u.fmtDate(a.contract.start, true) + (a.contract.end && a.contract.end !== a.contract.start ? " ~ " + u.fmtDate(a.contract.end) : "")] : null,
      a.developer ? ["시행사", a.developer] : null, a.builder ? ["시공사", a.builder] : null].filter(Boolean);
    if (!l.length && !a.phone) return null;
    var d = h("dl", { class: "kv" }); l.forEach(function (x) { d.appendChild(h("dt", { text: x[0] })); d.appendChild(h("dd", { text: x[1] })); });
    return h("div", null, h("h3", { style: "margin:20px 0 8px", text: "더 알아 둘 것" }), l.length ? d : null,
      a.phone ? h("div", { class: "actions" }, h("a", { class: "btn ghost", href: "tel:" + a.phone.replace(/[^0-9]/g, "") }, u.icon("phone", "sm"), "분양 문의 " + telLabel(a.phone))) : null);
  }
  function depositBlock(sido) {
    var A = root.Core.apply, dep = A.depositFor(sido); if (!dep) return null;
    return h("div", null, h("ul", { class: "rows types" }, dep.rows.map(function (r) { return h("li", null, h("div", { class: "grow t", text: r.area }), h("b", { class: "end", text: nf(r.amount) + "만원" })); })),
      h("p", { class: "hint", text: dep.sido + "에 사는 사람 기준이에요. 청약할 집이 아니라 내가 사는 곳으로 정해요. 민영주택에만 쓰는 기준이고, 공공분양은 달마다 넣은 횟수와 금액을 봐요." }));
  }
  function annFlags(a) {
    var f = a.flags || {}, out = [];
    if (isRest(a)) out.push(h("span", { class: "flag rest", text: TYPE[a.type] }));
    if (f.speculative === true) out.push(h("span", { class: "flag hot", text: "투기과열지구" }));
    if (f.adjust === true) out.push(h("span", { class: "flag hot", text: "조정대상지역" }));
    if (f.priceCap === true) out.push(h("span", { class: "flag", text: "분양가상한제" }));
    if (f.publicLand === true) out.push(h("span", { class: "flag", text: "공공택지" }));
    if (!isRest(a) && f.speculative == null && f.adjust == null) out.push(h("span", { class: "flag unk", text: "규제 여부 알 수 없음" }));
    if (!isRest(a) || a.kind !== "unknown") out.push(h("span", { class: "flag" + (a.kind === "unknown" ? " unk" : ""), text: a.kind === "public" ? "공공분양" : a.kind === "private" ? "민영" : "민영·공공 알 수 없음" }));
    return h("div", { class: "flags" }, out);
  }
  /* 접수·발표일까지 남은 날. 기간 중이면 '접수 중' */
  function whenState(e) {
    var end = e.end || e.date, dd = u.diffDays(S.today, e.date);
    if (end < S.today) return "끝남";
    if (dd <= 0) { if (end === e.date) return "오늘"; var left = u.diffDays(S.today, end); return "접수 중 · " + (left === 0 ? "오늘 마감" : "마감 D-" + left); }
    return "D-" + dd;
  }
  /* 여러 날 접수하면 끝나는 날까지 */
  function whenDate(e, withYear) {
    function d(s, y) { return u.fmtDate(s, y).replace(/ /g, "\u00a0"); }   // 날짜 중간에서 줄이 끊기지 않게
    return d(e.date, withYear) + (e.end && e.end > e.date ? "\u00a0~ " + d(e.end) : "");
  }
  /* 청약홈: 공고문 주소가 있으면 그 공고, 없으면 청약홈 첫 화면 */
  function applyLink(a, cls) {
    return u.extLink(a.noticeUrl || "https://www.applyhome.co.kr/", a.noticeUrl ? "청약홈에서 공고 보고 신청" : "청약홈에서 신청하기", cls);
  }
  function sched(a) {
    var ev = S.annDates(a), nextDone = false;
    if (!ev.length) return h("p", { class: "small muted", style: "margin-top:10px", text: "접수 일정 정보가 없어요. 공고문에서 확인하세요." });
    return h("ul", { class: "sched", "aria-label": "접수 일정" }, ev.map(function (e) {
      var next = !nextDone && (e.end || e.date) >= S.today; if (next) nextDone = true;   // 접수 중인 줄도 강조
      var st = whenState(e);
      return h("li", { class: (next ? "next" : "") + (st === "끝남" ? " past" : "") }, h("span", { text: e.label }), h("b", { text: whenDate(e) }), h("em", { text: st }));
    }));
  }
  function annCard(a) {
    return h("article", { class: "acard" },
      annFlags(a),
      h("h3", { text: a.name }),
      h("p", { class: "small muted", text: a.address + (a.households ? " · " + a.households.toLocaleString("ko-KR") + "세대" : "") }),
      facts(a),
      sched(a),
      HK.p.tstate(a.id) ? h("div", { style: "margin-top:8px" }, HK.p.tstate(a.id)) : null,
      h("div", { class: "actions" }, applyLink(a, "btn primary block")),
      h("div", { class: "actions" },
        h("button", { type: "button", class: "btn soft", "data-fk": "ann-" + a.id, onclick: function () { openAnn(a); } }, isRest(a) ? "신청 전 확인할 것" : "1순위 요건 점검"),
        HK.saveBtn(a.id)),
      a.homepage ? h("p", { class: "small", style: "margin-top:10px" }, u.extLink(a.homepage, "분양 홈페이지")) : null);
  }
  var SICON = { ok: ["checkCircle", "충족"], no: ["xCircle", "맞지 않음"], check: ["help", "확인 필요"] };
  function winsBlock(a) {
    var w = S.winsFor(a); if (!w.length) return null;
    var box = h("div", null, h("h3", { style: "margin:20px 0 4px", text: "지난 공고 당첨 가점은?" }),
      h("p", { class: "small muted", text: "지난 공고에서 실제로 나온 최저·평균 가점이에요. 이번 공고의 당첨 가능성을 뜻하지 않아요." }));
    w.forEach(function (x) {
      var rows = (x.rows || []).filter(function (r) { return r.min != null || r.avg != null; });
      box.appendChild(h("p", { style: "margin-top:10px;font-weight:800", text: x.name + (x.sido ? " · " + x.sido : "") }));
      if (!rows.length) { box.appendChild(h("p", { class: "small muted", text: "가점 정보가 없어요." })); return; }
      box.appendChild(h("table", { class: "wins" },
        h("thead", null, h("tr", null, h("th", { scope: "col", text: "주택형" }), h("th", { scope: "col", text: "구분" }), h("th", { scope: "col", text: "최저" }), h("th", { scope: "col", text: "평균" }))),
        h("tbody", null, rows.map(function (r) { return h("tr", null, h("td", { text: tyLabel(r.type) }), h("td", { text: r.kind || "-" }), h("td", null, h("b", { text: r.min != null ? r.min + "점" : "-" })), h("td", { text: r.avg != null ? r.avg + "점" : "-" })); }))));
    });
    box.appendChild(h("p", { class: "hint", text: "출처: 청약홈 당첨 가점 공개 자료. 공고마다 경쟁이 달라 그대로 비교할 수 없어요." }));
    return box;
  }
  function openAnn(a) {
    var r = S.checklist(a), ev = S.annDates(a);
    var AREA = { regulated: "규제지역(투기과열·조정대상)", capital: "수도권", other: "그 외 지역", unknown: "지역 구분 알 수 없음" };
    var body = h("div");
    body.appendChild(h("div", { class: "notice warn" }, u.icon("alert"), h("span", { class: "grow", text: (r && r.note) || "단지마다 조건이 달라서 최종 기준은 공고문이에요." })));
    body.appendChild(h("p", { class: "small muted", text: a.address }));
    body.appendChild(h("div", { style: "margin:10px 0 4px" }, annFlags(a)));
    if (!r) body.appendChild(V().empty({ icon: "alert", tone: "err", title: "점검표를 만들지 못했어요", text: "이 공고의 정보가 부족해요. 공고문에서 직접 확인해 주세요." }));
    else {
      body.appendChild(h("h3", { style: "margin:18px 0 4px", text: isRest(a) ? "신청하기 전에 무엇을 확인할까요?" : "1순위 요건, 무엇을 확인할까요?" }));
      if (!isRest(a)) body.appendChild(h("p", { class: "small muted", style: "margin-bottom:8px", text: "구분: " + (AREA[r.areaType] || "알 수 없음") + ". 순위를 확정하지 않고, 확인된 것과 확인할 것만 나눠요." }));
      var ul = h("ul", { class: "rows" });
      (r.items || []).forEach(function (it) {
        var s = SICON[it.status] || SICON.check;
        ul.appendChild(h("li", null, h("span", { class: "stat-ic " + it.status, "aria-hidden": "true" }, u.icon(s[0])),
          h("div", { class: "grow" }, h("div", { class: "t" }, h("span", { class: "stat-word " + it.status, text: s[1] }), " ", it.label), it.note ? h("div", { class: "d", text: it.note }) : null)));
      });
      body.appendChild(ul);
      body.appendChild(h("div", { class: "notice info", style: "margin-top:12px" }, u.icon("info"), h("span", { class: "grow", text: r.summary })));
      var words = (r.items || []).map(function (it) { return it.label + " " + (it.note || ""); }).join(" ") + (isRest(a) ? " 입주자모집공고 " : " 1순위 입주자모집공고 ") + (a.flags && a.flags.speculative ? "투기과열지구 " : "") + (a.flags && a.flags.adjust ? "조정대상지역 " : "") + (a.flags && a.flags.priceCap ? "분양가상한제 " : "") + (a.kind === "public" || isRest(a) ? "" : "가점제");
      var tc = HK.p.termChips(words); if (tc) body.appendChild(tc);
      var a2 = S.profile.apply;
      if (!isRest(a) && (a2.householder == null || a2.wonWithin5y == null || a2.housesOwned == null || !a2.bankJoin))
        body.appendChild(h("button", { type: "button", class: "btn soft block", onclick: function () { openForm(); } }, u.icon("edit", "sm"), "모르는 항목 채우기"));
    }
    if (ev.length) {
      body.appendChild(h("h3", { style: "margin:20px 0 8px", text: "접수 일정" }));
      body.appendChild(h("ul", { class: "rows" }, ev.map(function (e) {
        return h("li", null, h("div", { class: "grow" }, h("div", { class: "t", text: e.label }), h("div", { class: "d", text: whenDate(e, true) })), h("span", { class: "end small muted", text: whenState(e) }));
      })));
      if (!isRest(a)) body.appendChild(h("p", { class: "hint", text: "1순위 날짜는 내 사는 곳 기준(해당지역·경기·기타지역)으로 골랐어요." }));
    }
    [typesBlock(a), extraBlock(a)].forEach(function (x) { if (x) body.appendChild(x); });
    if (!isRest(a) && a.kind !== "public" && S.profile.sido) body.appendChild(h("div", null, h("h3", { style: "margin:20px 0 4px", text: "통장에 얼마가 들어 있어야 하나요?" }), depositBlock(S.profile.sido)));
    var wb = isRest(a) ? null : winsBlock(a); if (wb) body.appendChild(wb);
    var sh;
    body.appendChild(h("h3", { style: "margin:20px 0 4px", text: "어디까지 했나요?" }));
    body.appendChild(h("div", { class: "actions", style: "margin-top:6px" }, HK.p.trackBtn(a.id, a.name, function () { sh.close(true); openAnn(a); })));
    body.appendChild(h("div", { class: "actions" }, applyLink(a, "btn primary block")));
    if (a.homepage) body.appendChild(h("p", { style: "margin-top:14px" }, u.extLink(a.homepage, "분양 홈페이지 열기")));
    body.appendChild(h("p", { class: "hint", style: "margin-top:10px", text: "여기 나온 금액과 날짜는 청약홈 공개 자료를 옮긴 것이에요. 신청 전에 입주자모집공고문에서 다시 확인하세요." }));
    var opener = document.activeElement, fk = opener && opener.getAttribute && opener.getAttribute("data-fk");
    sh = HK.sheet.open({ title: a.name, body: body, foot: [HK.saveBtn(a.id)], onClose: function () { HK.rerender(); HK.refocus(fk); } });
  }
  HK.openAnn = openAnn;
  function openRegions() {
    var want = S.profile.apply.wantSido.slice();
    var c = h("div", { class: "chips", role: "group", "aria-label": "희망 지역" });
    root.Core.region.SIDO.forEach(function (s) {
      c.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": want.indexOf(s) >= 0 ? "true" : "false", onclick: function (e) {
        var i = want.indexOf(s); if (i < 0) want.push(s); else want.splice(i, 1); e.currentTarget.setAttribute("aria-pressed", i < 0 ? "true" : "false");
      } }, s));
    });
    var sh = HK.sheet.open({ title: "어느 지역 공고를 볼까요?", body: h("div", null, h("p", { class: "sub muted", style: "margin-bottom:12px", text: "여러 곳을 고를 수 있어요." }), c),
      foot: [h("button", { type: "button", class: "btn primary", onclick: function () { S.profile.apply.wantSido = want; S.saveProfile(); sh.close(true); HK.rerender(); } }, "적용하기")] });
  }

  /* 2026-11-24 에 바뀐 부양가족 기준(주택공급에 관한 규칙) */
  function ruleCard() {
    return h("section", { class: "card", "aria-labelledby": "rl-h" }, h("h2", { id: "rl-h", text: "당첨되고 취소되지 않으려면?" }),
      h("p", { class: "sub", text: "부양가족 기준이 2026년 11월 24일에 엄격해졌어요. 점수표는 그대로예요." }),
      h("ul", { class: "plain" },
        h("li", { text: "부양가족은 주민등록만 같으면 안 되고, 실제로 함께 살아야 인정돼요." }),
        h("li", { text: "함께 사는지 보려고 건강보험 자격득실 확인서를 더 내야 해요." }),
        h("li", { text: "2027년 11월 24일부터는 30세 이상 자녀도 3년 이상 같은 등본에 있어야 하고, 최근 3년 안에 90일 넘게 해외에 머문 가족은 빠져요." }),
        h("li", { text: "점수를 잘못 넣어 당첨이 취소되면 수도권은 1년, 그 밖은 6개월(규제지역은 1년) 동안 다른 분양에 당첨될 수 없어요. 등본을 보면서 넣으세요." })),
      HK.p.lawNote({ name: "주택공급에 관한 규칙 제2조·제28조·제54조·제57조·제58조" }),
      h("p", { class: "src-line" }, "근거: ", u.extLink(root.Core.apply.RULE_URL, "주택공급에 관한 규칙")));
  }

  function setMode(m) {
    MODE = m; HK.rerender(); window.scrollTo(0, 0);
    var b = document.querySelector('[role=radiogroup][aria-label="청약 보기"] [aria-checked=true]'); if (b) b.focus();
  }
  /* 오늘 화면(웹판) 맨 위: 접수가 가까운 공고 3개 + 내 가점 */
  function short(s) { return ({ "충청북도": "충북", "충청남도": "충남", "전라북도": "전북", "전라남도": "전남", "경상북도": "경북", "경상남도": "경남", "전남광주통합특별시": "전남·광주" })[s] || String(s || "").replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, ""); }
  function wantText() { var w = S.profile.apply.wantSido || []; return w.length ? w.slice(0, 3).map(short).join("·") + (w.length > 3 ? " 외 " + (w.length - 3) + "곳" : "") : "전국"; }
  function scored() { var a = S.profile.apply || {}; return !!(a.hasBank || a.dependents || a.married || a.ownsNow || a.lastDisposal); }   // 가점 칸을 한 번이라도 채웠는지
  function near() {
    return S.annList().map(function (a) { var e = S.annUpcoming(a).filter(function (x) { return x.key !== "winner"; })[0]; return e ? { a: a, e: e, d: u.diffDays(S.today, e.date) } : null; })
      .filter(Boolean).sort(function (x, y) { return x.d - y.d; });
  }
  function hero(view) {
    var all = near(), wk = all.filter(function (x) { return x.d <= 7; }), list = (wk.length ? wk : all).slice(0, 3), P = HK.p;
    var box = h("section", { class: "hero apply-hero", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: wk.length ? "일주일 안에 접수하는 청약은?" : "다음 청약은 언제일까요?" }),
      h("p", { text: wantText() + " · " + (wk.length ? "7일 안에 접수 일정이 있는 공고 " + wk.length + "개" : all.length ? "7일 안에는 없고, 다음 접수는 이거예요." : "마감 전 공고가 아직 없어요. 지역을 넓혀 보세요.") }));
    if (list.length) box.appendChild(h("ul", { class: "week", "aria-label": "가까운 청약 일정" }, list.map(function (x, i) {
      var when = x.d === 0 ? "오늘" : x.d === 1 ? "내일" : "D-" + x.d, ps = (x.a.types || []).map(function (t) { return t.price || 0; }), hi = ps.length ? Math.max.apply(null, ps) : 0, pr = hi ? "분양가 최고 " + money(hi).replace(/ /g, "\u00a0") : "", sub = short(x.a.sido) + " · " + x.e.label + (pr ? ", " + pr : "");
      return h("li", null, h("button", { type: "button", class: "week-btn" + (i === 0 ? " first" : ""), "data-fk": "ah-" + x.a.id, "aria-label": when + " " + u.fmtDate(x.e.date) + ", " + x.a.name + ", " + sub + ". 열기", onclick: function () { openAnn(x.a); } },
        h("span", { class: "when" }, h("b", { text: when }), h("span", { text: u.fmtDate(x.e.date) })),
        h("span", { class: "what" }, h("b", { text: x.a.name }), h("span", { text: short(x.a.sido) + " · " + x.e.label }), pr ? h("span", { text: pr }) : null),
        h("span", { class: "go", "aria-hidden": "true" }, h("span", { class: "go-t", text: "열기" }), u.icon("right", "sm"))));
    })));
    box.appendChild(h("div", { class: "actions" },
      all.length > list.length ? h("button", { type: "button", class: "btn on-brand", "data-fk": "ah-all", onclick: function () { MODE = "ann"; location.hash = "#/apply"; } }, "공고 " + all.length + "개 모두 보기") : null,
      h("button", { type: "button", class: "btn on-brand", "data-fk": "ah-reg", onclick: openRegions }, u.icon("pin", "sm"), (S.profile.apply.wantSido || []).length ? "지역 바꾸기" : "지역 고르기")));
    view.appendChild(box);
    var inp = input(), r = inp.ok && scored() ? G().total(inp.o) : null;
    view.appendChild(h("section", { class: "card score-card", "aria-labelledby": "sc-h" }, h("div", { class: "row" },
      h("div", { class: "grow" }, h("h2", { id: "sc-h", text: r ? "내 청약 가점" : "내 청약 가점은 몇 점일까요?" }),
        r ? h("p", { class: "big" }, h("b", { text: String(r.total) }), " / 84점") : h("p", { class: "sub", text: "집·가족·통장 세 가지만 답하면 바로 나와요." })),
      h("button", { type: "button", class: "btn soft", "data-fk": "ah-score", onclick: r ? function () { MODE = "score"; location.hash = "#/apply"; } : openEasy }, r ? "풀이 보기" : "계산하기"))));
  }
  if (!S.toss) HK.applyHero = hero;
  /* 공고 화면 맨 위의 작은 가점 블록 */
  function scoreMini(view) {
    var inp = input(), g = G();
    var box = h("section", { class: "hero mini", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: (S.isFamily() ? S.whoLabel() + "의 " : "내 ") + "청약 가점은 몇 점일까요?" }));
    if (inp.ok && scored()) {
      var r = g.total(inp.o);
      box.appendChild(h("div", { class: "row" },
        h("div", { class: "score", "aria-label": "가점 " + r.total + "점, 84점 만점" }, h("b", { text: String(r.total) }), h("span", { text: "/ 84점" })),
        h("button", { type: "button", class: "btn on-brand", onclick: function () { setMode("score"); } }, "풀이 보기", u.icon("right", "sm"))));
    } else {
      box.appendChild(h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", "data-fk": "g-easy", onclick: openEasy }, u.icon("edit", "sm"), "간편 입력으로 계산하기")));
    }
    view.appendChild(box);
  }
  function render(view) {
    notice = notice || S.today;
    view.appendChild(h("div", { style: "margin:6px 0 4px" }, HK.p.radioGroup("청약 보기", [["ann", "공고"], ["score", "내 가점"]], MODE, setMode, "seg big")));
    if (MODE === "score") {
      scoreBlock(view);
      view.appendChild(ruleCard());
      view.appendChild(h("section", { class: "card", "aria-labelledby": "dep-h" }, h("h2", { id: "dep-h", text: "통장에 얼마가 들어 있어야 하나요?" }),
        S.profile.sido ? h("div", null, h("p", { class: "sub", text: "민영주택 1순위가 되려면 공고일까지 이만큼 들어 있어야 해요." }), depositBlock(S.profile.sido))
          : h("div", null, h("p", { class: "sub", text: "사는 곳을 넣으면 필요한 금액을 보여 드려요." }), h("div", { class: "actions" }, h("button", { type: "button", class: "btn soft", onclick: function () { S.editFrom = "apply"; location.hash = "#/edit/2"; } }, u.icon("pin", "sm"), "사는 곳 넣기")))));
      view.appendChild(h("p", { class: "foot-note" }, "참고용 계산이에요. 점수표는 주택공급에 관한 규칙 별표 1 기준이고, 2026-11-24에 시행된 규칙까지 확인했어요. 과거 당첨 가점과 비교하지 않아요. 공식 계산은 ",
        u.extLink("https://www.applyhome.co.kr/ap/apg/selectAddpntCalculatorView.do", "청약홈 청약가점 계산하기"), "에서 해 볼 수 있어요."));
      return;
    }
    scoreMini(view);
    var want = S.profile.apply.wantSido || [];
    view.appendChild(h("div", { class: "section-h" }, h("h2", { text: want.length ? "희망 지역에 어떤 공고가 있을까요?" : "전국에 어떤 공고가 있을까요?" })));
    view.appendChild(h("div", { class: "chips" }, want.map(function (s) { return h("span", { class: "chip", "aria-pressed": "true", style: "cursor:default", text: s }); }),
      h("button", { type: "button", class: "chip", onclick: openRegions }, u.icon("pin"), want.length ? "지역 바꾸기" : "지역 고르기")));
    var box = h("div"); view.appendChild(box); annSection(box);
    view.appendChild(HK.p.sites("청약은 어디에서 신청하나요?", "apply"));
    view.appendChild(h("p", { class: "foot-note", text: "접수 일정과 자격은 입주자모집공고문이 기준이에요." }));
  }
  function annSection(view) {
    if (V().dataGate(view)) return;
    var st = V().staleNotice(); if (st) view.appendChild(st);
    var list = S.annList();
    if (!list.length) { view.appendChild(V().empty({ icon: "calendar", title: "지금 접수 중이거나 예정인 공고가 없어요", text: "고른 지역에 마감 전 공고가 없어요. 다른 지역도 함께 보거나 자료가 새로 들어오면 다시 확인해 보세요.", actions: [V().btn("다른 지역 보기", openRegions, "ghost", "pin")] })); return; }
    var nr = list.filter(isRest).length;
    if (nr && nr < list.length) {
      view.appendChild(h("div", { style: "margin:12px 0 4px" }, HK.p.radioGroup("공고 종류", [["all", "전체"], ["apt", "일반 분양"], ["rest", "무순위"]], KIND, function (v) { KIND = v; HK.rerender(); var b = document.querySelector('[role=radiogroup][aria-label="공고 종류"] [aria-checked=true]'); if (b) b.focus(); }, "seg")));
      list = list.filter(function (a) { return KIND === "all" || (KIND === "rest") === isRest(a); });
    }
    view.appendChild(h("p", { class: "resultbar", role: "status" }, h("span", null, "마감 전 공고 ", h("b", { text: list.length + "개" }), " · 접수 시작이 빠른 순")));
    list.forEach(function (a) { view.appendChild(annCard(a)); });
  }
  HK.screens.apply = { title: "청약", tab: "apply", render: render };
})(window);
