/* 아주 작은 시험 도구(외부 패키지 없음). 각 *.test.js 가 require 해서 쓴다.
   마지막 줄에 "RESULT <통과>/<전체>" 를 찍고 실패가 있으면 종료 코드 1. */
"use strict";
var assert = require("assert");
var tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }
function eq(a, b, msg) { if (msg === undefined) assert.deepStrictEqual(a, b); else assert.deepStrictEqual(a, b, String(msg)); }
function ok(v, msg) { if (msg === undefined) assert.ok(v); else assert.ok(v, String(msg)); }
function throws(fn, re, msg) {
  var threw = false;
  try { fn(); } catch (e) { threw = true; if (re && !re.test(String(e && e.message))) throw new Error((msg || "") + " 오류 메시지가 다름: " + e.message); }
  if (!threw) throw new Error((msg || "") + " 예외가 나야 함");
}
function run(label) {
  var pass = 0, fail = 0;
  tests.forEach(function (t) {
    try { t.fn(); pass++; }
    catch (e) { fail++; console.log("  FAIL " + t.name + "\n    " + String(e && e.message).split("\n").join("\n    ")); }
  });
  console.log((label || "") + " RESULT " + pass + "/" + (pass + fail));
  if (fail) process.exitCode = 1;
}
module.exports = { test: test, eq: eq, ok: ok, throws: throws, run: run };
