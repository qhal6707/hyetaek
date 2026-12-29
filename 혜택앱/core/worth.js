/* Core.worth — 카드에 바로 보일 '얼마'와 '언제', 그리고 먼저 볼 순서.
   amount: 지원내용 원문에 적힌 금액을 글자 그대로 꺼낸다(계산·합계 없음). 헷갈리는 줄(소득·재산·예산·본인부담 등)은 건너뛰고, 못 찾으면 null.
   period: 마감 날짜를 모를 때 원문에 적힌 신청 기간을 짧게. 지난 접수면 closed.
   priority: 돈으로 받는 것(cash)이 먼저, 그 안에서 많이 찾고 큰 것(big)·30일 안에 끝나는 것 먼저. 받을 수 있는지의 판정과는 상관없다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.worth = factory(root.HkCore.date); }
})(typeof self !== "undefined" ? self : this, function (D) {
  "use strict";
  var NUM = "\\d[\\d,]*(?:\\.\\d+)?", UNIT = "(?:억\\s*(?:" + NUM + "\\s*(?:천\\s*)?만\\s*)?|천\\s*만|백\\s*만|십\\s*만|만\\s*" + NUM + "\\s*천|만|천)?";
  var MONEY = new RegExp("((?:(?:매월|매달|매년|월|연간|연|1인당|1인|가구당|회당|1회|1일|최대|최고|총)\\s*)*)(" + NUM + "\\s*" + UNIT + "(?:\\s*원)?\\s*[~∼～]\\s*)?(" + NUM + "\\s*" + UNIT + "\\s*원)", "g");
  var SKIP = /소득|재산|보증금|매출|총급여|본인\s?부담|자부담|예산|사업비|재원|과태료|벌금|지원\s?대상|대상\s?자?\s?[:：)-]|요건|조건|대출|융자|이용료|수수료|초과|자산|한부모|장애|수급|차상위|예시|예\)|시가|주택가격|분양가|전세금|매매가|납입|적립식/;
  function amount(b) {
    var lines = String(b && b.contentText || "").split(/\r?\n|(?=[○●▪■□◦ㅇ※])|(?:다\.\s)/), hits = [];
    if (/보험/.test(String(b && b.name || ""))) return null;                                   // 사고별 보험금 표라 한 금액으로 말할 수 없다
    lines.forEach(function (ln) {
      if (SKIP.test(ln) && !/지원\s?내용|지급액|지원\s?금액/.test(ln)) return;
      MONEY.lastIndex = 0; var m;
      while ((m = MONEY.exec(ln)) !== null) {
        var after = ln.slice(m.index + m[0].length), before = ln.slice(Math.max(0, m.index - 1), m.index);
        if (/^\s*(이하|미만|이상|초과|의\s?\d|짜리|인\s?경우|으로\s?(관람|이용|구매))/.test(after) || /[\d.,억만천]/.test(before) || /\d{3}\s*천\s*원/.test(m[3])) continue;
        if (!/[억만천]/.test(m[3]) && +m[3].replace(/[^\d.]/g, "") < 1000) continue;
        if (/^0/.test(m[3])) continue;
        hits.push(m[0].replace(/\s+/g, " ").replace(/(\d) (?=[억만천원])/g, "$1").replace(/([억만천]) (?=[만원])/g, "$1").trim());
      }
    });
    if (!hits.length) return null;
    var uniq = hits.filter(function (x, i) { return hits.indexOf(x) === i; });
    return { text: uniq[0], more: uniq.length > 1 };
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  /* "2025.6.11.(수) 10:00 ~ 6. 24.(화)" 의 끝 날짜. 모양이 다르면 null */
  function rawEnd(raw, start) {
    var m = /[~∼～]\s*\.?\s*(?:(\d{4}|['’‘]?\d{2})\s*[.\-년]\s*)?(\d{1,2})\s*[.\-월]\s*(\d{1,2})(?!\d)/.exec(String(raw || ""));
    if (!m) return null;
    var y = m[1] ? +m[1].replace(/\D/g, "") : +start.slice(0, 4); if (y < 100) y += 2000;
    var iso = y + "-" + pad(+m[2]) + "-" + pad(+m[3]);
    if (!D.isISO(iso)) return null;
    if (!m[1] && iso < start) iso = (y + 1) + iso.slice(4);
    return D.isISO(iso) && iso >= start ? iso : null;
  }
  var NO_APPLY = /신청\s?(이\s?|절차\s?(가\s?)?)?(불필요|불요|필요\s?없|없음)|별도의?\s?신청\s?절차가?\s?없|개인\s?신청절차\s?없|^(해당\s?)?없음$/;
  var BY_PLACE = /상이|다를\s?수|별도\s?(안내|공고|문의)|문의|추후|공고\s?(시|기한|참고|확인)|모집공고/;
  /* { text, closed } — 날짜로 셀 수 있는 마감·상시 신청이면 null(앱이 D-day 로 보여 준다) */
  function period(b, todayISO) {
    var d = b && b.deadline || {}, raw = String(d.raw || "").replace(/\s+/g, " ").trim();
    if (d.type === "date" && !D.isISO(d.end) && D.isISO(d.start) && d.start <= todayISO) {
      var e = rawEnd(raw, d.start);
      if (e && e < todayISO) return { text: "지난번 접수 " + +e.slice(0, 4) + "년 " + +e.slice(5, 7) + "월", closed: true };
      return e ? null : { text: +d.start.slice(0, 4) + "년 " + +d.start.slice(5, 7) + "월부터 접수", closed: false };
    }
    if (d.type !== "unknown") return null;
    if (NO_APPLY.test(raw)) return { text: "따로 신청하지 않아요", closed: false };
    if (/신청\s?시작\s?전/.test(raw)) return { text: "신청 시작 전", closed: false };
    if (!raw) return { text: "기간은 기관에 확인", closed: false };
    var half = /(20\d\d)년?\s*(상|하)반기$/.exec(raw);
    if (half && half[1] + (half[2] === "상" ? "-06-30" : "-12-31") < todayISO) return { text: "지난번 접수 " + half[1] + "년 " + half[2] + "반기", closed: true };
    if (BY_PLACE.test(raw)) return { text: "기간은 접수처마다 달라요", closed: false };
    var one = raw.replace(/^[○ㅇ●\-*\s]+/, "").replace(/^신청\s?(기간|시기)?\s?:\s?/, "");
    return { text: one && one.length <= 14 && /월|매년|연초|반기|분기|일|연간|수시|소진/.test(one) && !/출시|운영/.test(one) ? "신청 " + one.replace(/\s?신청(접수)?$/, "") : "기간은 자세히에서 확인", closed: false };
  }

  function lowBand(p) { return !!p && (p.incomeBand === "b50" || p.incomeBand === "b75"); }
  function priority(b, profile, todayISO) {
    var n = b && typeof b.big === "number" ? b.big : 0;
    if (b && b.bigLow && !lowBand(profile)) return 0;
    var x = period(b, todayISO), d = b && b.deadline || {}, cash = !!b && b.cash === true;
    if (x && x.closed) return Math.max(0, n - 1);                                              // 지금 신청할 수 없는 것은 돈이어도 앞세우지 않는다
    var left = d.type === "date" && D.isISO(d.end) && (!D.isISO(d.start) || d.start <= todayISO) ? D.diff(todayISO, d.end) : null;
    var soon = left !== null && left >= 0 && left <= 30;
    if (!n) return cash && soon ? 4 : 0;                                                       // 덜 알려졌어도 곧 끝나는 돈은 앞으로
    return n + (cash ? 3 : 0) + (soon ? 1 : 0) + (b.bigLow ? 1 : 0) - (x && x.text === "신청 시작 전" ? 1 : 0);
  }
  /* 맞춤 결과에서 먼저 볼 것 n개: 큰 것부터, 모자라면 '해당될 수 있어요'로 채운다. 특정인용은 넣지 않는다 */
  function first(results, n) {
    var a = results.filter(function (r) { return !r.special && r.pri > 0; }).slice(0, n);
    results.forEach(function (r) { if (a.length < n && !r.special && !(r.pri > 0) && r.level === "maybe") a.push(r); });
    return a;
  }
  return { amount: amount, period: period, priority: priority, first: first };
});
