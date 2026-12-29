/* 여러 화면이 같이 쓰는 부품: 상태 라벨·D-day, 저장 버튼, 용어 풀이(글로서리) 시트, 혜택 자세히(원문 하이라이트·서류·진행 상태),
   진행 상태 시트, 공유, 글자 크기 고르기, 스위치, 라디오 묶음, 가족 프로필 전환. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, Core = root.Core;
  var P = HK.p = {};

  /* ---------- 작은 표시 ---------- */
  P.level = function (m) {
    return m.level === "maybe" ? h("span", { class: "level maybe" }, u.icon("checkCircle"), "해당될 수 있어요")
      : h("span", { class: "level check" }, u.icon("help"), "확인이 필요해요");
  };
  /* 날짜로 셀 수 없는 신청 기간(원문에 적힌 말). 셀 수 있으면 null */
  P.period = function (b) { return S.safe(function () { return Core.worth.period(b, S.today); }); };
  /* 지원내용 원문에 적힌 금액 */
  P.amount = function (b) {
    var a = S.safe(function () { return Core.worth.amount(b); }); if (!a) return null;
    return h("p", { class: "amount" }, h("span", { text: "지원내용에 적힌 금액" }), h("b", { text: a.text + (a.more ? " 등" : "") }));
  };
  P.dday = function (m) {
    var d = m.benefit.deadline || {}, pe = P.period(m.benefit);
    if (pe) return h("span", { class: "dday none", text: pe.text });
    if (d.type === "date" && d.start && d.start > S.today) {
      var s = u.diffDays(S.today, d.start);
      return h("span", { class: "dday" + (s <= 7 ? " soon" : ""), text: "신청 시작 D-" + s, title: "시작 " + u.fmtDate(d.start, true) });
    }
    if (d.type === "always") return h("span", { class: "dday none", text: "상시 신청" });
    if (d.type === "unknown") return h("span", { class: "dday none", text: "마감 알 수 없음" });
    if (d.type === "date" && !d.end) return h("span", { class: "dday none", text: "마감 없음" });
    var n = m.dday != null ? m.dday : u.diffDays(S.today, d.end);
    if (n == null) return h("span", { class: "dday none", text: "마감 알 수 없음" });
    if (n < 0) return h("span", { class: "dday none", text: "마감 지남" });
    return h("span", { class: "dday" + (n <= 7 ? " soon" : ""), text: n === 0 ? "오늘 마감" : n === 1 ? "내일 마감 D-1" : "마감 D-" + n, title: "마감 " + u.fmtDate(d.end, true) });
  };
  P.tstate = function (id) {
    var t = S.trackGet(id); if (!t || !t.s) return null;
    return h("span", { class: "tstate" }, u.icon(t.s === "done" ? "checkCircle" : "flag"), S.TRACK_LABEL(t.s));
  };
  P.saveBtn = function (id, onchange) {
    var b = h("button", { type: "button", class: "btn ghost", "data-save": id, onclick: function () {
      var now = S.toggleSave(id); paint(now);
      u.toast(now ? "알림 저장했어요. 내 목록에서 날짜를 챙겨 드려요." : "알림 저장을 풀었어요.");
      if (onchange) onchange(now);
    } });
    function paint(on) { b.setAttribute("aria-pressed", on ? "true" : "false"); b.innerHTML = ""; b.appendChild(u.icon(on ? "bookmarkOn" : "bookmark", "sm")); b.appendChild(document.createTextNode(on ? "알림 저장됨" : "알림 저장")); }
    paint(S.isSaved(id)); return b;
  };
  HK.saveBtn = P.saveBtn;
  P.linkBtn = function (b, cls) {
    var link = b.applyUrl || b.detailUrl;
    return link ? u.extLink(link, b.applyUrl ? "신청하기" : "공식 안내", "btn " + (cls || "ghost")) : null;
  };

  /* ---------- 공식 신청 사이트(주소는 2026-12-10에 접속 확인) ---------- */
  var SITES = {
    apply: [["청약홈", "https://www.applyhome.co.kr/", "아파트 청약 신청"], ["LH청약플러스", "https://apply.lh.or.kr/", "LH 분양·임대"],
      ["SH공사", "https://www.i-sh.co.kr/", "서울 분양·임대"], ["마이홈", "https://www.myhome.go.kr/", "공공주택 안내"]],
    benefit: [["정부24", "https://www.gov.kr/", "정부 서비스 신청"], ["복지로", "https://www.bokjiro.go.kr/", "복지 급여 신청"],
      ["한국장학재단", "https://www.kosaf.go.kr/", "장학금·학자금"], ["온통청년", "https://www.youthcenter.go.kr/", "청년 정책"]]
  };
  P.sites = function (title, kind) {
    return h("section", { class: "card no-print" }, h("h2", { text: title }),
      h("div", { class: "sites" }, SITES[kind].map(function (s) {
        return u.extLink(s[1], h("span", { class: "grow" }, h("b", { text: s[0] }), h("small", { text: s[2] })), "site");
      })));
  };

  /* ---------- 라디오 묶음(화살표 키 이동) ---------- */
  P.radioGroup = function (label, opts, value, onpick, cls) {
    var g = h("div", { class: cls || "seg", role: "radiogroup", "aria-label": label });
    opts.forEach(function (o) {
      var b = h("button", { type: "button", role: "radio", "aria-checked": o[0] === value ? "true" : "false", tabindex: o[0] === value || (value == null && o === opts[0]) ? "0" : "-1",
        onclick: function () { Array.prototype.forEach.call(g.children, function (c) { c.setAttribute("aria-checked", "false"); c.tabIndex = -1; }); b.setAttribute("aria-checked", "true"); b.tabIndex = 0; onpick(o[0]); } },
        cls === "opts" ? [h("span", { class: "radio", "aria-hidden": "true" }), h("span", { class: "grow" }, h("b", { text: o[1] }), o[2] ? h("small", { text: o[2] }) : null)] : o[1]);
      if (cls === "opts") b.className = "opt";
      g.appendChild(b);
    });
    if (!opts.some(function (o) { return o[0] === value; }) && g.firstChild) g.firstChild.tabIndex = 0;
    g.addEventListener("keydown", function (e) {
      var k = e.key, list = Array.prototype.slice.call(g.children), i = list.indexOf(document.activeElement); if (i < 0) return;
      var n = k === "ArrowRight" || k === "ArrowDown" ? i + 1 : k === "ArrowLeft" || k === "ArrowUp" ? i - 1 : null; if (n == null) return;
      e.preventDefault(); n = (n + list.length) % list.length; list[n].focus(); list[n].click();
    });
    return g;
  };
  P.switchRow = function (label, sub, on, fn) {
    var b = h("button", { type: "button", role: "switch", class: "switch", "aria-checked": on ? "true" : "false", onclick: function () {
      var v = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", v ? "true" : "false"); st.textContent = v ? "켬" : "끔"; fn(v);
    } }, h("span", { class: "grow" }, label, sub ? h("small", { text: sub }) : null));
    var st = h("span", { class: "state", "aria-hidden": "true", text: on ? "켬" : "끔" });
    b.appendChild(st); b.appendChild(h("span", { class: "track", "aria-hidden": "true" }));
    return b;
  };
  /* 글자 크기 "가 가 가" — 누르는 즉시 앱 전체에 적용 */
  P.textSize = function (onpick) {
    var names = ["보통", "크게", "아주 크게"];
    var g = P.radioGroup("글자 크기", [[1, ""], [2, ""], [3, ""]], S.ui.textScale, function (v) { S.setUi({ textScale: v }); u.toast("글자 크기를 '" + names[v - 1] + "'로 바꿨어요."); if (onpick) onpick(v); }, "tsize");
    Array.prototype.forEach.call(g.children, function (b, i) {
      b.className = "s" + (i + 1); b.setAttribute("aria-label", "글자 크기 " + names[i]);
      b.appendChild(h("b", { "aria-hidden": "true", text: "가" })); b.appendChild(h("span", { "aria-hidden": "true", text: names[i] }));
    });
    return g;
  };

  /* ---------- 용어 풀이 ---------- */
  function terms() { return S.safe(function () { return Core.glossary.TERMS; }) || []; }
  P.term = function (key) { var t = terms(); for (var i = 0; i < t.length; i++) if (t[i].key === key) return t[i]; return null; };
  P.findTerms = function (text) { return (S.safe(function () { return Core.glossary.find(text || ""); }) || []).map(P.term).filter(Boolean); };
  P.openTerm = function (key) {
    var t = typeof key === "string" ? P.term(key) : key; if (!t) return;
    var where = /청약|순위|공급|통장|예치|투기|조정|분양|공고|당첨|가점|추첨|부양|무주택기간/.test(t.term + t.plain) ? "입주자모집공고문" : "소관 기관 안내";
    var check = t.check || ("정확한 기준은 " + where + "에서 확인하세요.");
    HK.sheet.open({ title: t.term + ", 무슨 뜻인가요?", stack: true, cls: "gloss",
      body: h("div", { class: "gloss" },
        h("h3", { class: "sr-only", text: "쉬운 설명" }),
        h("p", { class: "plain", text: t.plain }),
        t.example ? h("div", { class: "ex" }, h("b", { text: "예를 들면" }), h("p", { text: t.example })) : null,
        h("div", { class: "notice info src" }, u.icon("info"), h("span", { class: "grow", text: "쉽게 풀어 쓴 설명이라 법적 정의와 다를 수 있어요. " + check }))),
      foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { HK.sheet.closeTop(); } }, "알겠어요")] });
  };
  /* 글 안에 나온 어려운 말을 '풀이' 버튼 줄로 */
  P.termChips = function (text, label) {
    var list = P.findTerms(text); if (!list.length) return null;
    return h("div", { class: "terms" }, h("span", { class: "lbl2", text: label || "어려운 말 풀이" }),
      list.map(function (t) { return h("button", { type: "button", class: "term-chip", "aria-label": t.term + " 뜻 보기", onclick: function () { P.openTerm(t); } }, u.icon("book"), t.term); }));
  };
  /* 짧은 문장 안의 용어를 점선 밑줄 버튼으로(문장 속 버튼) */
  P.inlineTerms = function (text) {
    var list = P.findTerms(text), frag = document.createDocumentFragment(), rest = String(text || "");
    var marks = [];
    list.forEach(function (t) { var i = rest.indexOf(t.term); if (i >= 0) marks.push({ i: i, t: t }); });
    marks.sort(function (a, b) { return a.i - b.i; });
    var pos = 0;
    marks.forEach(function (m) {
      if (m.i < pos) return;
      if (m.i > pos) frag.appendChild(document.createTextNode(rest.slice(pos, m.i)));
      frag.appendChild(h("button", { type: "button", class: "term", "aria-label": m.t.term + " (뜻 보기)", onclick: function () { P.openTerm(m.t); } }, m.t.term));
      pos = m.i + m.t.term.length;
    });
    if (pos < rest.length) frag.appendChild(document.createTextNode(rest.slice(pos)));
    return frag;
  };

  /* ---------- 원문 하이라이트 ---------- */
  var HL_NAME = { income: "소득", asset: "재산", age: "나이", region: "지역", period: "기간", must: "꼭 지킬 조건" };
  P.highlighted = function (text) {
    var p = h("p", { class: "orig-t" });
    S.highlight(text).forEach(function (x) {
      if (!x.mark) p.appendChild(document.createTextNode(x.t));
      else p.appendChild(h("strong", { class: "hl hl-" + x.mark }, x.t));
    });
    return p;
  };
  P.legend = function () {
    var L = S.safe(function () { return Core.text.LEGEND; }) || HL_NAME, names = ["income", "asset", "age", "region", "period", "must"].map(function (k) { return L[k] || HL_NAME[k]; });
    return h("p", { class: "legend" }, h("span", null, "굵은 밑줄 = 중요한 조건"), h("span", { class: "muted", text: "(" + names.join("·") + ")" }));
  };

  /* ---------- 진행 상태 시트 ---------- */
  P.openTrack = function (id, name, done) {
    var cur = S.trackGet(id), pick = cur ? cur.s : "";
    var opts = S.TRACK_ORDER.map(function (s) { return [s, S.TRACK_LABEL(s), s === "skip" ? "오늘·혜택 목록에서 숨겨요" : null]; });
    opts.push(["", "표시 안 함", "진행 상태를 지워요"]);
    var memo = h("textarea", { class: "input", id: "tr-memo", maxlength: "200", rows: "3" }); memo.value = cur && cur.n || "";
    var cnt = h("p", { class: "hint", "aria-live": "polite", text: memo.value.length + " / 200자" });
    memo.addEventListener("input", function () { cnt.textContent = memo.value.length + " / 200자"; });
    var body = h("div", null,
      h("p", { class: "sub muted", style: "margin-bottom:12px", text: name }),
      P.radioGroup("진행 상태", opts, pick, function (v) { pick = v; }, "opts"),
      h("div", { class: "field", style: "margin-top:16px" }, h("label", { for: "tr-memo", text: "메모 (선택)" }), memo, cnt),
      h("p", { class: "hint", text: "진행 상태와 메모는 이 기기에만 저장돼요." }));
    var sh = HK.sheet.open({ title: "어디까지 했나요?", body: body, stack: true,
      foot: [h("button", { type: "button", class: "btn primary", onclick: function () {
        if (pick) S.trackSet(id, pick, memo.value.trim()); else S.trackClear(id);
        sh.close(true); u.toast(pick ? "'" + S.TRACK_LABEL(pick) + "'로 표시했어요." : "진행 상태를 지웠어요.");
        if (done) done();
      } }, "저장하기")] });
  };
  P.trackBtn = function (id, name, done) {
    var t = S.trackGet(id);
    return h("button", { type: "button", class: "btn ghost", onclick: function () { P.openTrack(id, name, done); } }, u.icon("flag", "sm"),
      t && t.s ? "진행: " + S.TRACK_LABEL(t.s) : "진행 상태 표시");
  };

  /* ---------- 구비서류 체크 ---------- */
  P.docs = function (b, onchange) {
    var list = S.docs(b); if (!list.length) return null;
    var on = S.checks(b.id);
    var prog = h("p", { class: "docs-prog", "aria-live": "polite" }), bar = h("i");
    function paint() { var n = S.checks(b.id).filter(function (i) { return i < list.length; }).length; prog.textContent = "서류 " + n + " / " + list.length + " 챙겼어요"; bar.style.width = Math.round(n / list.length * 100) + "%"; }
    var ul = h("ul", { class: "docs" }, list.map(function (d, i) {
      var cb = h("input", { type: "checkbox", id: "dc-" + b.id.replace(/[^A-Za-z0-9]/g, "-") + "-" + i, checked: on.indexOf(i) >= 0 });
      var row = h("label", { class: "checkrow" + (on.indexOf(i) >= 0 ? " done" : ""), for: cb.id }, cb, h("span", { text: d }));
      cb.addEventListener("change", function () { S.setCheck(b.id, i, cb.checked); row.classList.toggle("done", cb.checked); paint(); if (onchange) onchange(); });
      return h("li", null, row);
    }));
    paint();
    return h("div", null, prog, h("div", { class: "meter", "aria-hidden": "true" }, bar), ul,
      h("p", { class: "hint", text: "서류 이름은 원문에서 나눠 적었어요. 최신 서류는 소관 기관 안내를 따르세요." }));
  };
  P.docsCount = function (b) { var list = S.docs(b); if (!list.length) return null; var n = S.checks(b.id).filter(function (i) { return i < list.length; }).length; return { n: n, total: list.length }; };

  /* ---------- 공유 ---------- */
  P.share = function (title, text) {
    if (navigator.share) { navigator.share({ title: title, text: text }).catch(function () { /* 사용자가 닫음 */ }); return; }
    u.copyText(text).then(function (ok) {
      if (ok) { u.toast("복사했어요. 카톡이나 문자에 붙여 넣으세요."); return; }
      var ta = h("textarea", { class: "input", rows: "10", readonly: true, "aria-label": "공유할 글" }); ta.value = text;
      HK.sheet.open({ title: "이 글을 복사해 보내세요", stack: true, body: h("div", null, h("p", { class: "hint", style: "margin:0 0 8px", text: "자동 복사가 막혀 있어요. 글을 길게 눌러 복사하세요." }), ta) });
    });
  };
  P.shareNote = function () { return h("p", { class: "hint", text: "공유하는 글에는 나이·소득·사는 곳 같은 내 조건이 들어가지 않아요." }); };

  /* ---------- 신청 방법: 앱 안에서 바로 신청으로 이어지게 맨 앞에 둔다 ---------- */
  P.howTo = function (b) {
    var how = (b.howText || "").trim(), num = /(?:0\d{1,2}[-)]\s?)?\d{3,4}-\d{4}/.exec(b.phone || "");
    var box = h("section", { class: "howto", "aria-label": "신청 방법" }, h("h4", { text: "신청 방법" }),
      h("p", { class: "small", style: "font-weight:700", text: b.applyUrl ? "온라인으로 신청할 수 있어요. 아래 '신청하기'를 누르세요." : "온라인 신청 주소가 없어요. 아래 방법으로 신청하세요." }),
      how ? h("p", { class: "orig-t", text: how }) : h("p", { class: "small muted", text: "신청 방법이 자료에 없어요. 소관 기관에 문의하세요." }));
    var acts = [num && !S.toss ? h("a", { class: "btn ghost", href: "tel:" + num[0].replace(/[^0-9]/g, "") }, "전화로 문의 " + num[0]) : null].filter(Boolean);
    if (acts.length) box.appendChild(h("div", { class: "actions", style: "margin-top:8px" }, acts));
    return box;
  };

  /* ---------- 혜택 자세히 ---------- */
  function sec(title, text, hl) { if (!text) return null; return [h("h4", { text: title }), hl ? P.highlighted(text) : h("p", { class: "orig-t", text: text })]; }
  P.detail = function (m, o) {
    o = o || {}; var b = m.benefit, d = b.deadline || {};
    var refresh = o.refresh || function () {};
    var box = h("div", { class: "detail" });
    if (!o.inline) {
      box.appendChild(h("div", { class: "top", style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px" }, P.level(m), P.dday(m), P.tstate(b.id)));
      var where = b.region && b.region.sido ? b.region.sido + (b.region.sigungu ? " " + b.region.sigungu : "") : "전국";
      var meta = [b.agency || "소관기관 정보 없음"];
      if ((b.agency || "").replace(/\s/g, "").indexOf(where.replace(/\s/g, "")) < 0) meta.push(where);   // 기관명에 지역이 이미 있으면 한 번만
      meta.push(b.online ? "온라인 신청" : "방문·기타 신청");
      box.appendChild(h("p", { class: "small muted", text: meta.join(" · ") }));
      if (d.type === "date" && (d.start || d.end)) box.appendChild(h("p", { class: "small", style: "margin-top:4px;font-weight:700", text: "신청 기간 " + (d.start ? u.fmtDate(d.start, true) : "") + " ~ " + (d.end ? u.fmtDate(d.end, true) : "") }));
      var am = P.amount(b); if (am) box.appendChild(am);
      if (b.summary) box.appendChild(h("p", { style: "margin-top:10px", text: b.summary }));
      if (m.reasons && m.reasons.length) box.appendChild(h("ul", { class: "reasons", "aria-label": "맞는 조건" }, m.reasons.map(function (r) { return h("li", null, u.icon("check"), r.label); })));
      if (m.needs && m.needs.length) box.appendChild(h("div", { class: "needs" }, h("b", { text: "확인할 것" }), h("ul", null, m.needs.map(function (n) { return h("li", { text: n }); }))));
    }
    box.appendChild(P.howTo(b));
    // 진행 상태
    var t = S.trackGet(b.id);
    box.appendChild(h("h4", { text: "어디까지 했나요?" }));
    box.appendChild(h("p", { class: "small", text: t && t.s ? "지금: " + S.TRACK_LABEL(t.s) + (t.at ? " (" + u.fmtDate(t.at) + " 표시)" : "") + (S.trackNext(t.s) ? " · 다음: " + S.trackNext(t.s) : "") : "아직 표시하지 않았어요. 관심 있으면 '관심 있어요'로 표시해 두세요." }));
    if (t && t.n) box.appendChild(h("p", { class: "small muted", text: "메모: " + t.n }));
    box.appendChild(h("div", { class: "actions", style: "margin-top:8px" }, P.trackBtn(b.id, b.name, refresh)));
    // 원문
    box.appendChild(h("h4", { text: "선정기준 원문" }));
    if (b.criteriaText || b.targetText) box.appendChild(P.legend());
    var c1 = sec("선정기준", b.criteriaText, true); if (c1) box.appendChild(c1[1]); else box.appendChild(h("p", { class: "small muted", text: "선정기준 원문이 없어요. 소관 기관에 확인하세요." }));
    var c2 = sec("지원대상 원문", b.targetText, true); if (c2) c2.forEach(function (x) { box.appendChild(x); });
    var tc = P.termChips((b.criteriaText || "") + " " + (b.targetText || "") + " " + (b.howText || "")); if (tc) box.appendChild(tc);
    [sec("지원내용 원문", b.contentText), d.raw ? sec("신청기간 원문", d.raw) : null].forEach(function (s) { if (s) s.forEach(function (x) { box.appendChild(x); }); });
    // 구비서류
    var dc = P.docs(b, o.onDocs);
    if (dc) { box.appendChild(h("h4", { text: "챙길 서류" })); box.appendChild(dc); }
    // 공유·문의
    box.appendChild(h("div", { class: "actions" },
      h("button", { type: "button", class: "btn ghost", onclick: function () {
        var txt = S.safe(function () { return Core.share.summaryText(S.profile, [m], S.today, { limit: 1, includeLabel: false }); }) || (b.name + "\n" + (b.applyUrl || b.detailUrl || ""));
        P.share(b.name, txt);
      } }, u.icon("share", "sm"), "이 혜택 공유")));
    box.appendChild(P.shareNote());
    box.appendChild(h("p", { class: "meta2", text: "자료 수정일 " + (b.modified || "알 수 없음") + " · 출처 " + (S.LABEL.source[b.source] || b.source) + (b.phone ? " · 문의 " + b.phone : "") }));
    return box;
  };
  P.openBenefit = function (idOrM) {
    var m = typeof idOrM === "string" ? S.matchOf(idOrM) : idOrM; if (!m) { u.toast("자료에서 찾을 수 없어요. 마감됐거나 빠졌을 수 있어요."); return; }
    var sh;
    function body() { return P.detail(m, { refresh: function () { sh.setBody(body(), foot()); }, onDocs: null }); }
    function foot() { return [P.linkBtn(m.benefit, "primary") || h("span", { class: "small muted", text: "온라인 신청 주소가 없어요. 위의 신청 방법을 보세요." }), P.saveBtn(m.benefit.id)]; }
    var opener = document.activeElement, fk = opener && opener.getAttribute && opener.getAttribute("data-fk");
    sh = HK.sheet.open({ title: m.benefit.name, body: body(), foot: foot(), onClose: function () { HK.rerender(); HK.refocus(fk); } });
  };
  /* 오늘·내 목록에서 항목 열기: 혜택이면 자세히 시트, 공고면 공고 시트 */
  P.openItem = function (id) {
    var f = S.find(id); if (!f) { u.toast("자료에서 찾을 수 없어요. 마감됐거나 빠졌을 수 있어요."); return; }
    if (f.kind === "guide") { P.openGuideItem(id); return; }
    if (f.kind === "benefit") P.openBenefit(id); else if (HK.openAnn) HK.openAnn(f.item);
  };

  /* ---------- 가족 프로필 ---------- */
  P.whoChips = function () {
    var list = S.profiles(); if (list.length < 2) return null;
    return h("div", { class: "who-chips", role: "group", "aria-label": "누구 정보로 볼까요" },
      list.map(function (x) { return h("button", { type: "button", class: "chip", "aria-pressed": x.id === S.pid ? "true" : "false", onclick: function () { S.switchProfile(x.id); } }, u.icon("user"), x.label); }),
      list.length < 5 ? h("button", { type: "button", class: "chip", onclick: P.addFamily }, u.icon("plus"), "가족 추가") : null);
  };
  P.openWho = function () {
    var list = S.profiles();
    var body = h("div", null,
      h("p", { class: "sub muted", style: "margin-bottom:12px", text: "가족 정보를 따로 저장해 대신 찾아볼 수 있어요. 모두 이 기기에만 있어요." }),
      P.radioGroup("누구 정보로 볼까요", list.map(function (x) { return [x.id, x.label, [x.age != null ? "만 " + x.age + "세" : null, x.sido].filter(Boolean).join(" · ") || "정보 없음"]; }), S.pid, function (id) { HK.sheet.close(true); S.switchProfile(id); }, "opts"));
    HK.sheet.open({ title: "누구 정보로 볼까요?", body: body,
      foot: [list.length < 5 ? h("button", { type: "button", class: "btn ghost", onclick: function () { P.addFamily(); } }, u.icon("plus", "sm"), "가족 추가") : null,
        h("button", { type: "button", class: "btn ghost", onclick: function () { HK.sheet.close(true); location.hash = "#/me"; } }, "관리하기")].filter(Boolean) });
  };
  P.addFamily = function () {
    if (S.profiles().length >= 5) { u.toast("가족 프로필은 5명까지 만들 수 있어요."); return; }
    var inp = h("input", { class: "input", id: "fam-label", maxlength: "10", placeholder: "예: 어머니", autocomplete: "off" });
    var err = h("p", { class: "err-msg", role: "alert" });
    var quick = h("div", { class: "chips", style: "margin-top:10px" }, ["어머니", "아버지", "배우자", "자녀"].map(function (n) { return h("button", { type: "button", class: "chip", onclick: function () { inp.value = n; inp.focus(); } }, n); }));
    var sh = HK.sheet.open({ title: "누구 정보를 넣을까요?", stack: true,
      body: h("form", { id: "fam-form", onsubmit: function (e) { e.preventDefault(); go(); } },
        h("div", { class: "field" }, h("label", { for: "fam-label", text: "부를 이름 (10자까지)" }), inp, quick, err),
        h("p", { class: "hint", text: "다음 화면에서 그분의 나이·사는 곳 등을 넣어요. 이 기기에만 저장돼요." })),
      foot: [h("button", { type: "submit", form: "fam-form", class: "btn primary" }, "추가하고 정보 넣기")] });
    function go() {
      var v = inp.value.trim(); if (!v) { err.textContent = "부를 이름을 넣어 주세요."; inp.focus(); return; }
      try { S.addProfile(v.slice(0, 10)); } catch (e) { err.textContent = (e && e.message) || "추가하지 못했어요."; return; }
      HK.sheet.close(true); HK.resetDraft && HK.resetDraft(); location.hash = "#/step/1";
    }
  };
})(window);
