"use strict";
var T = require("./_t.js"), W = require("./worth.js"), M = require("./match.js"), P = require("./profile.js");
var test = T.test, eq = T.eq, TODAY = "2026-12-29";
function am(t, name) { return W.amount({ name: name || "지원", contentText: t }); }
function pe(d) { var r = W.period({ deadline: d }, TODAY); return r && r.text + (r.closed ? "!" : ""); }
test("금액: 원문 글자 그대로, 여러 개면 more", function () {
  eq(am("ㅇ (지원내용) 월 최대 20만원 임차료 지원(최대 24개월)"), { text: "월 최대 20만원", more: false });
  eq(am("ㆍ 단독가구 최대 165만 원\nㆍ 홑벌이 가구 최대 285만 원"), { text: "최대 165만원", more: true });
  eq(am("○ 매달 25일에 대상 아동 1인당 10만원이 지급"), { text: "1인당 10만원", more: false });
  eq(am("1일 2만 5천원 지급").text, "1일 2만 5천원");
  eq(am("5년간 300~500만원 한도").text, "300~500만원");
});
test("금액: 조건·예산·본인부담 금액은 꺼내지 않는다", function () {
  ["총급여 7,500만원 이하", "ㅇ (총사업비) 2,900억원", "- 본인부담금 5만원", "소득 200만원 미만 가구", "지원대상: 월세 60만원 이하 거주", "대출한도 2억원", "무료 상담", "납입한도 : 월 최대 50만원(자유적립식)", "우수 공연을 1만원으로 관람할 수 있도록 지원", ""].forEach(function (t) { eq(am(t), null); });
  eq(am("사망 시 2,500만원", "구민안전보험"), null);
  eq(W.amount(null), null);
});
test("기간: 지난 접수·신청 불필요·접수처마다 다름", function () {
  eq(pe({ type: "date", start: "2025-06-11", end: null, raw: "2025.6.11.(수) 10:00 ~ 6. 24.(화)18:00" }), "지난번 접수 2025년 6월!");
  eq(pe({ type: "date", start: "2026-04-01", end: null, raw: "2026.4.1.~.4.14. / 하반기 8월중 예정" }), "지난번 접수 2026년 4월!");
  eq(pe({ type: "date", start: "2026-12-01", end: null, raw: "2026.12.1. ~ 1.31." }), null);
  eq(pe({ type: "date", start: "2026-03-01", end: null, raw: "2026.3.1.부터" }), "2026년 3월부터 접수");
  eq(pe({ type: "unknown", raw: "2026년 상반기" }), "지난번 접수 2026년 상반기!");
  eq(pe({ type: "unknown", raw: "신청 불필요" }), "따로 신청하지 않아요");
  eq(pe({ type: "unknown", raw: "접수기관 별 상이" }), "기간은 접수처마다 달라요");
  eq(pe({ type: "unknown", raw: "매년 1월" }), "신청 매년 1월");
  eq(pe({ type: "unknown", raw: "" }), "기간은 기관에 확인");
  eq(pe({ type: "always" }), null); eq(pe({ type: "date", start: null, end: "2027-01-01" }), null);
});
function B(o) { return Object.assign({ id: o.id, name: o.id, agency: "", region: {}, tags: {}, deadline: { type: "always" }, textRestrictions: [] }, o); }
test("순서: big 먼저, 저소득용은 소득이 낮다고 고른 사람에게만, 지난 접수는 한 단계 뒤로", function () {
  var bs = [B({ id: "ㄱ" }), B({ id: "ㄴ", big: 3, bigLow: true }), B({ id: "ㄷ", big: 3 }), B({ id: "ㄹ", big: 3, deadline: { type: "unknown", raw: "2026년 상반기" } })];
  function ids(band) { return M.match(Object.assign(P.defaultProfile(), { incomeBand: band }), bs, TODAY).map(function (r) { return r.benefit.id; }).join(""); }
  eq(ids("unknown"), "ㄷㄹㄱㄴ"); eq(ids("b50"), "ㄴㄷㄹㄱ");
});
test("순서: 돈으로 받는 것 먼저, 그 안에서 30일 안에 끝나는 것 먼저, 지난 접수는 돈이어도 뒤", function () {
  function dl(end, start) { return { type: "date", start: start || null, end: end }; }
  var bs = [B({ id: "훈련", big: 3 }), B({ id: "월세", big: 3, cash: true }), B({ id: "월세급", big: 3, cash: true, deadline: dl("2027-01-10") }), B({ id: "작은돈급", cash: true, deadline: dl("2027-01-05") }),
    B({ id: "작은돈", cash: true }), B({ id: "지난돈", big: 3, cash: true, deadline: { type: "unknown", raw: "2026년 상반기" } }), B({ id: "아직", cash: true, deadline: dl("2027-01-20", "2027-01-10") })];
  eq(M.match(P.defaultProfile(), bs, TODAY).filter(function (r) { return r.pri > 0; }).map(function (r) { return r.benefit.id; }), ["월세급", "월세", "작은돈급", "훈련", "지난돈"]);
  eq(pe({ type: "unknown", raw: "신청 시작 전(공고 전)" }), "신청 시작 전");
});
test("먼저 볼 것: 큰 것부터 n개, 모자라면 해당될 수 있어요로, 특정인용 제외", function () {
  var r = [{ pri: 3, level: "check" }, { pri: 2, level: "check", special: true }, { pri: 0, level: "check" }, { pri: 0, level: "maybe" }, { pri: 0, level: "maybe" }];
  eq(W.first(r, 2), [r[0], r[3]]); eq(W.first([], 3), []);
});
T.run("worth.test.js");
