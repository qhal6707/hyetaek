/* Core.income — 기준 중위소득표와 '우리 집은 몇 %쯤인지' 계산.
   금액: 보건복지부 기준 중위소득(월, 원) https://www.mohw.go.kr/menu.es?mid=a10708010900 — 2026-12-17 확인. 8명부터는 7명과 6명의 차이만큼 더한다.
   실제 심사는 소득에 재산까지 더한 '소득인정액'으로 한다. 그래서 결과는 소득 구간을 고를 때의 참고값일 뿐이다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.income = factory(root.HkCore.date); }
})(typeof self !== "undefined" ? self : this, function (D) {
  "use strict";
  var TABLE = {
    2026: [2564238, 4199292, 5359036, 6494738, 7556719, 8555952, 9515150],
    2027: [2736042, 4480645, 5718091, 6929885, 8063019, 9129201, 10152665]
  };
  var YEARS = Object.keys(TABLE).map(Number).sort();
  var SRC = { name: "보건복지부 기준 중위소득", url: "https://www.mohw.go.kr/menu.es?mid=a10708010900" };
  var MAX = 10;
  /* 오늘이 속한 해의 표. 아직 없는 해면 가장 최근 표(old=true) */
  function yearFor(todayISO) {
    var y = D.parse(todayISO); if (!y) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var last = YEARS[YEARS.length - 1], first = YEARS[0];
    return { year: y.y > last ? last : y.y < first ? first : y.y, old: y.y > last };
  }
  function median(n, year) {
    var t = TABLE[year]; if (!t || typeof n !== "number" || Math.floor(n) !== n || n < 1 || n > MAX) return null;
    return n <= 7 ? t[n - 1] : t[6] + (t[6] - t[5]) * (n - 7);
  }
  /* monthly = 가구 전체의 세전 월 소득(원) → {pct, band, median} */
  function estimate(monthly, n, year) {
    var m = median(n, year); if (m === null || typeof monthly !== "number" || !isFinite(monthly) || monthly < 0) return null;
    var r = monthly / m * 100;
    return { pct: Math.round(r), median: m, band: r <= 50 ? "b50" : r <= 75 ? "b75" : r <= 100 ? "b100" : r <= 200 ? "b200" : "b200p" };
  }
  /* 구간의 윗금액(원). b200p 는 상한이 없어 null */
  function limit(band, n, year) { var k = { b50: 0.5, b75: 0.75, b100: 1, b200: 2 }[band], m = median(n, year); return k && m ? Math.round(m * k) : null; }
  return { median: median, estimate: estimate, limit: limit, yearFor: yearFor, YEARS: YEARS, MAX: MAX, SRC: SRC };
});
