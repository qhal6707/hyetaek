"use strict";
var T = require("./_t.js"), A = require("./apply.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";
var NONE = { start: null, end: null };

function Ann(over) {
  var a = { id: "applyhome:1:1", name: "시험 아파트", sido: "서울특별시", address: "", households: 100, noticeDate: "2026-12-01", winnerDate: "2026-12-24", homepage: null,
    special: { start: "2026-12-14", end: "2026-12-14" }, rank1Area: { start: "2026-12-15", end: "2026-12-15" }, rank1Gg: NONE, rank1Etc: { start: "2026-12-16", end: "2026-12-16" },
    rank2Area: { start: "2026-12-17", end: "2026-12-17" }, rank2Gg: NONE, rank2Etc: { start: "2026-12-18", end: "2026-12-18" },
    flags: { speculative: false, adjust: false, priceCap: null, publicLand: null }, kind: "private" };
  Object.keys(over || {}).forEach(function (k) { a[k] = over[k]; });
  return a;
}
function ap(over) { return Object.assign(P.defaultProfile().apply, over || {}); }
function ids(list) { return list.map(function (a) { return a.id; }); }
function statusOf(r, label) { var it = r.items.filter(function (x) { return x.label === label; })[0]; return it ? it.status : undefined; }

test("depositFor: 별표 2 예치기준금액(사는 곳 기준)", function () {
  eq(A.depositFor("서울").rows.map(function (r) { return r.amount; }), [300, 600, 1000, 1500]);
  eq(A.depositFor("대구광역시").rows.map(function (r) { return r.amount; }), [250, 400, 700, 1000]);
  eq(A.depositFor("경기").rows.map(function (r) { return r.amount; }), [200, 300, 400, 500]);
  eq(A.depositFor("세종특별자치시").key, "other");
  eq(A.depositFor(null), null);
});
test("rewinLimit: 분상제·투기과열 10년, 청약과열 7년, 모르면 null", function () {
  eq(A.rewinLimit(Ann({ flags: { priceCap: true } })).years, 10);
  eq(A.rewinLimit(Ann({ flags: { speculative: true, adjust: true } })).years, 10);
  eq(A.rewinLimit(Ann({ flags: { adjust: true } })).years, 7);
  eq(A.rewinLimit(Ann()), null);
  eq(A.rewinLimit(Ann({ type: "remainder", flags: { priceCap: true } })), null);
});
test("무순위 공고: 접수일·체크리스트에 1순위 요건이 없음", function () {
  var a = Ann({ type: "remainder", general: { start: "2026-12-20", end: "2026-12-21" }, special: NONE, rank1Area: NONE, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE });
  eq(A.dates(a, {}).map(function (e) { return e.key + e.date; }), ["general2026-12-20", "winner2026-12-24"]);
  var r = A.rankChecklist(ap({ housesOwned: 0 }), a, TODAY);
  eq(r.items.every(function (x) { return x.status === "check"; }), true);
  T.ok(!/1순위/.test(JSON.stringify(r)));
  eq(ids(A.filter([a], ap(), "2026-12-21")), [a.id]);
});
test("filter: 희망 시도(표기 달라도), 오늘 포함 마감, 시작 임박 순", function () {
  var list = [
    Ann({ id: "late", special: NONE, rank1Area: { start: "2026-12-20", end: "2026-12-21" }, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE }),
    Ann({ id: "busan", sido: "부산광역시" }),
    Ann({ id: "past", special: NONE, rank1Area: { start: "2026-12-01", end: "2026-12-08" }, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE, winnerDate: "2026-12-08" }),
    Ann({ id: "today", special: NONE, rank1Area: { start: "2026-12-07", end: TODAY }, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE, winnerDate: null }),
    Ann({ id: "soon" }),
    Ann({ id: "gg", sido: "경기" })
  ];
  eq(ids(A.filter(list, ap({ wantSido: ["서울"] }), TODAY)), ["today", "soon", "late"]);
  eq(ids(A.filter(list, ap({ wantSido: ["서울특별시", "경기도"] }), TODAY)), ["today", "gg", "soon", "late"]);
  eq(ids(A.filter(list, ap({ wantSido: [] }), TODAY)), ["today", "busan", "gg", "soon", "late"]);
});
test("filter: 접수일 없으면 당첨자 발표일로, 둘 다 없으면 뺌, 시작만 있는 기간은 하루", function () {
  var onlyWinner = Ann({ id: "w", special: NONE, rank1Area: NONE, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE, winnerDate: "2026-12-30" });
  var nothing = Ann({ id: "n", special: NONE, rank1Area: NONE, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE, winnerDate: null });
  var startOnly = Ann({ id: "s", special: NONE, rank1Area: { start: "2026-12-08", end: null }, rank1Etc: NONE, rank2Area: NONE, rank2Etc: NONE, winnerDate: null });
  eq(ids(A.filter([onlyWinner, nothing, startOnly], ap(), TODAY)), ["w"]);
  eq(A.lastDay(onlyWinner), "2026-12-30");
  eq(A.filter(null, null, TODAY), []);
  T.throws(function () { A.filter([], ap(), null); }, /todayISO/);
});
test("filter: 전체 프로필을 넘겨도 동작", function () {
  var p = P.defaultProfile(); p.apply.wantSido = ["부산"];
  eq(ids(A.filter([Ann(), Ann({ id: "b", sido: "부산" })], p, TODAY)), ["b"]);
});
test("areaTypeOf", function () {
  eq(A.areaTypeOf(Ann({ flags: { speculative: true, adjust: null } })), "regulated");
  eq(A.areaTypeOf(Ann({ flags: { speculative: false, adjust: true } })), "regulated");
  eq(A.areaTypeOf(Ann({ flags: { speculative: null, adjust: false } })), "unknown");
  eq(A.areaTypeOf(Ann({ sido: "인천", flags: { speculative: false, adjust: false } })), "capital");
  eq(A.areaTypeOf(Ann({ sido: "대전", flags: { speculative: false, adjust: false } })), "other");
  eq(A.areaTypeOf(Ann({ sido: "어딘가", flags: { speculative: false, adjust: false } })), "unknown");
  eq(A.areaTypeOf(Ann({ flags: undefined })), "unknown");
});
test("rankChecklist 규제지역: 2년·세대주·5년 당첨·2주택", function () {
  var a = Ann({ flags: { speculative: true, adjust: true } });
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2024-12-01", householder: true, wonWithin5y: false, housesOwned: 1 }), a, TODAY);
  eq(r.areaType, "regulated");
  eq(r.items.map(function (x) { return x.label; }), ["청약통장 가입기간", "세대주예요", "최근 5년 안에 당첨된 적 없음", "2주택 이상 가진 세대가 아님", "예치기준금액 충족", "재당첨 제한"]);
  eq(statusOf(r, "청약통장 가입기간"), "ok");   // 2024-12-01 → 2026-12-01 공고일 24개월
  eq(r.summary, "1순위 요건 중 확인된 항목 4개 충족 · 확인 필요 2개 · 맞지 않는 항목 0개");
  eq(r.note, A.NOTE); T.ok(/2026-11-24/.test(A.NOTE) && /공고문/.test(A.NOTE));
  var r2 = A.rankChecklist(ap({ hasBank: true, bankJoin: "2024-12-02", householder: false, wonWithin5y: true, housesOwned: 2 }), a, TODAY);
  eq(statusOf(r2, "청약통장 가입기간"), "no");  // 23개월
  eq(r2.counts, { ok: 0, check: 2, no: 4 });
  var r3 = A.rankChecklist(ap({ hasBank: true, bankJoin: "2020-01-01" }), a, TODAY);
  eq([statusOf(r3, "세대주예요"), statusOf(r3, "최근 5년 안에 당첨된 적 없음"), statusOf(r3, "2주택 이상 가진 세대가 아님")], ["check", "check", "check"]);
});
test("rankChecklist 수도권: 1년, 규제지역 항목 없음", function () {
  var a = Ann({ sido: "경기도" });
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2025-12-01" }), a, TODAY);
  eq(r.areaType, "capital"); eq(r.items.length, 3); eq(statusOf(r, "청약통장 가입기간"), "ok");
  eq(statusOf(A.rankChecklist(ap({ hasBank: true, bankJoin: "2025-12-02" }), a, TODAY), "청약통장 가입기간"), "no");
  T.ok(r.items.every(function (x) { return x.label !== "세대주예요"; }));
});
test("rankChecklist 그 밖 지역: 6개월, 1~5개월은 위축지역 가능성 때문에 check", function () {
  var a = Ann({ sido: "전북" });
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2026-06-01" }), a, TODAY);
  eq(r.areaType, "other"); eq(statusOf(r, "청약통장 가입기간"), "ok"); T.ok(/위축지역이면 1개월/.test(r.items[0].note));
  var r2 = A.rankChecklist(ap({ hasBank: true, bankJoin: "2026-09-15" }), a, TODAY);
  eq(statusOf(r2, "청약통장 가입기간"), "check"); T.ok(/위축지역/.test(r2.items[0].note));
  var r3 = A.rankChecklist(ap({ hasBank: true, bankJoin: "2026-11-20" }), a, TODAY);   // 0개월
  eq(statusOf(r3, "청약통장 가입기간"), "no");
});
test("rankChecklist unknown: 통장 check, 규제지역 항목은 check 로 포함", function () {
  var a = Ann({ flags: { speculative: null, adjust: null, priceCap: null, publicLand: null } });
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2010-01-01", householder: true, wonWithin5y: false, housesOwned: 0 }), a, TODAY);
  eq(r.areaType, "unknown"); eq(statusOf(r, "청약통장 가입기간"), "check");
  eq(statusOf(r, "세대주예요"), "ok"); T.ok(/규제지역 공고일 때만/.test(r.items[1].note));
});
test("rankChecklist 통장 없음/가입일 없음/공고일 없으면 오늘 기준", function () {
  var a = Ann({ sido: "부산" });
  eq(statusOf(A.rankChecklist(ap({ hasBank: false }), a, TODAY), "청약통장 가입기간"), "no");
  eq(statusOf(A.rankChecklist(ap({ hasBank: true, bankJoin: null }), a, TODAY), "청약통장 가입기간"), "check");
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2026-06-09" }), Ann({ sido: "부산", noticeDate: null }), TODAY);
  T.ok(/6개월\(2026-12-09 기준\)/.test(r.items[0].note)); eq(r.items[0].status, "ok");
});
test("rankChecklist 공공분양: summary 대체, ok 는 check 로", function () {
  var r = A.rankChecklist(ap({ hasBank: true, bankJoin: "2010-01-01" }), Ann({ kind: "public" }), TODAY);
  eq(r.summary, "이 앱은 민영주택 기준이에요");
  T.ok(r.items.every(function (x) { return x.status !== "ok"; }));
  eq(r.note, A.NOTE);
});
test("rankChecklist: 예치금·재당첨은 항상 check, 문구 금지어 없음", function () {
  var r = A.rankChecklist(ap(), Ann(), TODAY);
  eq(statusOf(r, "예치기준금액 충족"), "check"); eq(r.items.filter(function (x) { return x.label === "예치기준금액 충족"; })[0].note, "사는 곳을 넣으면 필요한 금액을 보여 드려요. 공고일까지 통장에 들어 있어야 해요.");
  eq(statusOf(r, "재당첨 제한"), "check");
  var txt = JSON.stringify(r); T.ok(!/당첨 가능|확률|순위 확정|받을 수 있/.test(txt));
});
test("dates: 같은 지역이면 해당지역, 경기면 경기, 그 밖은 기타, 모르면 해당지역", function () {
  var gg = Ann({ sido: "서울", rank1Gg: { start: "2026-12-15", end: null }, rank2Gg: { start: "2026-12-17", end: null } });
  function r1(p) { return A.dates(gg, p).filter(function (e) { return e.key === "rank1"; })[0].label; }
  eq(r1({ sido: "서울특별시", apply: {} }), "1순위 접수(해당지역)");
  eq(r1({ sido: "경기", apply: {} }), "1순위 접수(경기)");
  eq(r1({ sido: "부산", apply: {} }), "1순위 접수(기타지역)");
  eq(r1({ sido: "인천", apply: {} }), "1순위 접수(기타지역)");
  eq(r1({ sido: null, apply: {} }), "1순위 접수(해당지역)");
  eq(r1(null), "1순위 접수(해당지역)");
  eq(r1({ sido: "경기", wantSido: [] }), "1순위 접수(경기)");   // applyProfile 에 sido 를 붙여 넘겨도 됨
  var ev = A.dates(gg, { sido: "부산", apply: {} });
  eq(ev.map(function (e) { return e.key + "@" + e.date; }), ["special@2026-12-14", "rank1@2026-12-16", "rank2@2026-12-18", "winner@2026-12-24"]);
});
test("dates: 경기 거주인데 경기 접수가 없으면 기타지역, 기타도 없으면 해당지역", function () {
  var a = Ann({ sido: "부산", rank1Etc: NONE });
  eq(A.dates(a, { sido: "경기", apply: {} }).filter(function (e) { return e.key === "rank1"; })[0].label, "1순위 접수(해당지역)");
  eq(A.dates(Ann({ sido: "부산" }), { sido: "경기", apply: {} }).filter(function (e) { return e.key === "rank1"; })[0].label, "1순위 접수(기타지역)");
  eq(A.dates({ id: "x" }, null), []);
});
T.run("apply.test.js");
