"use strict";
var T = require("./_t.js"), S = require("./search.js");
var test = T.test, eq = T.eq;

var LIST = [
  { id: "a", name: "청년 월세 한시 특별지원", agency: "국토교통부", summary: "무주택 청년에게 월세를 지원" },
  { id: "b", name: "기초연금", agency: "보건복지부", summary: "어르신에게 연금 지급" },
  { id: "c", name: "출산 축하금", agency: "청주시", summary: "아이를 낳은 가정" },
  { id: "d", name: "주거급여", agency: "보건복지부", summary: "청년 포함 저소득 가구의 임차료" }
];
function ids(r) { return r.map(function (b) { return b.id; }); }

test("빈 질의는 전체(복사본)", function () {
  var r = S(LIST, ""); eq(ids(r), ["a", "b", "c", "d"]); T.ok(r !== LIST);
  eq(ids(S(LIST, "   ")), ["a", "b", "c", "d"]); eq(ids(S(LIST, null)), ["a", "b", "c", "d"]);
  eq(S(null, "청년"), []);
});
test("부분일치·이름 > 기관 > 요약 가중치", function () {
  eq(ids(S(LIST, "청년")), ["a", "d"]);          // a 이름(3), d 요약(1)
  eq(ids(S(LIST, "청")), ["a", "c", "d"]);       // a 이름 3, c 기관 2(청주시), d 요약 1
  eq(ids(S(LIST, "복지부")), ["b", "d"]);
  eq(ids(S(LIST, "없는말")), []);
});
test("공백으로 나눈 낱말은 AND, 띄어쓰기 무시", function () {
  eq(ids(S(LIST, "청년 월세")), ["a"]);
  eq(ids(S(LIST, "보건 연금")), ["b"]);
  eq(ids(S(LIST, "월세한시")), ["a"]);
  eq(ids(S(LIST, "청년 출산")), []);
});
test("초성 검색", function () {
  eq(ids(S(LIST, "ㅊㄴ")), ["a", "d"]);
  eq(ids(S(LIST, "ㄱㅊㅇㄱ")), ["b"]);
  eq(ids(S(LIST, "청ㄴ ㅇㅅ")), ["a"]);
  eq(ids(S(LIST, "ㅈㄱㄱㅇ")), ["d"]);
  eq(S.chosung("청년 월세"), "ㅊㄴ ㅇㅅ");
});
test("이상한 항목은 건너뜀, 영문 대소문자 무시", function () {
  eq(ids(S([null, 3, { id: "x", name: "SOS 긴급" }], "sos")), ["x"]);
});
T.run("search.test.js");
