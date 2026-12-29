"use strict";
var T = require("./_t.js"), V = require("./vocab.js");
var test = T.test, eq = T.eq;

test("SPEC 1 어휘와 같음", function () {
  eq(V.INCOME_BANDS, ["b50", "b75", "b100", "b200", "b200p"]);
  eq(V.HOUSEHOLD_KEYS, ["child", "single", "single_parent", "grandparent", "multi_child", "multicultural", "no_house", "newcomer"]);
  eq(V.STATUS_KEYS, ["pregnant", "birth", "infertility", "disabled", "veteran", "worker", "jobseeker", "founder", "student", "farmer", "illness", "senior", "youth"]);
  eq(V.SOURCE_KEYS, ["gov24", "welfare_central", "welfare_local", "scholar", "youth", "notice"]);
});
test("이름표는 모두 짧은 한글, 이모지·영문 대문자 없음", function () {
  [V.INCOME, V.HOUSEHOLD, V.STATUS, V.GENDER, V.SOURCES].forEach(function (o) {
    Object.keys(o).forEach(function (k) { var s = o[k]; T.ok(/[가-힣]/.test(s) && s.length <= 14 && !/[A-Z]{2,}/.test(s), s); });
  });
});
T.run("vocab.test.js");
