"use strict";
var T = require("./_t.js"), S = require("./share.js"), M = require("./match.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";

function B(id, over) {
  return Object.assign({ id: id, source: "gov24", name: "혜택 " + id, agency: "보건복지부", summary: "", targetText: "", criteriaText: "", contentText: "", howText: "",
    applyUrl: "https://example.go.kr/" + id, detailUrl: null, phone: null, online: true,
    deadline: { type: "date", start: null, end: "2026-12-31", raw: "" }, region: { sido: "경기도", sigungu: "수원시" },
    tags: { ageMin: 19, ageMax: 39, gender: "F", incomeBands: ["b100"], household: ["single"], status: ["youth"] }, textRestrictions: [], modified: null }, over || {});
}
function prof() {
  var p = P.defaultProfile();
  p.label = "어머니"; p.birth = "1992-03-04"; p.gender = "F"; p.sido = "경기도"; p.sigungu = "수원시"; p.incomeBand = "b100"; p.household = ["single"]; p.status = ["youth"];
  p.track = { "gov24:1": { s: "preparing", n: "비밀 메모", at: TODAY } };
  return p;
}

test("summaryText: 제목·참고용·항목·끝 문구, 공식 링크", function () {
  var p = prof(), res = M.match(p, [B("gov24:1"), B("gov24:2", { deadline: { type: "always" }, applyUrl: "javascript:alert(1)", detailUrl: "http://d.example/2" }), B("gov24:3", { deadline: { type: "unknown" }, applyUrl: null })], TODAY);
  eq(res.length, 3);
  var t = S.summaryText(p, res, TODAY);
  var lines = t.split("\n");
  eq(lines[0], "[혜택챙김] 확인해 볼 혜택 3건 (2026년 12월 9일(수) 기준)");
  T.ok(/참고용/.test(lines[1]));
  eq(lines[lines.length - 1], "앱에서 확인한 후보이며 실제 자격은 소관기관이 확인해요.");
  T.ok(t.indexOf("마감: 2026년 12월 31일(목) · D-22") >= 0, t);
  T.ok(t.indexOf("신청 기한: 상시") >= 0);
  T.ok(t.indexOf("공식 신청처: https://example.go.kr/gov24:1") >= 0);
  T.ok(t.indexOf("javascript:") < 0 && t.indexOf("http://d.example/2") >= 0);
  T.ok(t.indexOf("소관기관에 문의하세요") >= 0);
});
test("summaryText: 개인 조건(나이·성별·지역·소득·가구·상태·이유·메모·진행 상태·프로필 이름)이 없음", function () {
  var p = prof(), res = M.match(p, [B("gov24:1")], TODAY);
  T.ok(res[0].reasons.length >= 4, "이유 칩이 있는 결과로 시험");
  var t = S.summaryText(p, res, TODAY);
  ["1992", "만 34", "34세", "여성", "경기", "수원", "중위소득", "1인 가구", "청년", "비밀 메모", "준비하는 중", "어머니", "해당될 수 있어요", "받을 수 있"].forEach(function (w) {
    T.ok(t.indexOf(w) < 0, "들어가면 안 됨: " + w);
  });
  res[0].reasons.forEach(function (r) { T.ok(t.indexOf(r.label) < 0, r.label); });
  T.ok(/\[혜택챙김\] 어머니 · /.test(S.summaryText(p, res, TODAY, { includeLabel: true })));
});
test("summaryText: limit, Benefit 배열도 받음, 빈 목록, todayISO 필수", function () {
  var list = []; for (var i = 1; i <= 13; i++) list.push(B("g" + i, { name: "항목" + i }));
  var t = S.summaryText(null, list, TODAY);
  T.ok(/혜택 10건/.test(t) && /그 밖에 3건/.test(t));
  T.ok(/혜택 2건/.test(S.summaryText(null, list, TODAY, { limit: 2 })));
  T.ok(/공유할 항목이 없어요/.test(S.summaryText(null, [], TODAY)));
  T.throws(function () { S.summaryText(null, [], ""); }, /todayISO/);
});
test("listText: 혜택·청약 공고 섞어서, 개인 거주지 없이 해당지역 일정", function () {
  var a = { id: "applyhome:1:1", name: "단지", sido: "서울특별시", homepage: "https://apt.example", special: { start: "2026-12-14", end: "2026-12-14" },
    rank1Area: { start: "2026-12-15", end: null }, rank1Etc: { start: "2026-12-16" }, winnerDate: "2026-12-23" };
  var t = S.listText([B("gov24:1"), a, null], TODAY);
  T.ok(/저장한 목록 2건/.test(t));
  T.ok(t.indexOf("1순위 접수(해당지역): 2026년 12월 15일(화)") >= 0, t);
  T.ok(t.indexOf("기타지역") < 0);
  T.ok(t.indexOf("공고·홈페이지: https://apt.example") >= 0);
  T.ok(/저장한 항목이 없어요/.test(S.listText([])));
  T.ok(S.listText([B("x")]).indexOf("D-") < 0, "날짜 없으면 D-day 없음");
});
T.run("share.test.js");
