"use strict";
var T = require("./_t.js"), X = require("./text.js"), G = require("./glossary.js");
var test = T.test, eq = T.eq;

function join(segs) { return segs.map(function (s) { return s.t; }).join(""); }
function marks(text) { return X.highlight(text).filter(function (s) { return s.mark; }).map(function (s) { return s.mark + ":" + s.t; }); }

/* 결정적 의사 난수(시험마다 같은 입력) */
function rng(seed) { var x = seed >>> 0; return function () { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
var POOL = ["중위소득", "기준 중위소득 50% 이하", "만 19세", "만 19~39세", "재산", "자산", "소득", "%", "서울특별시", "거주", "시·군·구", "2026. 12. 31.까지", "6개월 이상",
  "반드시", "제외", "불가", "중복 지원 불가", " ", "\n", "\t", "가", "힣", "ㄱ", "A", "1", "9", ".", "~", "-", "(", ")", "😀", "\uD83D", "\uDE00", "\u0000", "세", "만", "년", "개월", "까지", "기간"];

test("highlight: 빈 입력·글자가 아닌 입력은 []", function () {
  eq(X.highlight(""), []); eq(X.highlight(null), []); eq(X.highlight(undefined), []); eq(X.highlight(123), []);
});
test("highlight: 조각을 이으면 원문과 같음(무작위 2000건, 한글·이모지·짝 없는 서로게이트·제어문자 포함)", function () {
  var r = rng(20261209);
  for (var n = 0; n < 2000; n++) {
    var len = Math.floor(r() * 40), s = "";
    for (var i = 0; i < len; i++) s += POOL[Math.floor(r() * POOL.length)];
    var segs = X.highlight(s);
    if (join(segs) !== s) throw new Error("재결합 불일치: " + JSON.stringify(s));
    segs.forEach(function (g) { T.ok(g.t.length > 0, "빈 조각 없음"); T.ok(g.mark === null || X.MARKS.indexOf(g.mark) >= 0); });
  }
});
test("highlight: 아주 긴 입력(약 20만 자)도 무손실·빠르게", function () {
  var unit = "신청일 현재 서울특별시에 거주하는 만 19~39세 청년으로 기준 중위소득 150% 이하이며 재산 기준을 충족해야 함(중복 지원 불가). ";
  var s = new Array(1500).join(unit);
  var t0 = Date.now(), segs = X.highlight(s);
  eq(join(segs), s);
  T.ok(Date.now() - t0 < 3000, "3초 안");
  var noHit = new Array(50001).join("가나다 ");
  eq(join(X.highlight(noHit)), noHit); eq(X.highlight(noHit).length, 1);
});
test("highlight: 표시 종류", function () {
  eq(marks("기준 중위소득 50% 이하 가구"), ["income:기준 중위소득 50% 이하"]);
  eq(marks("만 19~39세 청년"), ["age:만 19~39세"]);
  eq(marks("만 65세 이상"), ["age:만 65세 이상"]);
  eq(marks("19세~34세"), ["age:19세~34세"]);
  eq(marks("재산 및 자산"), ["asset:재산", "asset:자산"]);
  eq(marks("서울특별시 거주자"), ["region:서울특별시", "region:거주"]);
  eq(marks("2026. 12. 31.까지 신청"), ["period:2026. 12. 31.까지"]);
  eq(marks("6개월 이상"), ["period:6개월 이상"]);
  eq(marks("반드시 제출, 타 사업과 중복 지원 불가, 수급자 제외"), ["must:반드시", "must:중복 지원 불가", "must:제외"]);
  eq(marks("소득인정액이 낮은"), ["income:소득인정액"]);
  eq(marks("아무 조건 없음"), []);
  var segs = X.highlight("거주 소득"); eq(segs, [{ t: "거주", mark: "region" }, { t: " ", mark: null }, { t: "소득", mark: "income" }]);
});
test("docs: 줄바꿈·쉼표·가운뎃점·번호로 나눔, 괄호 안은 안 나눔, 번호·기호 제거, 중복 제거", function () {
  eq(X.docs({}), []); eq(X.docs(null), []); eq(X.docs({ docsText: "   " }), []);
  eq(X.docs({ docsText: "신청서, 주민등록등본(세대원 포함, 3개월 이내)·가족관계증명서\n통장 사본" }),
    ["신청서", "주민등록등본(세대원 포함, 3개월 이내)", "가족관계증명서", "통장 사본"]);
  eq(X.docs({ docsText: "1. 신청서 2. 소득 증빙 서류 3) 통장 사본" }), ["신청서", "소득 증빙 서류", "통장 사본"]);
  eq(X.docs({ docsText: "①신청서②등본 ③ 통장" }), ["신청서", "등본", "통장"]);
  eq(X.docs({ docsText: "- 신청서\n• 등본\n- 신청서" }), ["신청서", "등본"]);
  eq(X.docs({ docsText: "2026. 1. 1. 이후 발급한 등본" }), ["2026. 1. 1. 이후 발급한 등본"]);
  eq(X.docs({ docsText: "가. 신청서\n나. 등본" }), ["신청서", "등본"]);
  var many = []; for (var i = 1; i <= 20; i++) many.push("서류" + i);
  eq(X.docs({ docsText: many.join(",") }).length, 12);
  eq(X.docs({ docsText: ",,·\n\n" }), []);
});

/* ---- glossary ---- */
test("glossary: 24개 이상, 필수 용어 포함, 모양", function () {
  T.ok(G.TERMS.length >= 24, "개수 " + G.TERMS.length);
  var names = G.TERMS.map(function (t) { return t.term; });
  ["중위소득", "기준 중위소득 %", "무주택세대구성원", "세대주", "세대원", "차상위계층", "기초생활수급자", "건강보험료 기준", "재산 기준", "1순위/2순위",
    "특별공급", "일반공급", "청약통장", "예치기준금액", "투기과열지구", "조정대상지역", "분양가상한제", "입주자모집공고", "당첨자 발표", "무주택기간",
    "부양가족", "가점제/추첨제", "소득 구간", "신청 기한"].forEach(function (n) { T.ok(names.indexOf(n) >= 0, n); });
  var keys = {};
  G.TERMS.forEach(function (t) {
    T.ok(!keys[t.key], "key 중복 " + t.key); keys[t.key] = 1;
    T.ok(t.plain && t.check && Array.isArray(t.words) && t.words.length, t.key);
    T.ok(/확인/.test(t.check), "확인할 곳 " + t.key);
  });
});
test("glossary: 숫자·기준값·금지 문구 없음", function () {
  G.TERMS.forEach(function (t) {
    var all = t.plain + " " + (t.example || "") + " " + t.check;
    T.ok(!/[0-9０-９]/.test(all.replace(/[12]순위/g, "")), "숫자 " + t.key + ": " + all);
    T.ok(!/받을 수 있|자격 있음|가능성|확률|원\b|만원/.test(all), "금지 문구 " + t.key);
  });
});
test("glossary.find: 처음 나온 순서·중복 없이·최대 5개, 긴 표기 우선", function () {
  eq(G.find(""), []); eq(G.find(null), []);
  eq(G.find("기준 중위소득 50% 이하인 무주택세대구성원"), ["median_income_pct", "no_house_member"]);
  eq(G.find("중위소득 이하 세대주"), ["median_income", "householder"]);
  eq(G.find("1순위 접수 후 2순위 접수, 특별공급"), ["rank", "special_supply"]);
  eq(G.find("세대주 세대원 차상위 재산 청약통장 예치금 투기과열"), ["householder", "household_member", "near_poor", "asset", "account"]);
  eq(G.find("관계 없는 글"), []);
  T.ok(G.get("deposit").term === "예치기준금액"); eq(G.get("없는키"), null);
});
T.run("text.test.js");
