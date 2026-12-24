"use strict";
var T = require("./_t.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;

function memStore(init) {
  var m = Object.assign({}, init || {});
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; },
    key: function (i) { return Object.keys(m)[i] || null; },
    get length() { return Object.keys(m).length; },
    _m: m
  };
}

test("defaultProfile 모양", function () {
  var p = P.defaultProfile();
  eq(p.v, 2); eq(p.label, "나"); eq(p.track, {}); eq(p.birth, null);   // v2(SPEC_v2 B)로 갱신 eq(p.incomeBand, "unknown");
  eq(p.settings, { notifyHour: 9, quietHours: true, leadDays: [7, 1, 0] });
  eq(p.apply.wantSido, []); eq(p.apply.householder, null); eq(p.saved, []);
  T.ok(P.defaultProfile() !== P.defaultProfile(), "매번 새 객체");
});
test("load: 비었거나 깨진 저장소면 기본값", function () {
  eq(P.load(memStore()), P.defaultProfile());
  eq(P.load(memStore({ "hk.v1.profile": "{깨짐" })), P.defaultProfile());
  eq(P.load(null), P.defaultProfile());
  eq(P.load({ getItem: function () { throw new Error("막힘"); } }), P.defaultProfile());
});
test("save → load 왕복, 키 이름·updatedAt", function () {
  var s = memStore(), p = P.defaultProfile();
  p.birth = "1992-03-04"; p.sido = "경기"; p.household = ["single", "single", "모름"];
  var saved = P.save(p, s, "2026-12-09T00:00:00Z");
  eq(saved.sido, "경기도"); eq(saved.household, ["single"]); eq(saved.updatedAt, "2026-12-09T00:00:00Z");
  T.ok(s.getItem("hk.v1.profiles")); eq(s.getItem("hk.v1.profile"), null);   // v2: 묶음 키에 저장
  eq(P.load(s), saved);
});
test("save: 시각을 안 주면 UI 시계로", function () {
  var s = memStore(); T.ok(/Z$/.test(P.save(P.defaultProfile(), s).updatedAt));
});
test("load: 일부만 있는 옛 데이터는 기본값으로 채움, 틀린 값은 버림", function () {
  var s = memStore({ "hk.v1.profile": JSON.stringify({ v: 1, birth: "1990-13-01", gender: "X", settings: { notifyHour: 30 }, apply: { dependents: -1 } }) });
  var p = P.load(s);
  eq(p.birth, null); eq(p.gender, null); eq(p.settings.notifyHour, 9); eq(p.apply.dependents, 0); eq(p.settings.quietHours, true);
});
test("clear: hk.v1.* 만 지움", function () {
  var s = memStore({ "hk.v1.profile": "{}", "hk.v1.cache": "x", "other": "keep" });
  eq(P.clear(s), 2);
  eq(Object.keys(s._m), ["other"]);
  var s2 = { removed: [], removeItem: function (k) { this.removed.push(k); } };   // 키 목록 없는 저장소
  P.clear(s2); eq(s2.removed, ["hk.v1.profile", "hk.v1.profiles", "hk.v1.ui", "hk.v1.checks", "hk.v1.onboarded"]);   // v2: 알려진 키 전부
});
test("exportJson → importJson 왕복", function () {
  var p = P.defaultProfile();
  p.birth = "2000-02-29"; p.gender = "F"; p.sido = "서울특별시"; p.sigungu = "마포구"; p.incomeBand = "b100";
  p.status = ["youth", "worker"]; p.apply.wantSido = ["서울", "경기도"]; p.apply.householder = true; p.apply.housesOwned = 0;
  p.settings.leadDays = [0, 7, 3]; p.saved = ["gov24:1"];
  var back = P.importJson(P.exportJson(p));
  eq(back.apply.wantSido, ["서울특별시", "경기도"]); eq(back.settings.leadDays, [7, 3, 0]); eq(back.status, ["youth", "worker"]);
  eq(back.birth, "2000-02-29"); eq(back.saved, ["gov24:1"]);
});
test("importJson: 한글 오류 메시지", function () {
  T.throws(function () { P.importJson(""); }, /비어 있어요/);
  T.throws(function () { P.importJson("not json"); }, /JSON 형식이 아니에요/);
  T.throws(function () { P.importJson("[1,2]"); }, /프로필 형식이 아니에요/);
  T.throws(function () { P.importJson("{}"); }, /이 앱의 백업 파일이 아니에요/);
  T.throws(function () { P.importJson('{"v":3}'); }, /지원하지 않는 백업 버전/);   // v2 는 이제 정상 버전
  T.throws(function () { P.importJson('{"v":1,"birth":"1990-02-30"}'); }, /'birth'/);
  T.throws(function () { P.importJson('{"v":1,"gender":"남"}'); }, /'gender'/);
  T.throws(function () { P.importJson('{"v":1,"sido":"화성"}'); }, /'sido'/);
  T.throws(function () { P.importJson('{"v":1,"incomeBand":"b300"}'); }, /'incomeBand'/);
  T.throws(function () { P.importJson('{"v":1,"household":["rich"]}'); }, /'household'/);
  T.throws(function () { P.importJson('{"v":1,"household":"single"}'); }, /'household'/);
  T.throws(function () { P.importJson('{"v":1,"apply":{"dependents":2.5}}'); }, /'apply.dependents'/);
  T.throws(function () { P.importJson('{"v":1,"apply":{"householder":"yes"}}'); }, /'apply.householder'/);
  T.throws(function () { P.importJson('{"v":1,"apply":[]}'); }, /'apply'/);
  T.throws(function () { P.importJson('{"v":1,"settings":{"leadDays":[1,-3]}}'); }, /'settings.leadDays'/);
  T.throws(function () { P.importJson('{"v":1,"settings":{"leadDays":7}}'); }, /'settings.leadDays'/);
  T.throws(function () { P.importJson('{"v":1,"saved":[1]}'); }, /'saved'/);
});
test("importJson: 최소 백업은 기본값으로 채움", function () {
  var p = P.importJson('{"v":1}');
  eq(p.incomeBand, "unknown"); eq(p.settings.leadDays, [7, 1, 0]);
});
test("ageOn 은 날짜 모듈과 같음", function () { eq(P.ageOn("1992-12-10", "2026-12-09"), 33); });
T.run("profile.test.js");
