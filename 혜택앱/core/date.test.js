"use strict";
var T = require("./_t.js"), D = require("./date.js");
var test = T.test, eq = T.eq;

test("parse 정상/비정상", function () {
  eq(D.parse("2026-12-09"), { y: 2026, m: 12, d: 9 });
  eq(D.parse("2026-02-30"), null);
  eq(D.parse("2026-2-3"), null);
  eq(D.parse(null), null);
  eq(D.parse(20261209), null);
  eq(D.parse("2024-02-29") !== null, true);
  eq(D.parse("2025-02-29"), null);
});
test("addDays 연말·윤년 넘기기", function () {
  eq(D.addDays("2026-12-31", 1), "2027-01-01");
  eq(D.addDays("2027-01-01", -7), "2026-12-25");
  eq(D.addDays("2024-02-28", 1), "2024-02-29");
  eq(D.addDays("2025-02-28", 1), "2025-03-01");
  eq(D.addDays("bad", 1), null);
});
test("diff", function () {
  eq(D.diff("2026-12-09", "2026-12-09"), 0);
  eq(D.diff("2026-12-09", "2026-12-08"), -1);
  eq(D.diff("2026-12-31", "2027-01-01"), 1);
  eq(D.diff("2026-12-09", null), null);
});
test("ageOn 생일 전날/당일", function () {
  eq(D.ageOn("1992-12-10", "2026-12-09"), 33);
  eq(D.ageOn("1992-12-09", "2026-12-09"), 34);
  eq(D.ageOn("1992-01-01", "2026-12-31"), 34);
});
test("ageOn 2월 29일생", function () {
  eq(D.ageOn("2000-02-29", "2025-02-28"), 24);
  eq(D.ageOn("2000-02-29", "2025-03-01"), 25);
  eq(D.ageOn("2000-02-29", "2024-02-29"), 24);
  eq(D.ageOn("2000-02-29", "2024-02-28"), 23);
});
test("ageOn 잘못된 값·미래 생일", function () {
  eq(D.ageOn(null, "2026-12-09"), null);
  eq(D.ageOn("2027-01-01", "2026-12-09"), null);
  eq(D.ageOn("2026-12-09", "2026-12-09"), 0);
  eq(D.ageOn("1990-01-01", "nope"), null);
});
test("UI 전용 시계 함수 모양", function () {
  T.ok(/^\d{4}-\d{2}-\d{2}$/.test(D.todayLocal()));
  T.ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(D.nowStamp()));
});
T.run("date.test.js");
