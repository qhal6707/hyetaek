"use strict";
const T = require("./_t.js"), I = require("./income.js"), { test, eq, ok, throws } = T;
test("중위소득: 2026·2027년, 8명은 7명과 6명의 차이를 더한다", () => {
  eq(I.median(1, 2026), 2564238); eq(I.median(4, 2027), 6929885); eq(I.median(8, 2026), 9515150 + (9515150 - 8555952)); eq(I.median(8, 2027), 10152665 + (10152665 - 9129201));
  eq([I.median(0, 2026), I.median(1.5, 2026), I.median(11, 2026), I.median(1, 2025)], [null, null, null, null]);
});
test("구간 경계: 딱 50%·75%·100%·200%는 아래 구간", () => {
  const m = I.median(1, 2026);
  eq(I.estimate(m * 0.5, 1, 2026).band, "b50"); eq(I.estimate(m * 0.75, 1, 2026).band, "b75"); eq(I.estimate(m, 1, 2026), { pct: 100, median: m, band: "b100" });
  eq(I.estimate(m + 1, 1, 2026).band, "b200"); eq(I.estimate(m * 2 + 1, 1, 2026).band, "b200p"); eq(I.estimate(0, 1, 2026).band, "b50");
  eq([I.estimate(-1, 1, 2026), I.estimate(NaN, 1, 2026), I.estimate("3", 1, 2026)], [null, null, null]);
});
test("해가 바뀌면 그 해 표, 표가 없는 해는 최근 표 + old", () => {
  eq(I.yearFor("2026-12-31"), { year: 2026, old: false }); eq(I.yearFor("2027-01-01"), { year: 2027, old: false }); eq(I.yearFor("2028-01-01"), { year: 2027, old: true }); throws(() => I.yearFor("x"));
});
test("limit: 구간 윗금액", () => { eq(I.limit("b100", 4, 2026), 6494738); eq(I.limit("b50", 1, 2026), 1282119); eq(I.limit("b200p", 1, 2026), null); ok(I.SRC.url.indexOf("mohw.go.kr") > 0); });
T.run("income.test.js");
