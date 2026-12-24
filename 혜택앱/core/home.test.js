"use strict";
var T = require("./_t.js"), H = require("./home.js"), M = require("./match.js"), P = require("./profile.js"), D = require("./date.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";

function B(id, end, over) {
  var b = { id: id, source: "gov24", name: "혜택" + id, agency: "기관", summary: "", targetText: "", criteriaText: "", contentText: "", howText: "",
    applyUrl: null, detailUrl: null, phone: null, online: false,
    deadline: end === "always" ? { type: "always", start: null, end: null, raw: "상시" } : { type: "date", start: null, end: end, raw: "" },
    region: { sido: null, sigungu: null }, tags: { ageMin: 19, ageMax: 39, gender: null, incomeBands: [], household: [], status: [] }, textRestrictions: [], modified: null };
  Object.keys(over || {}).forEach(function (k) { if (k === "tags") Object.assign(b.tags, over.tags); else b[k] = over[k]; });
  return b;
}
function A(id, over) {
  return Object.assign({ id: id, name: "단지" + id, sido: "경기도", address: "", households: null, noticeDate: null, winnerDate: null, homepage: null,
    special: { start: null, end: null }, rank1Area: { start: null, end: null }, rank1Gg: { start: null, end: null }, rank1Etc: { start: null, end: null },
    rank2Area: { start: null, end: null }, rank2Gg: { start: null, end: null }, rank2Etc: { start: null, end: null },
    flags: { speculative: null, adjust: null, priceCap: null, publicLand: null }, kind: "unknown" }, over || {});
}
function prof(over) {
  var p = P.defaultProfile(); p.birth = "1992-03-04"; p.sido = "경기도";
  return Object.assign(p, over || {});
}
var BEN = [
  B("b1", "2026-12-09"), B("b2", "2026-12-10"), B("b3", "2026-12-16"), B("b4", "2026-12-17"), B("b5", "2027-01-08"), B("b6", "2027-01-09"),
  B("b7", "2026-12-08"), B("b8", "always"),
  B("b9", "2026-12-11", { tags: { incomeBands: ["b50"] } }),
  B("b10", "2026-12-20", { deadline: { type: "date", start: "2026-12-12", end: "2026-12-20", raw: "" }, tags: { status: ["youth"] } }),
  B("b11", "2026-12-12"), B("b12", "2026-12-13")
];
var ANN = [
  A("a1", { special: { start: "2026-12-14", end: "2026-12-14" }, rank1Area: { start: "2026-12-15", end: "2026-12-15" }, winnerDate: "2026-12-23" }),
  A("a2", { rank1Area: { start: "2026-12-07", end: "2026-12-10" }, winnerDate: "2026-12-30" }),
  A("a3", { special: { start: "2026-12-10", end: "2026-12-10" } })   // 저장 안 한 공고는 나오지 않음
];
function P1() {
  return prof({ saved: ["b10", "a1", "b12", "없는항목"], track: {
    a2: { s: "applied", n: "", at: TODAY }, b9: { s: "preparing", n: "", at: TODAY }, b11: { s: "skip", n: "", at: TODAY }, b12: { s: "done", n: "", at: TODAY } } });
}
function row(e) { return e.dday + " " + e.kind + " " + e.id; }

test("digest: todayISO 필수, 빈 입력에도 모양 유지", function () {
  T.throws(function () { H.digest(prof(), [], [], "2026/12/09"); }, /todayISO/);
  var d = H.digest(null, null, null, TODAY);
  eq(d.thisWeek, []); eq(d.soon, []); eq(d.top, []); eq(d.banner, null);
  eq(d.progress, { counts: { interested: 0, preparing: 0, applied: 0, waiting: 0, done: 0 }, next: null });
  eq(d.completeness.total, 6); eq(d.completeness.filled, 0); eq(d.completeness.pct, 0);
});
test("digest: 이번 주(0~7일)·곧(8~30일) 경계, 지난 것·상시·31일 뒤 제외, 진행 중 접수는 끝나는 날", function () {
  var d = H.digest(P1(), BEN, ANN, TODAY);
  eq(d.thisWeek.map(row), [
    "0 benefit-deadline b1", "1 apply-rank1 a2", "1 benefit-deadline b2", "2 benefit-deadline b9", "3 benefit-start b10",
    "5 apply-special a1", "6 apply-rank1 a1", "7 benefit-deadline b3"]);
  eq(d.soon.map(row), ["8 benefit-deadline b4", "11 benefit-deadline b10", "14 apply-winner a1", "21 apply-winner a2", "30 benefit-deadline b5"]);
  var a2 = d.thisWeek[1];
  eq(a2, { kind: "apply-rank1", id: "a2", title: "단지a2", label: "1순위 접수(해당지역)", date: "2026-12-10", dday: 1, saved: false, state: "applied" });
  eq(d.thisWeek[4].saved, true); eq(d.thisWeek[0].saved, false); eq(d.thisWeek[0].state, null);
});
test("digest: 긴급 배너(오늘·내일), 없으면 저장 항목 info, 아니면 null", function () {
  eq(H.digest(P1(), BEN, ANN, TODAY).banner, { tone: "urgent", text: "오늘 마감 1건 · 내일 마감·일정 2건이 있어요" });
  eq(H.digest(prof(), [B("x", "2026-12-10"), B("y", "2026-12-10")], [], TODAY).banner, { tone: "urgent", text: "내일 마감 2건이 있어요" });
  eq(H.digest(prof({ saved: ["a1"] }), [], ANN, TODAY).banner, { tone: "info", text: "이번 주 챙길 일정 2건이 있어요" });
  eq(H.digest(prof(), [B("x", "2026-12-14")], [], TODAY).banner, null);
});
test("digest: top3 는 skip·applied·waiting·done 제외, maybe 먼저", function () {
  var p = P1(); p.track.b1 = { s: "waiting", n: "", at: TODAY };
  var d = H.digest(p, BEN, ANN, TODAY);
  eq(d.top.length, 3);
  eq(d.top.map(function (r) { return r.benefit.id; }), ["b2", "b3", "b4"]);
  d.top.forEach(function (r) { eq(r.level, "maybe"); });
});
test("digest: progress(개수·다음 할 것) / completeness(gain = 결과가 바뀌는 혜택 수)", function () {
  var d = H.digest(P1(), BEN, ANN, TODAY);
  eq(d.progress.counts, { interested: 0, preparing: 1, applied: 1, waiting: 0, done: 1 });
  eq(d.progress.next, { id: "a2", title: "단지a2", state: "applied" });
  eq(d.completeness.filled, 2); eq(d.completeness.pct, 33);
  eq(d.completeness.missing.map(function (m) { return m.field + ":" + m.gain; }), ["incomeBand:1", "status:1", "household:0", "gender:0"]);
  eq(d.completeness.missing[0].hint, "이 조건을 넣으면 1개가 더 정확해져요");
  eq(d.completeness.missing[0].label, "소득 구간");
  T.ok(d.completeness.missing[2].hint.length > 0);
});
test("digest: 최대 10개 — 저장·진행 항목이 후보 마감보다 먼저 뽑힘(결과는 날짜순)", function () {
  var bs = []; for (var i = 0; i < 14; i++) bs.push(B("m" + (i < 10 ? "0" + i : i), D.addDays(TODAY, i % 3)));
  bs.push(B("mine", "2026-12-16", { tags: { incomeBands: ["b50"] } }));
  var d = H.digest(prof({ saved: ["mine"] }), bs, [], TODAY);
  eq(d.thisWeek.length, 10);
  eq(d.thisWeek[9].id, "mine"); eq(d.thisWeek[9].saved, true);
  for (var k = 1; k < 10; k++) T.ok(d.thisWeek[k - 1].date <= d.thisWeek[k].date, "날짜순");
});
test("digest: 문구에 금지 표현 없음", function () {
  var s = JSON.stringify(H.digest(P1(), BEN, ANN, TODAY));
  T.ok(!/받을 수 있|자격 있음|가능성|확률|합계/.test(s));
});

/* ---- hints ---- */
test("hints: 비어 있는 조건만, gain 큰 순, sample 최대 3", function () {
  var bs = [B("h1", "always", { tags: { gender: "F" } }), B("h2", "always", { tags: { gender: "M" } }), B("h3", "always", { tags: { gender: "F" } }),
    B("h4", "always", { tags: { gender: "F" } }), B("h5", "always", { region: { sido: "서울특별시", sigungu: null } })];
  var h = H.hints(prof({ sido: null }), bs, TODAY);
  eq(h.map(function (x) { return x.field + ":" + x.gain; }), ["gender:4", "sido:1", "incomeBand:0", "household:0", "status:0"]);
  eq(h[0].sample, ["혜택h1", "혜택h2", "혜택h3"]); eq(h[0].label, "성별");
  eq(H.hints(prof({ gender: "F", incomeBand: "b50", household: ["single"], status: ["youth"] }), bs, TODAY), []);
  T.throws(function () { H.hints(prof(), bs, null); }, /todayISO/);
});

/* ---- whatIf ---- */
test("whatIf: 원본 불변, 이사(sido)·소득 한 단계 낮추기", function () {
  var bs = [B("seoul", "always", { region: { sido: "서울특별시", sigungu: null } }), B("gg", "always", { region: { sido: "경기도", sigungu: "수원시" } }),
    B("low", "always", { tags: { incomeBands: ["b75"] } }), B("any", "always")];
  var p = prof({ sigungu: "수원시", incomeBand: "b100" }), before = JSON.stringify(p), bsBefore = JSON.stringify(bs);
  var r = H.whatIf(p, bs, TODAY, { sido: "서울" });
  eq(JSON.stringify(p), before); eq(JSON.stringify(bs), bsBefore);
  eq(r.before, { maybe: 2, check: 0, total: 2 }); eq(r.after, { maybe: 2, check: 0, total: 2 });
  eq(r.gained.map(function (x) { return x.benefit.id; }), ["seoul"]); eq(r.lost.map(function (x) { return x.benefit.id; }), ["gg"]);
  var step = H.incomeStep(p, -1); eq(step, { incomeBand: "b75" });
  var r2 = H.whatIf(p, bs, TODAY, step);
  eq(r2.gained.map(function (x) { return x.benefit.id; }), ["low"]); eq(r2.lost, []);
  eq(H.incomeStep(prof(), -1), null); eq(H.incomeStep(prof({ incomeBand: "b50" }), -1), null);
  var r3 = H.whatIf(prof(), [B("g", "always", { tags: { ageMin: null, ageMax: null, gender: "F" } })], TODAY, { gender: "F" });
  eq(r3.upgraded.map(function (x) { return x.benefit.id; }), ["g"]); eq(r3.before, { maybe: 0, check: 1, total: 1 });
  eq(H.whatIf(p, bs, TODAY, null).gained, []);
});
test("applyPatch: apply 는 한 단계 합치기, sido 만 바꾸면 sigungu 비움", function () {
  var p = prof({ sigungu: "수원시" }); p.apply.wantSido = ["경기도"]; p.apply.dependents = 2;
  var q = H.applyPatch(p, { apply: { dependents: 3 } });
  eq(q.apply.wantSido, ["경기도"]); eq(q.apply.dependents, 3); eq(p.apply.dependents, 2); eq(q.sigungu, "수원시");
  eq(H.applyPatch(p, { sido: "서울특별시" }).sigungu, null);
  eq(H.applyPatch(p, { sido: "서울특별시", sigungu: "마포구" }).sigungu, "마포구");
});
T.run("home.test.js");
