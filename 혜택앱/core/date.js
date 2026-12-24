/* Core.date — "YYYY-MM-DD" 문자열 날짜 계산. 시간대 영향 없게 UTC 일수로만 계산한다.
   로직 함수는 모두 오늘 날짜를 인자로 받는다. 시계를 읽는 것은 맨 아래 [UI 전용] 함수뿐. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.date = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var DAY = 86400000;
  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /* 진짜 있는 날짜만 받는다("2026-02-30" 은 null) */
  function parse(iso) {
    if (typeof iso !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d), x = new Date(t);
    if (x.getUTCFullYear() !== y || x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }
  function isISO(s) { return parse(s) !== null; }
  function toDays(iso) { var p = parse(iso); return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / DAY) : null; }
  function fromDays(n) { var x = new Date(n * DAY); return x.getUTCFullYear() + "-" + pad2(x.getUTCMonth() + 1) + "-" + pad2(x.getUTCDate()); }
  function addDays(iso, n) { var t = toDays(iso); return t === null ? null : fromDays(t + n); }
  /* b - a (일). 하나라도 잘못되면 null */
  function diff(a, b) { var x = toDays(a), y = toDays(b); return x === null || y === null ? null : y - x; }
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }   // ISO 문자열은 사전순 = 날짜순

  /* 만 나이. 생일이 지나야 한 살 더한다. 2월 29일생은 평년에 3월 1일부터 한 살 더(민법 제160조 기간 계산과 같은 결과). */
  function ageOn(birth, dateISO) {
    var b = parse(birth), t = parse(dateISO);
    if (!b || !t) return null;
    var age = t.y - b.y - ((t.m < b.m || (t.m === b.m && t.d < b.d)) ? 1 : 0);
    return age < 0 ? null : age;
  }

  /* 요일(0=일 … 6=토). 1970-01-01 은 목요일(4) */
  function weekday(iso) { var t = toDays(iso); return t === null ? null : (((t + 4) % 7) + 7) % 7; }
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  /* "2026년 12월 9일(수)" — 잘못된 날짜면 "" */
  function korean(iso) { var p = parse(iso); return p ? p.y + "년 " + p.m + "월 " + p.d + "일(" + WD[weekday(iso)] + ")" : ""; }
  /* 그 달의 날 수(m 은 1~12) */
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function isoOf(y, m, d) { return y + "-" + pad2(m) + "-" + pad2(d); }

  /* [UI 전용] 기기 시계로 오늘(현지 날짜)을 만든다. 로직 함수 안에서는 쓰지 않는다. */
  function todayLocal() { var d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  /* [UI 전용] 지금 시각 ISO(초 단위, UTC) */
  function nowStamp() { return new Date().toISOString().replace(/\.\d{3}Z$/, "Z"); }

  return { parse: parse, isISO: isISO, toDays: toDays, fromDays: fromDays, addDays: addDays, diff: diff, cmp: cmp, ageOn: ageOn, pad2: pad2,
    weekday: weekday, korean: korean, daysInMonth: daysInMonth, isoOf: isoOf, WEEKDAYS: WD.slice(),
    todayLocal: todayLocal, nowStamp: nowStamp };
});
