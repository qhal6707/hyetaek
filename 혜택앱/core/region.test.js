"use strict";
var T = require("./_t.js"), R = require("./region.js");
var test = T.test, eq = T.eq;

test("SIDO 17개, 중복 없음", function () {
  eq(R.SIDO.length, 17);
  eq(new Set(R.SIDO).size, 17);
  T.ok(R.SIDO.indexOf("전북특별자치도") >= 0 && R.SIDO.indexOf("강원특별자치도") >= 0);
});
test("서울 변형", function () {
  ["서울", "서울시", "서울특별시", " 서울특별시 ", "서울 강남구", "서울특별시 강남구", "서울특별시강남구"].forEach(function (s) { eq(R.normalizeSido(s), "서울특별시", s); });
});
test("경기·강원·전북 변형", function () {
  eq(R.normalizeSido("경기"), "경기도"); eq(R.normalizeSido("경기도"), "경기도"); eq(R.normalizeSido("경기도 수원시 장안구"), "경기도");
  ["강원", "강원도", "강원특별자치도"].forEach(function (s) { eq(R.normalizeSido(s), "강원특별자치도", s); });
  ["전북", "전라북도", "전북특별자치도", "전북도"].forEach(function (s) { eq(R.normalizeSido(s), "전북특별자치도", s); });
  eq(R.normalizeSido("전남"), "전라남도"); eq(R.normalizeSido("전라남도"), "전라남도");
});
test("세종·제주·광역시", function () {
  ["세종", "세종시", "세종특별자치시"].forEach(function (s) { eq(R.normalizeSido(s), "세종특별자치시", s); });
  ["제주", "제주도", "제주특별자치도"].forEach(function (s) { eq(R.normalizeSido(s), "제주특별자치도", s); });
  eq(R.normalizeSido("부산"), "부산광역시"); eq(R.normalizeSido("대구시"), "대구광역시"); eq(R.normalizeSido("광주"), "광주광역시");
  eq(R.normalizeSido("충북"), "충청북도"); eq(R.normalizeSido("충남"), "충청남도"); eq(R.normalizeSido("경북"), "경상북도"); eq(R.normalizeSido("경남"), "경상남도");
});
test("모르는 값·모호한 값은 null", function () {
  eq(R.normalizeSido("광주시"), null);       // 광주광역시 / 경기도 광주시 모호
  eq(R.normalizeSido(""), null); eq(R.normalizeSido(null), null); eq(R.normalizeSido(123), null);
  eq(R.normalizeSido("강남구"), null); eq(R.normalizeSido("Seoul"), null);
  eq(R.normalizeSido("경기 광주시"), "경기도");
});
test("sidoOfAgency", function () {
  eq(R.sidoOfAgency("경기도 수원시"), "경기도");
  eq(R.sidoOfAgency("서울특별시 강남구"), "서울특별시");
  eq(R.sidoOfAgency("부산광역시교육청"), "부산광역시");
  eq(R.sidoOfAgency("서울시교육청"), "서울특별시");
  eq(R.sidoOfAgency("경기도청"), "경기도");
  eq(R.sidoOfAgency("전라북도 전주시"), "전북특별자치도");
  eq(R.sidoOfAgency("보건복지부"), null);
  eq(R.sidoOfAgency("서울지방고용노동청"), null);
  eq(R.sidoOfAgency("국토교통부"), null);
  eq(R.sidoOfAgency(""), null); eq(R.sidoOfAgency(null), null);
});
test("sameSigungu", function () {
  eq(R.sameSigungu("수원시", "수원시"), true);
  eq(R.sameSigungu("수원시", "수원시 장안구"), true);
  eq(R.sameSigungu("수원시 장안구", "수원시"), null);
  eq(R.sameSigungu("수원시", "용인시"), false);
  eq(R.sameSigungu(null, "수원시"), null);
});
test("isCapital", function () {
  eq(R.isCapital("서울"), true); eq(R.isCapital("인천"), true); eq(R.isCapital("경기도"), true);
  eq(R.isCapital("부산"), false); eq(R.isCapital(null), false);
});
test("통합 시도: 전남광주통합특별시(2026-12-18 실제 자료 이름)", function () {
  eq(R.normalizeSido("전남광주통합특별시"), "전남광주통합특별시");
  eq(R.normalizeSido("전남광주통합특별시 광양시 중동"), "전남광주통합특별시");
  eq(R.sidoOfAgency("전남광주통합특별시 영암군"), "전남광주통합특별시");
  eq(R.sidoOfAgency("전남광주통합특별시교육청"), "전남광주통합특별시");
  eq(R.sidoOfAgency("전남광주통합특별시경제진흥상생일자리재단"), "전남광주통합특별시");
  eq(R.normalizeSido("전남"), "전라남도"); eq(R.normalizeSido("광주"), "광주광역시"); eq(R.normalizeSido("광주시"), null);
  eq(R.SIDO.indexOf("전남광주통합특별시"), -1);   // 고르는 목록은 옛 이름 유지(청약홈·예치금 표가 옛 이름)
  eq(R.sameSido("전남광주통합특별시", "광주광역시"), true);
  eq(R.sameSido("전라남도", "전남광주통합특별시"), true);
  eq(R.sameSido("광주광역시", "전라남도"), false);
  eq(R.sameSido("전남광주통합특별시", "서울"), false);
  eq(R.sameSido("서울", "서울특별시"), true);
  eq(R.sameSido(null, "서울"), false);
});
T.run("region.test.js");
