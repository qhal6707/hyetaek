"use strict";
var T = require("./_t.js"), C = require("./calendar.js"), D = require("./date.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";

function cells(m) { return [].concat.apply([], m.weeks); }

test("date 보조: 요일·한글 날짜·윤년", function () {
  eq(D.weekday("2026-12-09"), 3); eq(D.weekday("1970-01-01"), 4); eq(D.weekday("2024-02-29"), 4); eq(D.weekday("x"), null);
  eq(D.korean("2026-12-09"), "2026년 12월 9일(수)"); eq(D.korean("2026-02-30"), "");
  eq(D.daysInMonth(2024, 2), 29); eq(D.daysInMonth(2026, 2), 28); eq(D.daysInMonth(2000, 2), 29); eq(D.daysInMonth(2100, 2), 28); eq(D.daysInMonth(2026, 12), 31);
});
test("month: 일요일 시작, 칸 수, 그 달 아닌 칸은 date null", function () {
  var m = C.month([], 2026, 12, TODAY);   // 2026-12-01 은 화요일
  eq(m.year, 2026); eq(m.month, 12); eq(m.weeks.length, 5);
  m.weeks.forEach(function (w) { eq(w.length, 7); });
  eq(m.weeks[0][0], { date: null, inMonth: false, today: false, items: [] });
  eq(m.weeks[0][2].date, "2026-12-01");
  var inm = cells(m).filter(function (c) { return c.inMonth; });
  eq(inm.length, 31); eq(inm[30].date, "2026-12-31");
  eq(cells(m).filter(function (c) { return c.today; }).map(function (c) { return c.date; }), ["2026-12-09"]);
});
test("month: 4주(2026-02 일요일 시작 28일)·6주(2026-08)·윤년 2월", function () {
  eq(C.month([], 2026, 2, TODAY).weeks.length, 4);
  eq(C.month([], 2026, 8, TODAY).weeks.length, 6);   // 8/1 토요일, 31일
  var f = C.month([], 2024, 2, TODAY), inm = cells(f).filter(function (c) { return c.inMonth; });
  eq(inm.length, 29); eq(inm[28].date, "2024-02-29");
  eq(cells(f).filter(function (c) { return c.today; }), []);
});
test("month: 이벤트 배치, 다른 달 이벤트는 무시, 잘못된 인자는 한글 오류", function () {
  var ev = [{ id: "b", title: "나 · 신청 마감", kind: "benefit-deadline", date: "2026-12-31" },
    { id: "a", title: "가 · 신청 마감", kind: "benefit-deadline", date: "2026-12-31" },
    { id: "z", title: "다음 달", kind: "benefit-deadline", date: "2027-01-01" }, { id: "bad", date: "2026-13-01" }, null];
  var m = C.month(ev, 2026, 12, TODAY);
  var d31 = cells(m).filter(function (c) { return c.date === "2026-12-31"; })[0];
  eq(d31.items, [{ id: "a", title: "가 · 신청 마감", kind: "benefit-deadline" }, { id: "b", title: "나 · 신청 마감", kind: "benefit-deadline" }]);
  eq(cells(m).reduce(function (n, c) { return n + c.items.length; }, 0), 2);
  T.throws(function () { C.month([], 2026, 13, TODAY); }, /월은/);
  T.throws(function () { C.month([], 2026.5, 1, TODAY); }, /연도/);
  T.throws(function () { C.month([], 2026, 1, "x"); }, /todayISO/);
});
test("shift: 연도 경계", function () {
  eq(C.shift(2026, 12, 1), { year: 2027, month: 1 }); eq(C.shift(2026, 1, -1), { year: 2025, month: 12 }); eq(C.shift(2026, 5, 0), { year: 2026, month: 5 });
});
test("eventsFor: 혜택 시작·마감, 청약 일정, skip 제외, 중복 제거, 날짜순", function () {
  var b = { id: "gov24:1", name: "가", deadline: { type: "date", start: "2026-12-01", end: "2026-12-20" } };
  var b2 = { id: "gov24:2", name: "나", deadline: { type: "always" } };
  var b3 = { id: "gov24:3", name: "다", deadline: { type: "date", start: null, end: "2026-12-15" } };
  var a = { id: "applyhome:1:1", name: "단지", sido: "서울특별시", special: { start: "2026-12-14", end: "2026-12-14" }, rank1Area: { start: "2026-12-15", end: "2026-12-15" },
    rank1Gg: {}, rank1Etc: {}, rank2Area: { start: "2026-12-16", end: null }, rank2Gg: {}, rank2Etc: {}, winnerDate: "2026-12-23" };
  var prof = { sido: "서울특별시", track: { "gov24:3": { s: "skip" } } };
  var ev = C.eventsFor([b, b2, b3, a, b, null], prof);
  eq(ev.map(function (e) { return e.date + " " + e.kind + " " + e.id; }), [
    "2026-12-01 benefit-start gov24:1", "2026-12-14 apply-special applyhome:1:1", "2026-12-15 apply-rank1 applyhome:1:1",
    "2026-12-16 apply-rank2 applyhome:1:1", "2026-12-20 benefit-deadline gov24:1", "2026-12-23 apply-winner applyhome:1:1"]);
  eq(ev[0].title, "가 · 신청 시작"); eq(ev[2].title, "단지 · 1순위 접수(해당지역)");
  eq(C.eventsFor(null, null), []);
});
T.run("calendar.test.js");
