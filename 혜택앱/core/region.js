/* Core.region — 시도 이름 표준화. 표준 이름은 2026년 현재 행정구역 명칭(전북특별자치도·강원특별자치도 반영).
   "광주시"처럼 광주광역시인지 경기도 광주시인지 모르는 말은 추정하지 않고 null. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.region = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var SIDO = ["서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시",
    "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"];
  var CAPITAL = ["서울특별시", "인천광역시", "경기도"];   // 수도권
  /* 통합된 시도: 혜택 자료(정부24·지자체 복지)는 새 이름을 쓰고, 청약홈·예치금 표는 아직 옛 이름(광주광역시·전라남도)을 쓴다.
     그래서 고르는 목록(SIDO)은 옛 이름 그대로 두고, 새 이름은 옛 이름 어느 쪽과도 '같은 곳'으로 본다(sameSido). 2026-12-18 실제 자료로 확인. */
  var MERGED = { "전남광주통합특별시": ["광주광역시", "전라남도"] };
  var MERGED_ALIAS = { "전남광주통합특별시": "전남광주통합특별시", "전남광주특별시": "전남광주통합특별시", "전남광주": "전남광주통합특별시" };
  var MERGED_PREFIXES = Object.keys(MERGED_ALIAS).sort(function (a, b) { return b.length - a.length; });

  /* 줄임말·옛 이름 → 표준 이름 */
  var ALIAS = {
    "서울": 0, "서울시": 0, "서울특별시": 0,
    "부산": 1, "부산시": 1, "부산광역시": 1,
    "대구": 2, "대구시": 2, "대구광역시": 2,
    "인천": 3, "인천시": 3, "인천광역시": 3,
    "광주": 4, "광주광역시": 4,
    "대전": 5, "대전시": 5, "대전광역시": 5,
    "울산": 6, "울산시": 6, "울산광역시": 6,
    "세종": 7, "세종시": 7, "세종특별자치시": 7,
    "경기": 8, "경기도": 8,
    "강원": 9, "강원도": 9, "강원특별자치도": 9,
    "충북": 10, "충청북도": 10,
    "충남": 11, "충청남도": 11,
    "전북": 12, "전라북도": 12, "전북특별자치도": 12, "전북도": 12,
    "전남": 13, "전라남도": 13,
    "경북": 14, "경상북도": 14,
    "경남": 15, "경상남도": 15,
    "제주": 16, "제주도": 16, "제주특별자치도": 16
  };
  /* 띄어쓰기 없이 붙은 글(예 "부산광역시교육청")에서 앞부분으로 찾을 때 쓸 긴 이름(3글자 이상, 길이순).
     "광주시"는 모호하므로 넣지 않는다. */
  var PREFIXES = Object.keys(ALIAS).filter(function (k) { return k.length >= 3; })
    .sort(function (a, b) { return b.length - a.length; });

  var TAIL = /^(교육청|청|의회|교육지원청|사회서비스원|복지재단|.*공사|.*공단|.*재단|.*센터)$/;

  function clean(text) { return typeof text === "string" ? text.replace(/[\s ]+/g, " ").trim() : ""; }

  function lookup(token) {
    if (Object.prototype.hasOwnProperty.call(ALIAS, token)) return SIDO[ALIAS[token]];
    return Object.prototype.hasOwnProperty.call(MERGED_ALIAS, token) ? MERGED_ALIAS[token] : null;
  }
  /* 붙여 쓴 통합 시도 이름("전남광주통합특별시교육청") → [표준 이름, 나머지] */
  function mergedPrefix(first) {
    for (var i = 0; i < MERGED_PREFIXES.length; i++) if (first.indexOf(MERGED_PREFIXES[i]) === 0) return [MERGED_ALIAS[MERGED_PREFIXES[i]], first.slice(MERGED_PREFIXES[i].length)];
    return null;
  }

  /* "서울" "서울시" "서울특별시" "서울 강남구" "서울특별시강남구" → "서울특별시". 모르면 null */
  function normalizeSido(text) {
    var s = clean(text);
    if (!s) return null;
    var first = s.split(" ")[0];
    var hit = lookup(first);
    if (hit) return hit;
    var m = mergedPrefix(first);
    if (m) return m[0];
    for (var i = 0; i < PREFIXES.length; i++) if (first.indexOf(PREFIXES[i]) === 0) return SIDO[ALIAS[PREFIXES[i]]];
    return null;
  }

  /* 소관기관명에서 시도 추정. "경기도 수원시" → "경기도", "보건복지부" → null.
     중앙부처 이름 안에 지명이 섞인 경우(예 "서울지방고용노동청")도 있으므로 첫 낱말 기준으로만 판단한다. */
  function sidoOfAgency(agencyName) {
    var s = clean(agencyName);
    if (!s) return null;
    var first = s.split(" ")[0];
    var hit = lookup(first);
    if (hit) return hit;
    var m = mergedPrefix(first);
    if (m && (m[1] === "" || TAIL.test(m[1]))) return m[0];
    for (var i = 0; i < PREFIXES.length; i++) {
      var p = PREFIXES[i];
      if (first.indexOf(p) === 0) {
        var rest = first.slice(p.length);
        /* "서울시교육청"은 서울, "서울지방고용노동청"은 접두가 "서울"(2글자)이라 여기 안 옴 */
        if (rest === "" || TAIL.test(rest)) return SIDO[ALIAS[p]];
      }
    }
    return null;
  }

  /* 시군구 이름 정리: 공백 정리만(이름 바꾸기는 하지 않음) */
  function normalizeSigungu(text) { var s = clean(text); return s || null; }

  /* 혜택의 시군구(benefitSgg)에 사용자의 시군구(userSgg)가 들어가는지.
     true: 같음 또는 사용자가 더 자세함("수원시 장안구" ⊂ "수원시"), false: 다름, null: 판단 못 함(혜택이 더 자세함) */
  function sameSigungu(benefitSgg, userSgg) {
    var a = (normalizeSigungu(benefitSgg) || "").replace(/ /g, ""), b = (normalizeSigungu(userSgg) || "").replace(/ /g, "");
    if (!a || !b) return null;
    if (a === b) return true;
    if (b.indexOf(a) === 0) return true;
    if (a.indexOf(b) === 0) return null;
    return false;
  }

  function isCapital(sido) { return CAPITAL.indexOf(normalizeSido(sido)) >= 0; }

  /* 같은 곳인지: 표준 이름이 같거나, 한쪽이 통합 시도이고 다른 쪽이 그 안의 옛 시도. 모르면 false */
  function sameSido(a, b) {
    var x = normalizeSido(a), y = normalizeSido(b);
    if (!x || !y) return false;
    if (x === y) return true;
    return (MERGED[x] || []).indexOf(y) >= 0 || (MERGED[y] || []).indexOf(x) >= 0;
  }

  return { SIDO: SIDO.slice(), CAPITAL: CAPITAL.slice(), normalizeSido: normalizeSido, sidoOfAgency: sidoOfAgency,
    normalizeSigungu: normalizeSigungu, sameSigungu: sameSigungu, isCapital: isCapital, sameSido: sameSido };
});
