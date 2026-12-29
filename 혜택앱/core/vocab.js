/* Core.vocab — 조건 태그 어휘와 화면에 보일 짧은 한글 이름. UI·match·profile 이 같은 표를 쓴다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.vocab = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var INCOME = { b50: "중위소득 50% 이하", b75: "중위소득 51~75%", b100: "중위소득 76~100%", b200: "중위소득 101~200%", b200p: "중위소득 200% 초과" };
  var INCOME_BANDS = ["b50", "b75", "b100", "b200", "b200p"];
  var HOUSEHOLD = { child: "아이 키우는 집", single: "1인 가구", single_parent: "한부모 가구", grandparent: "조손 가구", multi_child: "다자녀 가구",
    multicultural: "다문화 가구", no_house: "무주택 세대", newcomer: "신규 전입" };
  var STATUS = { pregnant: "임신 중", birth: "출산·입양", infertility: "난임", disabled: "장애인", veteran: "국가보훈대상자",
    worker: "근로자", jobseeker: "구직자", founder: "창업(예정)자", student: "학생", farmer: "농어업인", illness: "질병·질환",
    senior: "어르신", youth: "청년" };
  var GENDER = { M: "남성", F: "여성" };
  var SOURCES = { gov24: "공공서비스(혜택) 정보", welfare_central: "중앙부처 복지서비스", welfare_local: "지자체 복지서비스",
    scholar: "학자금 지원 정보", youth: "청년정책", notice: "앱에서 정리한 정부 발표" };
  /* 신청 진행 상태(v2). 순서 = 진행 순서, skip 은 '관심 없어요'(목록에서 숨김) */
  var TRACK = { interested: "관심 있어요", preparing: "준비하는 중", applied: "신청했어요", waiting: "결과 기다려요", done: "끝났어요", skip: "관심 없어요" };
  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  return { INCOME: INCOME, INCOME_BANDS: INCOME_BANDS, HOUSEHOLD: HOUSEHOLD, STATUS: STATUS, GENDER: GENDER, SOURCES: SOURCES,
    HOUSEHOLD_KEYS: Object.keys(HOUSEHOLD), STATUS_KEYS: Object.keys(STATUS), SOURCE_KEYS: Object.keys(SOURCES),
    TRACK: TRACK, TRACK_STATES: Object.keys(TRACK), has: has };
});
