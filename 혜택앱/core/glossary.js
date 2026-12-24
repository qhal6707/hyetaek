/* Core.glossary — 어려운 행정·청약 용어의 쉬운 풀이.
   원칙(SPEC_v2 C-4): 법적 정의를 단정하지 않는다. 숫자·기준값(금액·%·기간)은 쓰지 않는다. 항상 정확한 기준을 볼 곳(check)을 함께 준다.
   TERMS: [{key, term, plain, example?, check, words}] — words 는 원문에서 찾을 때 쓰는 표기(find 용). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.glossary = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var AGENCY = "정확한 기준은 소관 기관 안내에서 확인하세요.";
  var NOTICE = "정확한 기준은 입주자모집공고문에서 확인하세요.";
  var TERMS = [
    { key: "median_income", term: "중위소득", words: ["중위소득"],
      plain: "우리나라 가구를 소득 순서로 줄 세웠을 때 한가운데에 있는 가구의 소득이에요. 많은 복지 혜택이 이 값을 기준으로 대상을 정해요.",
      check: "해마다 정해지는 금액은 보건복지부 고시와 소관 기관 안내에서 확인하세요." },
    { key: "median_income_pct", term: "기준 중위소득 %", words: ["기준 중위소득", "기준중위소득"],
      plain: "우리 가구 소득이 기준 중위소득의 몇 퍼센트쯤인지를 말해요. '○○% 이하'라면 그 비율로 계산한 금액보다 소득이 적어야 한다는 뜻이에요.",
      example: "가구원 수가 많을수록 기준 금액도 커져요.",
      check: "가구원 수별 금액과 소득 계산 방법은 소관 기관 안내에서 확인하세요." },
    { key: "no_house_member", term: "무주택세대구성원", words: ["무주택세대구성원", "무주택 세대구성원", "무주택세대"],
      plain: "세대에 속한 사람 모두가 집을 가지고 있지 않은 세대의 구성원이에요. 누구까지 세대에 넣는지는 제도마다 달라요.",
      check: NOTICE },
    { key: "householder", term: "세대주", words: ["세대주"],
      plain: "주민등록에서 한 세대를 대표하는 사람이에요. 주민등록표 등본에 '세대주'로 표시돼요.",
      check: "필요한 경우 주민센터나 정부 민원 서비스에서 등본으로 확인하세요." },
    { key: "household_member", term: "세대원", words: ["세대원"],
      plain: "세대주와 같은 세대로 주민등록에 올라 있는 사람이에요. 제도에 따라 따로 사는 가족도 세대원으로 볼 수 있어요.",
      check: AGENCY },
    { key: "near_poor", term: "차상위계층", words: ["차상위계층", "차상위"],
      plain: "기초생활수급자는 아니지만 소득이 낮아 생활이 어려운 가구를 가리키는 말이에요. 해당되는지는 신청을 받은 행정기관이 확인해요.",
      check: "주민센터나 소관 기관에 문의해 확인하세요." },
    { key: "basic_recipient", term: "기초생활수급자", words: ["기초생활수급자", "기초생활수급", "수급자"],
      plain: "생활이 어려운 가구가 생계·의료·주거·교육 같은 급여를 받도록 정해진 사람이에요.",
      check: "주민센터나 소관 기관에 문의해 확인하세요." },
    { key: "health_insurance", term: "건강보험료 기준", words: ["건강보험료"],
      plain: "소득을 일일이 계산하기 어려울 때, 내고 있는 건강보험료 금액으로 소득 수준을 판단하는 방법이에요. 직장가입자와 지역가입자 기준이 다를 수 있어요.",
      example: "이 앱은 건강보험료를 소득 구간으로 바꿔 계산하지 않아요.",
      check: AGENCY },
    { key: "asset", term: "재산 기준", words: ["재산 기준", "재산기준", "재산"],
      plain: "집·땅·자동차·예금처럼 가진 재산의 값이 정해진 금액을 넘지 않아야 한다는 조건이에요. 무엇을 재산에 넣는지는 제도마다 달라요.",
      check: AGENCY },
    { key: "rank", term: "1순위/2순위", words: ["1순위", "2순위"],
      plain: "청약을 넣을 수 있는 차례예요. 1순위 요건(통장 가입 기간 등)을 채운 사람이 먼저 접수하고, 물량이 남으면 2순위가 접수해요.",
      check: NOTICE },
    { key: "special_supply", term: "특별공급", words: ["특별공급", "특공"],
      plain: "신혼부부·다자녀·생애최초처럼 정책적으로 배려가 필요한 사람에게 일반 청약과 따로 일부 물량을 공급하는 제도예요.",
      check: NOTICE },
    { key: "general_supply", term: "일반공급", words: ["일반공급"],
      plain: "특별공급을 뺀 나머지 물량을 순위에 따라 일반 신청자에게 공급하는 방식이에요.",
      check: NOTICE },
    { key: "account", term: "청약통장", words: ["청약통장", "주택청약종합저축", "청약저축"],
      plain: "아파트 청약을 하려면 필요한 저축 통장이에요. 가입 기간과 넣은 돈이 청약 자격과 점수에 쓰여요.",
      check: "가입 기간·납입 인정 기준은 공고문과 가입한 은행에서 확인하세요." },
    { key: "deposit", term: "예치기준금액", words: ["예치기준금액", "예치금"],
      plain: "민영주택 청약을 넣을 때 청약통장에 들어 있어야 하는 최소 금액이에요. 사는 지역과 집 크기에 따라 달라요.",
      check: NOTICE },
    { key: "speculative", term: "투기과열지구", words: ["투기과열지구", "투기과열"],
      plain: "집값이 크게 오를 우려가 있어 정부가 지정한 지역이에요. 지정되면 청약 자격 등에 더 엄격한 조건이 붙을 수 있어요.",
      check: NOTICE },
    { key: "adjust", term: "조정대상지역", words: ["조정대상지역", "조정대상"],
      plain: "주택 시장이 과열될 우려가 있어 정부가 지정한 지역이에요. 지정되면 청약·대출·세금 등에 조건이 더 붙을 수 있어요.",
      check: NOTICE },
    { key: "price_cap", term: "분양가상한제", words: ["분양가상한제", "분양가 상한제"],
      plain: "새 아파트 분양 가격이 정해진 기준을 넘지 못하게 하는 제도예요. 적용 단지에는 되팔기 제한 같은 조건이 붙을 수 있어요.",
      check: NOTICE },
    { key: "notice", term: "입주자모집공고", words: ["입주자모집공고", "입주자 모집공고", "모집공고"],
      plain: "아파트 청약의 조건과 일정을 모두 적은 공식 문서예요. 이 앱의 내용보다 항상 공고문이 우선이에요.",
      check: "공고문은 사업 주체 홈페이지나 공식 청약 사이트에서 확인하세요." },
    { key: "winner", term: "당첨자 발표", words: ["당첨자 발표", "당첨자발표"],
      plain: "청약 결과 누가 당첨됐는지 알려 주는 날이에요. 발표 뒤에는 서류 제출과 계약 일정이 이어져요.",
      check: NOTICE },
    { key: "no_house_period", term: "무주택기간", words: ["무주택기간", "무주택 기간"],
      plain: "집을 가지지 않은 기간이에요. 청약 가점을 셀 때 쓰이고, 언제부터 세는지는 나이·결혼 여부 등에 따라 달라요.",
      check: NOTICE },
    { key: "dependents", term: "부양가족", words: ["부양가족"],
      plain: "청약 가점에서 내가 부양한다고 인정되는 가족이에요. 누구를 넣을 수 있는지는 함께 사는 기간 등 조건이 있어요.",
      check: NOTICE },
    { key: "point_lottery", term: "가점제/추첨제", words: ["가점제", "추첨제"],
      plain: "가점제는 무주택기간·부양가족·통장 가입기간 점수가 높은 순으로, 추첨제는 추첨으로 당첨자를 고르는 방식이에요. 한 단지에서 두 방식을 섞기도 해요.",
      check: NOTICE },
    { key: "income_band", term: "소득 구간", words: ["소득 구간", "소득구간"],
      plain: "이 앱에서 소득 수준을 기준 중위소득 대비 비율 범위로 나눈 칸이에요. 직접 고르며, 건강보험료로 바꿔 계산하지 않아요.",
      check: "실제 소득 계산은 소관 기관이 해요. 정확한 기준은 소관 기관 안내에서 확인하세요." },
    { key: "deadline", term: "신청 기한", words: ["신청 기한", "신청기한", "신청 기간", "신청기간"],
      plain: "혜택을 신청할 수 있는 기간이에요. '상시'는 기한 없이 언제나, '예산 소진 시'는 예산이 다 쓰이면 일찍 끝날 수 있다는 뜻이에요.",
      check: AGENCY },
    { key: "first_home", term: "생애최초", words: ["생애최초", "생애 최초"],
      plain: "지금까지 집을 가져 본 적이 없는 사람을 위한 특별공급 유형이에요. 세대원 조건 등이 함께 붙어요.",
      check: NOTICE },
    { key: "resale_limit", term: "전매제한", words: ["전매제한", "전매 제한"],
      plain: "당첨된 집(분양권)을 정해진 기간 동안 다른 사람에게 팔 수 없게 하는 제한이에요.",
      check: NOTICE },
    { key: "rewin_limit", term: "재당첨 제한", words: ["재당첨 제한", "재당첨제한", "재당첨"],
      plain: "청약에 당첨된 뒤 정해진 기간 동안 다른 청약에 당첨될 수 없게 하는 제한이에요. 기간은 지역과 주택에 따라 달라요.",
      check: NOTICE },
    { key: "agency", term: "소관기관", words: ["소관기관", "소관 기관"],
      plain: "그 혜택을 맡아 운영하는 기관이에요. 자격 판단과 신청 접수를 여기서 해요.",
      check: "문의할 곳은 혜택 상세의 소관 기관 연락처로 확인하세요." },
    { key: "criteria", term: "선정기준", words: ["선정기준", "선정 기준"],
      plain: "신청한 사람 가운데 누구를 지원할지 정하는 조건이에요. 지원대상보다 더 자세한 조건이 적혀 있는 경우가 많아요.",
      check: AGENCY }
  ];
  var MAX_FIND = 5;

  // 긴 표기부터 찾아서, 이미 잡힌 자리와 겹치면 짧은 표기는 버린다("기준 중위소득" 안의 "중위소득")
  var WORDS = [];
  TERMS.forEach(function (t) { t.words.forEach(function (w) { WORDS.push({ w: w, key: t.key }); }); });
  WORDS.sort(function (a, b) { return b.w.length - a.w.length || (a.w < b.w ? -1 : a.w > b.w ? 1 : 0); });

  /* 텍스트에 나오는 용어 key 목록(처음 나온 순서, 중복 없이, 최대 5개) */
  function find(text) {
    var s = typeof text === "string" ? text : "";
    if (!s) return [];
    var taken = [], hits = [];
    WORDS.forEach(function (x) {
      var from = 0, i;
      while ((i = s.indexOf(x.w, from)) >= 0) {
        var end = i + x.w.length, clash = false;
        for (var k = 0; k < taken.length; k++) if (i < taken[k][1] && end > taken[k][0]) { clash = true; break; }
        if (!clash) { taken.push([i, end]); hits.push({ at: i, key: x.key }); }
        from = i + 1;
      }
    });
    hits.sort(function (a, b) { return a.at - b.at; });
    var out = [];
    hits.forEach(function (h) { if (out.indexOf(h.key) < 0) out.push(h.key); });
    return out.slice(0, MAX_FIND);
  }
  function get(key) { for (var i = 0; i < TERMS.length; i++) if (TERMS[i].key === key) return TERMS[i]; return null; }

  return { TERMS: TERMS, find: find, get: get, MAX_FIND: MAX_FIND };
});
