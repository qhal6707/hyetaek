"use strict";
var T = require("./_t.js"), M = require("./match.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";

function B(over) {
  var b = { id: "gov24:X", source: "gov24", name: "시험 혜택", agency: "보건복지부", summary: "", targetText: "", criteriaText: "", contentText: "", howText: "",
    applyUrl: null, detailUrl: null, phone: null, online: false,
    deadline: { type: "always", start: null, end: null, raw: "상시" }, region: { sido: null, sigungu: null },
    tags: { ageMin: null, ageMax: null, gender: null, incomeBands: [], household: [], status: [] }, textRestrictions: [], modified: null };
  Object.keys(over || {}).forEach(function (k) {
    if (k === "tags") Object.assign(b.tags, over.tags); else b[k] = over[k];
  });
  return b;
}
function prof(over) { var p = P.defaultProfile(); Object.assign(p, over || {}); return p; }
function one(p, b) { var r = M.match(p, [b], TODAY); return r.length ? r[0] : null; }

test("todayISO 필수", function () { T.throws(function () { M.match(prof(), [], "2026/12/09"); }, /todayISO/); });
test("빈 프로필: 아무것도 빼지 않고 needs 로", function () {
  var b = B({ tags: { ageMin: 19, ageMax: 39, gender: "F", incomeBands: ["b50"], household: ["single"], status: ["youth"] }, region: { sido: "서울특별시", sigungu: "마포구" } });
  var r = one(prof(), b);
  eq(r.level, "check"); eq(r.exact, 0);
  eq(r.needs, [M.NEEDS.age, M.NEEDS.gender, M.NEEDS.income, M.NEEDS.sido, M.NEEDS.household, M.NEEDS.status]);
});
test("null/이상한 입력도 터지지 않음", function () {
  eq(M.match(null, null, TODAY), []);
  eq(M.match(prof(), [null, 3, "x"], TODAY), []);
  var r = one(prof(), B({ tags: undefined, region: undefined, deadline: undefined }));
  eq(r.level, "check"); eq(r.dday, null);
});
test("구조화 조건 없는 혜택은 check(exact 0)", function () {
  var r = one(prof({ birth: "1990-01-01" }), B());
  eq(r.level, "check"); eq(r.exact, 0); eq(r.needs, []);
});
test("마감: 어제 제외, 오늘 포함(D-0), 상시·알 수 없음 null", function () {
  eq(one(prof(), B({ deadline: { type: "date", start: null, end: "2026-12-08", raw: "" } })), null);
  eq(one(prof(), B({ deadline: { type: "date", start: null, end: TODAY, raw: "" } })).dday, 0);
  eq(one(prof(), B({ deadline: { type: "date", start: "2026-12-01", end: "2026-12-31", raw: "" } })).dday, 22);
  eq(one(prof(), B({ deadline: { type: "always", start: null, end: null, raw: "" } })).dday, null);
  eq(one(prof(), B({ deadline: { type: "unknown", start: null, end: null, raw: "" } })).dday, null);
  eq(one(prof(), B({ deadline: { type: "date", start: "2026-12-01", end: null, raw: "" } })).dday, null);
});
test("나이: 범위 안/밖/경계, 생일 하루 전", function () {
  var b = B({ tags: { ageMin: 19, ageMax: 34 } });
  var r = one(prof({ birth: "1992-12-09" }), b);   // 오늘 만 34
  eq(r.level, "maybe"); eq(r.exact, 1); eq(r.reasons, [{ kind: "age", label: "만 34세 · 대상 19~34세" }]);
  eq(one(prof({ birth: "1991-12-09" }), b), null);  // 만 35
  eq(one(prof({ birth: "1991-12-10" }), b).exact, 1);  // 내일 35, 오늘 34
  eq(one(prof({ birth: "2007-12-10" }), b), null);  // 만 18
  eq(one(prof({ birth: "1962-01-01" }), B({ tags: { ageMin: 65 } })), null);   // 만 64
  eq(one(prof({ birth: "1950-01-01" }), B({ tags: { ageMin: 65 } })).reasons[0].label, "만 76세 · 대상 65세 이상");
  eq(one(prof({ birth: "2020-01-01" }), B({ tags: { ageMax: 7 } })).reasons[0].label, "만 6세 · 대상 7세 이하");
});
test("성별", function () {
  eq(one(prof({ gender: "M" }), B({ tags: { gender: "F" } })), null);
  var r = one(prof({ gender: "F" }), B({ tags: { gender: "F" } }));
  eq(r.reasons, [{ kind: "gender", label: "여성 대상" }]); eq(r.level, "maybe");
});
test("소득 구간: 목록 밖 제외, unknown 이면 needs", function () {
  var b = B({ tags: { incomeBands: ["b50", "b75", "b100"] } });
  eq(one(prof({ incomeBand: "b200" }), b), null);
  eq(one(prof({ incomeBand: "b100" }), b).reasons[0].label, "중위소득 76~100%");
  var r = one(prof({ incomeBand: "unknown" }), b); eq(r.needs, [M.NEEDS.income]); eq(r.level, "check");
  eq(one(prof({ incomeBand: "b200p" }), B()).exact, 0);   // 소득 정보 없는 혜택은 소득으로 안 뺌
});
test("지역: 시도 표기 달라도 같은 곳, 다른 시도 제외, 시군구", function () {
  var b = B({ region: { sido: "경기도", sigungu: "수원시" } });
  eq(one(prof({ sido: "서울특별시" }), b), null);
  var r = one(prof({ sido: "경기", sigungu: "수원시 장안구" }), b);
  eq(r.reasons, [{ kind: "region", label: "경기도 수원시" }]); eq(r.level, "maybe");
  eq(one(prof({ sido: "경기도", sigungu: "용인시" }), b), null);
  r = one(prof({ sido: "경기도" }), b); eq(r.needs, [M.NEEDS.sigungu]); eq(r.exact, 1); eq(r.level, "check");
  r = one(prof({ sido: "경기도", sigungu: "수원시" }), B({ region: { sido: "경기", sigungu: "수원시 장안구" } }));
  eq(r.needs, [M.NEEDS.sigunguDetail]); eq(r.level, "check");
  r = one(prof({ sido: "전라북도" }), B({ region: { sido: "전북특별자치도", sigungu: null } }));
  eq(r.reasons[0].label, "전북특별자치도"); eq(r.level, "maybe");
});
test("지역: 혜택 쪽 시도를 모르면 빼지 않고 확인 문구", function () {
  var r = one(prof({ sido: "서울" }), B({ region: { sido: "알수없음", sigungu: null } }));
  eq(r.needs, [M.NEEDS.regionText]);
  r = one(prof({ sido: "서울" }), B({ region: { sido: null, sigungu: "중구" } }));
  eq(r.needs, [M.NEEDS.regionText]);
});
test("household/status: 교집합 0 제외, 교집합 개수만큼 exact", function () {
  var b = B({ tags: { household: ["single_parent", "grandparent"], status: ["pregnant", "birth"] } });
  eq(one(prof({ household: ["single"], status: ["birth"] }), b), null);
  eq(one(prof({ household: ["single_parent"], status: ["worker"] }), b), null);
  var r = one(prof({ household: ["single_parent", "grandparent"], status: ["birth"] }), b);
  eq(r.exact, 3); eq(r.reasons.map(function (x) { return x.label; }), ["한부모 가구", "조손 가구", "출산·입양"]); eq(r.level, "maybe");
  r = one(prof({ status: ["birth"] }), b); eq(r.needs, [M.NEEDS.household]); eq(r.level, "check");
});
test("textRestrictions 가 있으면 check + 원문 확인 문구", function () {
  var r = one(prof({ birth: "1990-01-01" }), B({ tags: { ageMin: 19 }, textRestrictions: ["재산", "기초생활", "자동차"] }));
  eq(r.level, "check"); eq(r.exact, 1);
  eq(r.needs, ["재산 기준은 원문에서 확인하세요", "기초생활수급 여부는 원문에서 확인하세요", "자동차 조건은 원문에서 확인하세요"]);
});
test("파이프라인 키워드(tools/mapping/restrictions.json)마다 자연스러운 문구가 있음", function () {
  var kws = Object.keys(JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../tools/mapping/restrictions.json"), "utf8")).keywords).concat(["원문"]);
  kws.forEach(function (k) { T.ok(M.restrictionNeed(k) !== k + " 조건은 원문에서 확인하세요" || k === "근로", k); });
  eq(M.restrictionNeed("원문"), "자세한 조건은 원문에서 확인하세요");
  eq(M.restrictionNeed("소득"), "소득 기준은 원문에서 확인하세요");
  eq(M.restrictionNeed("지역"), "지역 조건은 원문에서 확인하세요");
});
test("문구 규칙: 금지어 없음", function () {
  var all = [];
  Object.keys(M.NEEDS).forEach(function (k) { all.push(M.NEEDS[k]); });
  ["재산", "건강보험료", "차상위", "기초생활", "근로", "거주기간"].forEach(function (k) { all.push(M.restrictionNeed(k)); });
  all.forEach(function (s) { T.ok(!/받을 수 있|자격 있음|확률|가능성|순위 확정/.test(s), s); });
});
test("정렬: maybe 먼저 → exact → dday(상시 뒤) → online → 이름", function () {
  var p = prof({ birth: "1990-01-01", sido: "서울특별시", incomeBand: "b100" });
  var list = [
    B({ id: "a", name: "가", tags: { ageMin: 19 } }),                                                          // maybe 1
    B({ id: "b", name: "나", tags: { ageMin: 19, incomeBands: ["b100"] } }),                                   // maybe 2
    B({ id: "c", name: "다" }),                                                                                // check 0
    B({ id: "d", name: "라", tags: { ageMin: 19 }, deadline: { type: "date", start: null, end: "2026-12-10", raw: "" } }),   // maybe 1, D-1
    B({ id: "e", name: "마", tags: { ageMin: 19 }, deadline: { type: "date", start: null, end: "2026-12-20", raw: "" } }),   // maybe 1, D-11
    B({ id: "f", name: "바", tags: { ageMin: 19 }, online: true }),                                            // maybe 1 상시 online
    B({ id: "g", name: "사", tags: { ageMin: 19 }, textRestrictions: ["재산"] }),                               // check 1
    B({ id: "h", name: "가", tags: { ageMin: 19 } })                                                           // 이름 같음 → id
  ];
  eq(M.match(p, list, TODAY).map(function (r) { return r.benefit.id; }), ["b", "d", "e", "f", "a", "h", "g", "c"]);
});
test("dedupe: 출처 우선순위, 같은 출처는 최신, 순서 유지", function () {
  var x = [
    B({ id: "welfare_central:1", source: "welfare_central", agency: "보건복지부", name: "첫만남 이용권", modified: "2026-12-01" }),
    B({ id: "x:other", source: "scholar", agency: "한국장학재단", name: "국가장학금" }),
    B({ id: "gov24:1", source: "gov24", agency: "보건 복지부", name: "첫만남이용권", modified: "2025-01-01" }),
    B({ id: "welfare_local:1", source: "welfare_local", agency: "보건복지부", name: "첫만남 이용권(바우처)", modified: "2026-12-05" }),
    B({ id: "youth:9", source: "youth", agency: "한국장학재단", name: "국가 장학금" })
  ];
  var out = M.dedupe(x);
  eq(out.map(function (b) { return b.id; }), ["gov24:1", "youth:9", "welfare_local:1"]);
});
test("dedupe: 같은 출처 → 수정일 최신, 같으면 id 사전순, 날짜 없는 것은 뒤", function () {
  var out = M.dedupe([
    B({ id: "gov24:B", modified: "2026-01-01" }), B({ id: "gov24:C", modified: "2026-06-01" }), B({ id: "gov24:A", modified: "2026-06-01" }), B({ id: "gov24:0", modified: null })
  ]);
  eq(out.map(function (b) { return b.id; }), ["gov24:A"]);
  eq(M.dedupe(null), []); eq(M.dedupe([null, B()]).length, 1);
});
test("match 는 입력 배열을 바꾸지 않음", function () {
  var list = [B({ id: "z", name: "하" }), B({ id: "y", name: "가" })];
  M.match(prof(), list, TODAY); eq(list[0].id, "z");
});
test("사업자용·농어업인용은 고른 사람에게만", function () {
  var biz = B({ kind: "biz" }), farm = B({ kind: "farm", tags: { status: ["farmer"] } });
  eq(one(prof(), biz), null); eq(one(prof(), farm), null); eq(one(prof({ status: ["worker"] }), biz), null);
  var r = one(prof({ status: ["founder"] }), biz);
  eq(r.level, "maybe"); eq(r.reasons.length, 1);
  eq(one(prof({ status: ["farmer"] }), farm).reasons.length, 1);
  eq(one(prof({ status: ["founder"] }), farm), null);
});
test("체험·견학은 목록에 넣지 않는다", function () { eq(one(prof({ sido: "서울특별시" }), B({ kind: "minor" })), null); });
test("특정인용은 해당된다고 말하지 않고 맨 뒤로", function () {
  var p = prof({ sido: "서울특별시" }), reg = { sido: "서울특별시", sigungu: null };
  var r = M.match(p, [B({ id: "a", kind: "special", region: reg }), B({ id: "b" })], TODAY);
  eq(r.map(function (x) { return x.benefit.id; }), ["b", "a"]); eq(r[1].level, "check"); eq(r[1].special, true);
});
test("상황 단계를 끝냈으면 안 고른 것은 해당 없음", function () {
  var b = B({ tags: { status: ["disabled"] } });
  eq(one(prof(), b).needs, [M.NEEDS.status]);
  eq(one(prof({ tagsDone: true }), b), null);
});
test("아이 지원: 키우는 집·임신·출산·19세 미만에게", function () {
  var b = B({ tags: { household: ["child", "multi_child"] } });
  eq(one(prof({ tagsDone: true }), b), null);
  eq(one(prof({ tagsDone: true, household: ["child"] }), b).level, "maybe");
  eq(one(prof({ tagsDone: true, status: ["pregnant"] }), b).level, "maybe");
  eq(one(prof({ tagsDone: true, birth: "2012-01-01" }), b).level, "maybe");
  eq(one(prof({ tagsDone: true, household: ["single"] }), b), null);
});
test("무주택 조건은 안 골랐어도 빼지 않고 확인하게 한다", function () {
  var b = B({ tags: { household: ["no_house"] } });
  eq(one(prof({ tagsDone: true }), b).needs, [M.NEEDS.noHouse]);
  eq(one(prof({ tagsDone: true, household: ["child"] }), b).needs, [M.NEEDS.noHouse]);
  eq(one(prof({ tagsDone: true, household: ["no_house"] }), b).level, "maybe");
});
T.run("match.test.js");
