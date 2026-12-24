/* Core.apply — 청약 공고 거르기, 1순위 요건 체크리스트, 알림용 날짜.
   순위를 확정하지 않는다. 1순위(28조)·재당첨 제한(54조)·예치기준금액(별표 2)은 2026-11-24 시행 규칙(국토교통부령 제1635호) 원문으로
   2026-12-17에 확인했다. 시·도지사가 가입기간을 더 길게 정할 수 있고 단지마다 조건이 달라 최종 기준은 공고문이다.
   통장 가입 개월 수는 기존 청약가점 계산기(window.Gajum, ../../청약가점/logic.js)의 wholeMonths 를 그대로 쓴다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./date.js"), require("./region.js"), require("../../청약가점/logic.js"));
  } else {
    if (!root.Gajum) throw new Error("청약가점/logic.js(window.Gajum)를 core/apply.js 보다 먼저 불러와야 해요.");
    root.HkCore = root.HkCore || {}; root.HkCore.apply = factory(root.HkCore.date, root.HkCore.region, root.Gajum);
  }
})(typeof self !== "undefined" ? self : this, function (D, R, G) {
  "use strict";
  var NOTE = "2026-11-24 시행 규칙까지 확인했어요. 단지마다 조건이 달라서 최종 기준은 공고문이에요.";
  var RULE_URL = "https://www.law.go.kr/법령/주택공급에관한규칙";
  /* 민영주택 청약 예치기준금액(만원, 별표 2). 공고 지역이 아니라 '내 주민등록 주소'가 기준 */
  var DEPOSIT = {
    sb: { label: "서울·부산", rows: [["전용 85㎡ 이하", 300], ["102㎡ 이하", 600], ["135㎡ 이하", 1000], ["모든 면적", 1500]] },
    metro: { label: "그 밖의 광역시", rows: [["전용 85㎡ 이하", 250], ["102㎡ 이하", 400], ["135㎡ 이하", 700], ["모든 면적", 1000]] },
    other: { label: "특별시·광역시 밖의 시·군", rows: [["전용 85㎡ 이하", 200], ["102㎡ 이하", 300], ["135㎡ 이하", 400], ["모든 면적", 500]] }
  };
  function depositFor(sido) {
    var s = R.normalizeSido(sido); if (!s) return null;
    var k = s === "서울특별시" || s === "부산광역시" ? "sb" : /광역시$/.test(s) ? "metro" : "other";
    return { key: k, sido: s, label: DEPOSIT[k].label, rows: DEPOSIT[k].rows.map(function (r) { return { area: r[0], amount: r[1] }; }) };
  }
  /* 이 단지에 당첨됐을 때의 재당첨 제한(54조 2항 1·2호만 공고 표시로 알 수 있음). 모르면 null */
  function rewinLimit(a) {
    var f = (a && a.flags) || {};
    if (a && a.type && a.type !== "apt") return null;
    if (f.priceCap === true || f.speculative === true) return { years: 10, why: f.priceCap === true ? "분양가상한제 적용 주택" : "투기과열지구 주택" };
    if (f.adjust === true) return { years: 7, why: "청약과열지역(조정대상지역) 주택" };
    return null;
  }
  var PUBLIC_SUMMARY = "이 앱은 민영주택 기준이에요";
  var PERIODS = ["general", "special", "rank1Area", "rank1Gg", "rank1Etc", "rank2Area", "rank2Gg", "rank2Etc"];

  function per(a, k) { var x = a && a[k]; return x && typeof x === "object" ? x : { start: null, end: null }; }
  function pStart(x) { return D.isISO(x.start) ? x.start : (D.isISO(x.end) ? x.end : null); }
  function pEnd(x) { return D.isISO(x.end) ? x.end : (D.isISO(x.start) ? x.start : null); }   // 종료가 없으면 시작일 하루로 본다

  /* 접수 마감(가장 늦은 접수 종료일, 없으면 당첨자 발표일). 모르면 null */
  function lastDay(a) {
    var best = null;
    PERIODS.forEach(function (k) { var e = pEnd(per(a, k)); if (e && (!best || e > best)) best = e; });
    if (!best && D.isISO(a.winnerDate)) best = a.winnerDate;
    return best;
  }
  /* 정렬용: 아직 안 끝난 접수 중 가장 이른 시작일(이미 진행 중이면 오늘) */
  function nextStart(a, todayISO) {
    var best = null;
    PERIODS.forEach(function (k) {
      var x = per(a, k), s = pStart(x), e = pEnd(x);
      if (!s || e < todayISO) return;
      var key = s < todayISO ? todayISO : s;
      if (!best || key < best) best = key;
    });
    return best;
  }

  function residenceOf(p) {   // 전체 프로필(p.sido) 또는 applyProfile 에 sido 를 붙여 넘긴 경우 모두 받는다
    if (!p) return null;
    return R.normalizeSido(p.sido || p.homeSido || null);
  }
  function applyPart(p) { return p && p.apply && typeof p.apply === "object" ? p.apply : (p || {}); }

  /* 희망 시도에 맞고 접수 마감이 오늘 이후(오늘 포함)인 공고. 희망 지역을 안 골랐으면 지역으로 거르지 않는다.
     마감을 전혀 알 수 없는 공고는 뺀다(오늘 이후인지 확인 못 함). */
  function filter(announcements, applyProfile, todayISO) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var ap = applyPart(applyProfile);
    var want = (Array.isArray(ap.wantSido) ? ap.wantSido : []).map(R.normalizeSido).filter(Boolean);
    var rows = [];
    (Array.isArray(announcements) ? announcements : []).forEach(function (a) {
      if (!a || typeof a !== "object") return;
      if (want.length && !want.some(function (w) { return R.sameSido(w, a.sido); })) return;
      var last = lastDay(a);
      if (!last || last < todayISO) return;
      rows.push({ a: a, s: nextStart(a, todayISO) || last, last: last });
    });
    rows.sort(function (x, y) {
      if (x.s !== y.s) return x.s < y.s ? -1 : 1;
      if (x.last !== y.last) return x.last < y.last ? -1 : 1;
      return String(x.a.id) < String(y.a.id) ? -1 : String(x.a.id) > String(y.a.id) ? 1 : 0;
    });
    return rows.map(function (r) { return r.a; });
  }

  /* 공고 지역 구분. 투기과열·조정대상 중 하나라도 true → regulated, 하나라도 모름(null) → unknown,
     둘 다 false 이면 수도권(서울·인천·경기) → capital, 그 밖 → other. 시도를 모르면 unknown. */
  function areaTypeOf(a) {
    var f = (a && a.flags) || {};
    if (f.speculative === true || f.adjust === true) return "regulated";
    if (f.speculative !== false || f.adjust !== false) return "unknown";
    var sido = R.normalizeSido(a.sido);
    if (!sido) return "unknown";
    return R.isCapital(sido) ? "capital" : "other";
  }

  function bankItem(ap, area, refISO) {
    var need = { regulated: 24, capital: 12, other: 6 }[area];
    var label = "청약통장 가입기간";
    var noteAll = "규제지역 2년, 수도권 1년, 그 밖의 지역 6개월(위축지역이면 1개월)이에요.";
    if (ap.hasBank === false && !ap.bankJoin) return { label: label, status: "no", note: "청약통장이 없다고 입력했어요." };
    var join = G.parseDate(ap.bankJoin), ref = G.parseDate(refISO);
    if (!join) return { label: label, status: "check", note: "가입일을 입력하면 확인할 수 있어요. " + noteAll };
    var months = G.wholeMonths(join, ref);
    var have = "가입 " + months + "개월(" + refISO + " 기준)";
    if (!need) return { label: label, status: "check", note: have + ". 공고 지역 구분을 몰라요. " + noteAll };
    var needText = need >= 12 ? (need / 12) + "년" : need + "개월";
    if (months >= need) return { label: label, status: "ok", note: have + " · 필요 " + needText + (area === "other" ? " (위축지역이면 1개월)" : "") };
    if (area === "other" && months >= 1) return { label: label, status: "check", note: have + " · 필요 " + needText + ". 위축지역이면 1개월이면 돼요. 공고문에서 확인하세요." };
    return { label: label, status: "no", note: have + " · 필요 " + needText + (area === "other" ? " (위축지역이면 1개월)" : "") };
  }

  function regulatedItems(ap, area) {
    var tail = area === "unknown" ? " 규제지역 공고일 때만 필요한 요건이에요." : "";
    var items = [];
    var h = ap.householder;
    items.push({ label: "세대주예요", status: h === true ? "ok" : h === false ? "no" : "check",
      note: (h === null || h === undefined ? "세대주인지 입력하면 확인할 수 있어요." : h ? "세대주라고 입력했어요." : "세대주가 아니라고 입력했어요.") + tail });
    var w = ap.wonWithin5y;
    items.push({ label: "최근 5년 안에 당첨된 적 없음", status: w === false ? "ok" : w === true ? "no" : "check",
      note: "세대원 모두 기준이에요." + (w === null || w === undefined ? " 당첨 이력을 입력하면 확인할 수 있어요." : "") + tail });
    var n = ap.housesOwned;
    var known = typeof n === "number" && n >= 0;
    items.push({ label: "2주택 이상 가진 세대가 아님", status: !known ? "check" : n >= 2 ? "no" : "ok",
      note: (known ? "세대 보유 주택 " + n + "채로 입력했어요." : "세대가 가진 주택 수를 입력하면 확인할 수 있어요.") + tail });
    return items;
  }

  /* 무순위·임의공급: 순위·가점으로 뽑지 않으므로 1순위 요건을 보여 주지 않는다. 자격은 공고마다 달라 모두 '확인' */
  function remainderChecklist(ap, a) {
    var n = ap.housesOwned, opt = a.type === "optional";
    var items = [
      { label: "신청할 수 있는 지역", status: "check", note: "해당 지역 주민만 받는 공고가 있어요. 공고문의 신청 자격을 확인하세요." },
      { label: "무주택 조건", status: "check", note: (typeof n === "number" ? "세대 보유 주택 " + n + "채로 입력했어요. " : "") + "무주택자만 받는지는 공고문에서 확인하세요." },
      { label: "계약금을 낼 준비", status: "check", note: "당첨 발표 뒤 계약일까지 짧은 편이에요. 계약금과 납부 일정을 먼저 확인하세요." }
    ];
    return { areaType: areaTypeOf(a), items: items, summary: opt ? "임의공급은 사업자가 정한 방식으로 뽑아요. 순위·가점을 쓰지 않아요." : "무순위·잔여세대는 순위·가점 없이 추첨으로 뽑아요.",
      note: "신청 자격과 제한은 공고마다 달라요. 공고문이 기준이에요.", counts: { ok: 0, check: items.length, no: 0 } };
  }

  function rankChecklist(applyProfile, announcement, todayISO) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var ap = applyPart(applyProfile), a = announcement || {};
    var area = areaTypeOf(a);
    var ref = D.isISO(a.noticeDate) ? a.noticeDate : todayISO;   // 가입기간은 입주자모집공고일 기준, 모르면 오늘
    if (a.type === "remainder" || a.type === "optional") return remainderChecklist(ap, a);
    var items = [bankItem(ap, area, ref)];
    if (area === "regulated" || area === "unknown") items = items.concat(regulatedItems(ap, area));
    var dep = depositFor(residenceOf(applyProfile)), limit = rewinLimit(a);
    items.push({ label: "예치기준금액 충족", status: "check", note: dep ? "사는 곳(" + dep.sido + ") 기준 전용 85㎡ 이하 " + dep.rows[0].amount + "만원, 모든 면적 " + dep.rows[3].amount.toLocaleString("ko-KR") + "만원이에요. 공고일까지 통장에 들어 있어야 해요." : "사는 곳을 넣으면 필요한 금액을 보여 드려요. 공고일까지 통장에 들어 있어야 해요." });
    items.push({ label: "재당첨 제한", status: "check", note: "예전에 당첨된 세대원이 있으면 제한 기간이 남았는지 청약홈에서 확인하세요." + (limit ? " 이 단지에 당첨되면 " + limit.years + "년 동안 제한을 받아요(" + limit.why + ")." : "") });
    var isPublic = a.kind === "public";
    if (isPublic) {   // 공공분양은 1순위 요건(납입 횟수 등)이 달라 민영 기준 '충족'을 보여 주지 않는다
      items = items.map(function (it) { return it.status === "ok" ? { label: it.label, status: "check", note: it.note + " 공공분양 기준은 공고문에서 확인하세요." } : it; });
    }
    var c = { ok: 0, check: 0, no: 0 };
    items.forEach(function (it) { c[it.status]++; });
    var summary = isPublic ? PUBLIC_SUMMARY : "1순위 요건 중 확인된 항목 " + c.ok + "개 충족 · 확인 필요 " + c.check + "개 · 맞지 않는 항목 " + c.no + "개";
    return { areaType: area, items: items, summary: summary, note: NOTE, counts: c };
  }

  /* 알림용 날짜. 1순위·2순위는 사는 곳에 맞는 접수일을 고른다:
     공고 시도와 같으면 해당지역, 경기도에 살고 경기 접수가 있으면 경기, 그 밖은 기타지역(없으면 해당지역). 사는 곳을 모르면 해당지역. */
  var RANK_LABEL = { Area: "해당지역", Gg: "경기", Etc: "기타지역" };
  function pickRank(a, n, home) {
    var annSido = R.normalizeSido(a.sido), order;
    if (!home || !annSido || R.sameSido(home, annSido)) order = ["Area"];
    else if (home === "경기도") order = ["Gg", "Etc", "Area"];
    else order = ["Etc", "Area"];
    for (var i = 0; i < order.length; i++) {
      var x = per(a, "rank" + n + order[i]);
      if (pStart(x)) return { which: order[i], start: pStart(x), end: pEnd(x) };
    }
    return null;
  }
  function dates(announcement, applyProfile) {
    var a = announcement || {}, home = residenceOf(applyProfile), out = [];
    var gen = per(a, "general");
    if (pStart(gen)) out.push({ key: "general", label: a.type === "optional" ? "임의공급 접수" : "무순위 접수", date: pStart(gen), end: pEnd(gen) });
    var sp = per(a, "special");
    if (pStart(sp)) out.push({ key: "special", label: "특별공급 접수", date: pStart(sp), end: pEnd(sp) });
    [1, 2].forEach(function (n) {
      var r = pickRank(a, n, home);
      if (r) out.push({ key: "rank" + n, label: n + "순위 접수(" + RANK_LABEL[r.which] + ")", date: r.start, end: r.end });
    });
    if (D.isISO(a.winnerDate)) out.push({ key: "winner", label: "당첨자 발표", date: a.winnerDate, end: a.winnerDate });
    return out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  }

  return { depositFor: depositFor, DEPOSIT: DEPOSIT, rewinLimit: rewinLimit, RULE_URL: RULE_URL, filter: filter, rankChecklist: rankChecklist, dates: dates, areaTypeOf: areaTypeOf, lastDay: lastDay, NOTE: NOTE, PUBLIC_SUMMARY: PUBLIC_SUMMARY };
});
