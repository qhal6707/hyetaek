"use strict";
var T = require("./_t.js"), Dt = require("./data.js");
var test = T.test, eq = T.eq;

function goodBenefit(id) {
  return { id: id, source: "gov24", name: " 청년 월세 ", agency: "국토교통부", summary: new Array(300).join("가"), targetText: "t", criteriaText: "c", contentText: "", howText: "",
    applyUrl: "https://www.example.go.kr/apply", detailUrl: "javascript:alert(1)", phone: "", online: true,
    deadline: { type: "date", start: "2026-01-01", end: "2026-12-31", raw: "2026.1.1~12.31" }, region: { sido: null, sigungu: null },
    tags: { ageMin: 19, ageMax: 34, gender: null, incomeBands: ["b50", "bX"], household: ["single"], status: [] }, textRestrictions: ["재산"], modified: "2026-11-30" };
}

test("validateBenefits: 정상 항목 정리", function () {
  var r = Dt.validateBenefits([goodBenefit("gov24:1")]);
  eq(r.total, 1); eq(r.skipped, 0); eq(r.error, null);
  var b = r.items[0];
  eq(b.name, "청년 월세"); eq(b.summary.length, 200); eq(b.detailUrl, null); eq(b.applyUrl, "https://www.example.go.kr/apply");
  eq(b.phone, null); eq(b.tags.incomeBands, ["b50"]); eq(b.online, true);
});
test("validateBenefits: 불량 항목 건너뛰고 개수 보고", function () {
  var bad1 = goodBenefit("gov24:2"); bad1.source = "naver";
  var bad2 = goodBenefit(""); var bad3 = goodBenefit("gov24:3"); bad3.deadline = { type: "soon" };
  var bad4 = goodBenefit("gov24:4"); bad4.name = "  ";
  var dup = goodBenefit("gov24:1");
  var r = Dt.validateBenefits([goodBenefit("gov24:1"), bad1, bad2, bad3, bad4, null, dup]);
  eq(r.items.length, 1); eq(r.skipped, 6); eq(r.total, 7);
  eq(r.problems.map(function (p) { return p.reason; }), ["알 수 없는 출처", "id 없음", "마감 형식 오류", "이름 없음", "객체가 아님", "id 중복"]);
});
test("validateBenefits: 선택 필드가 없거나 틀려도 기본값", function () {
  var r = Dt.validateBenefits([{ id: "scholar:1", source: "scholar", name: "장학", deadline: { type: "unknown", end: "2026-13-01" } }]);
  var b = r.items[0];
  eq(b.deadline, { type: "unknown", start: null, end: null, raw: "" });
  eq(b.tags, { ageMin: null, ageMax: null, gender: null, incomeBands: [], household: [], status: [] });
  eq(b.region, { sido: null, sigungu: null }); eq(b.textRestrictions, []); eq(b.modified, null);
});
test("validateBenefits: 목록이 아니면 error", function () {
  eq(Dt.validateBenefits({ a: 1 }).error, "목록 형식이 아니에요");
  eq(Dt.validateBenefits(null).items, []);
});
test("validateAnnouncements", function () {
  var ok = { id: "applyhome:1:1", name: "아파트", sido: "서울특별시", households: 10, noticeDate: "2026-12-01", winnerDate: "bad",
    special: { start: "2026-12-14", end: "2026-12-14" }, rank1Area: { start: "2026-12-15" }, flags: { speculative: true, adjust: "Y" }, kind: "민영", homepage: "http://x.kr" };
  var r = Dt.validateAnnouncements([ok, { id: "x" }, { name: "n" }, 5]);
  eq(r.items.length, 1); eq(r.skipped, 3);
  var a = r.items[0];
  eq(a.winnerDate, null); eq(a.rank1Area, { start: "2026-12-15", end: null }); eq(a.rank2Etc, { start: null, end: null });
  eq(a.flags, { speculative: true, adjust: null, priceCap: null, publicLand: null }); eq(a.kind, "unknown"); eq(a.homepage, "http://x.kr");
});
test("staleness: ok / 3일 경계 / stale / missing", function () {
  eq(Dt.staleness({ fetchedAt: "2026-12-09T03:10:00+09:00" }, "2026-12-09"), { state: "ok", days: 0 });
  eq(Dt.staleness({ fetchedAt: "2026-12-06T03:10:00+09:00" }, "2026-12-09"), { state: "ok", days: 3 });
  eq(Dt.staleness({ fetchedAt: "2026-12-05T23:59:00+09:00" }, "2026-12-09"), { state: "stale", days: 4 });
  eq(Dt.staleness({ fetchedAt: "2026-12-30T00:00:00+09:00" }, "2027-01-02"), { state: "ok", days: 3 });
  eq(Dt.staleness({ fetchedAt: "2026-12-10T00:00:00+09:00" }, "2026-12-09"), { state: "ok", days: 0 });   // 미래(시계 차이)는 0
  eq(Dt.staleness(null, "2026-12-09"), { state: "missing", days: null });
  eq(Dt.staleness({}, "2026-12-09"), { state: "missing", days: null });
  eq(Dt.staleness({ fetchedAt: "어제" }, "2026-12-09"), { state: "missing", days: null });
});
test("validateBenefits: v2 선택 필드 docsText(없으면 빈 문자열)", function () {
  var g = goodBenefit("gov24:9"); g.docsText = "신청서, 등본";
  eq(Dt.validateBenefits([g]).items[0].docsText, "신청서, 등본");
  eq(Dt.validateBenefits([goodBenefit("gov24:8")]).items[0].docsText, "");
  var h = goodBenefit("gov24:7"); h.docsText = 3; eq(Dt.validateBenefits([h]).items[0].docsText, "");
});
test("validateWinscores: 정리·건너뛰기·중복", function () {
  var ok = { houseManageNo: 2026000001, pblancNo: "2026000001", name: " 단지 ", sido: "서울특별시",
    rows: [{ type: "084.9800A", kind: "해당지역", min: 60, avg: 65.5, max: 72 }, { type: "059A", kind: "기타", min: null, avg: null, max: null }, { type: "", min: 1 }, { type: "074", min: "50", avg: -1, max: 70 }], raw: null };
  var r = Dt.validateWinscores([ok, { houseManageNo: "", rows: [] }, { houseManageNo: "x", rows: [{ type: "a" }] }, "x", ok]);
  eq(r.items.length, 1); eq(r.skipped, 4);
  eq(r.problems.map(function (p) { return p.reason; }), ["houseManageNo 없음", "가점 행 없음", "객체가 아님", "id 중복"]);
  var w = r.items[0];
  eq(w.houseManageNo, "2026000001"); eq(w.name, "단지"); eq(w.id, "2026000001:2026000001");
  eq(w.rows, [{ type: "084.9800A", kind: "해당지역", min: 60, avg: 65.5, max: 72 }, { type: "074", kind: "", min: null, avg: null, max: 70 }]);
  eq(Dt.validateWinscores({}).error, "목록 형식이 아니에요");
});
test("먼저 보일 순서(big)를 버리지 않는다", function () {
  var base = { id: "gov24:1", source: "gov24", name: "K-패스", deadline: { type: "always" } };
  function one(x) { var r = Dt.validateBenefits([Object.assign({}, base, x)]).items[0]; return [r.big, r.bigLow]; }
  eq(one({ big: 3, bigLow: true }), [3, true]); eq(one({}), [0, false]); eq(one({ big: "9" }), [0, false]);
});
T.run("data.test.js");
