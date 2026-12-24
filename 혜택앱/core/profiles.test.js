"use strict";
/* v2 프로필: 마이그레이션(v1 → v2, 단일 키 → 묶음), 가족 프로필(최대 5명), track 정리, 화면 설정(Core.ui) */
var T = require("./_t.js"), P = require("./profile.js"), U = require("./ui.js");
var test = T.test, eq = T.eq, PS = P.profiles;
var TODAY = "2026-12-09", STAMP = "2026-12-09T00:00:00Z";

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
var V1 = { v: 1, birth: "1990-05-05", gender: "F", sido: "경기", incomeBand: "b100", saved: ["gov24:1"], settings: { notifyHour: 10 }, updatedAt: "x" };

test("마이그레이션: v1 단일 키 → hk.v1.profiles 의 p1, 옛 키 삭제, 값 보존", function () {
  var s = memStore({ "hk.v1.profile": JSON.stringify(V1), "hk.v1.onboarded": "1" });
  var p = P.load(s);
  eq(p.v, 2); eq(p.label, "나"); eq(p.track, {}); eq(p.birth, "1990-05-05"); eq(p.sido, "경기도"); eq(p.saved, ["gov24:1"]); eq(p.settings.notifyHour, 10);
  eq(s.getItem("hk.v1.profile"), null);
  var st = JSON.parse(s.getItem("hk.v1.profiles"));
  eq(st.active, "p1"); eq(st.order, ["p1"]); eq(st.items.p1.birth, "1990-05-05");
  eq(s.getItem("hk.v1.onboarded"), "1");   // 다른 키는 그대로
  eq(P.load(s), p);                         // 두 번째 읽기도 같음
});
test("마이그레이션: 깨진 v1 값이면 기본 프로필로 이관", function () {
  var s = memStore({ "hk.v1.profile": "{깨짐" });
  eq(P.load(s), P.defaultProfile());
  eq(s.getItem("hk.v1.profile"), null); T.ok(s.getItem("hk.v1.profiles"));
});
test("마이그레이션: 쓰기가 막힌 저장소면 옛 키를 지우지 않고 읽기만", function () {
  var m = { "hk.v1.profile": JSON.stringify(V1) }, removed = [];
  var s = { getItem: function (k) { return m[k] || null; }, setItem: function () { throw new Error("가득 참"); }, removeItem: function (k) { removed.push(k); } };
  eq(P.load(s).birth, "1990-05-05"); eq(removed, []);
});
test("아무것도 없으면 저장하지 않은 기본 묶음(p1 '나')", function () {
  var s = memStore();
  eq(PS.active(s), { id: "p1", profile: P.defaultProfile() });
  eq(PS.list(s, TODAY), [{ id: "p1", label: "나", age: null, sido: null }]);
  eq(Object.keys(s._m), []);
});
test("v1 저장값(키 이관 후 묶음 안에 v1 모양이 남은 경우)도 v2 로 올림", function () {
  var s = memStore({ "hk.v1.profiles": JSON.stringify({ active: "p1", order: ["p1"], items: { p1: { v: 1, birth: "2000-01-01" } } }) });
  var p = P.load(s); eq(p.v, 2); eq(p.label, "나"); eq(p.birth, "2000-01-01");
});
test("add: 빈 프로필 만들고 전환, id 는 p2·p3…, 최대 5명, 한글 오류", function () {
  var s = memStore();
  P.save(Object.assign(P.defaultProfile(), { birth: "1990-05-05", sido: "서울" }), s, STAMP);
  var id = PS.add(s, "  어머니  ");
  eq(id, "p2"); eq(PS.active(s).id, "p2"); eq(PS.active(s).profile.label, "어머니"); eq(PS.active(s).profile.birth, null);
  eq(PS.list(s, TODAY), [{ id: "p1", label: "나", age: 36, sido: "서울특별시" }, { id: "p2", label: "어머니", age: null, sido: null }]);
  PS.add(s, "아버지"); PS.add(s, "동생"); PS.add(s, "할머니");
  T.throws(function () { PS.add(s, "여섯째"); }, /5명까지/);
  T.throws(function () { PS.add(memStore(), "   "); }, /이름을 입력/);
  eq(PS.list(s, TODAY).length, 5);
});
test("label 은 최대 10자(글자 단위)로 자름", function () {
  var s = memStore(), id = PS.add(s, "가나다라마바사아자차카타");
  eq(PS.active(s).profile.label, "가나다라마바사아자차");
  eq(PS.rename(s, id, "😀😀😀😀😀😀😀😀😀😀😀"), "😀😀😀😀😀😀😀😀😀😀");
});
test("switchTo / rename / saveActive 는 활성 프로필만 바꿈", function () {
  var s = memStore();
  P.save(Object.assign(P.defaultProfile(), { birth: "1990-05-05" }), s, STAMP);
  var id = PS.add(s, "어머니");
  PS.saveActive(s, Object.assign(PS.active(s).profile, { birth: "1960-01-01" }), STAMP);
  eq(PS.switchTo(s, "p1").profile.birth, "1990-05-05");
  eq(P.load(s).birth, "1990-05-05");
  P.save(Object.assign(P.load(s), { gender: "M" }), s, STAMP);
  PS.switchTo(s, id);
  eq(P.load(s).birth, "1960-01-01"); eq(P.load(s).gender, null);
  eq(PS.rename(s, "p1", "본인"), "본인");
  eq(PS.list(s, TODAY).map(function (x) { return x.label; }), ["본인", "어머니"]);
  T.throws(function () { PS.switchTo(s, "p9"); }, /찾지 못했어요/);
  T.throws(function () { PS.rename(s, "p1", ""); }, /이름을 입력/);
});
test("remove: 활성을 지우면 첫 프로필로, 마지막 1명은 지울 수 없음(한글)", function () {
  var s = memStore();
  PS.add(s, "어머니"); PS.add(s, "아버지");   // p1(가상) → 묶음 저장됨
  eq(PS.active(s).id, "p3");
  eq(PS.remove(s, "p3"), "p1");
  eq(PS.list(s, TODAY).map(function (x) { return x.id; }), ["p1", "p2"]);
  eq(PS.remove(s, "p1"), "p2");
  T.throws(function () { PS.remove(s, "p2"); }, /마지막 남은 프로필은 지울 수 없어요/);
  T.throws(function () { PS.remove(s, "zz"); }, /찾지 못했어요/);
  eq(PS.add(s, "새 가족"), "p1");   // 빈 번호 재사용
});
test("clearAll / profile.clear: hk.v1.* 전부(가족 프로필·화면 설정 포함), 다른 키는 그대로", function () {
  var s = memStore({ other: "keep" });
  PS.add(s, "어머니"); U.save(s, { textScale: 3 }); s.setItem("hk.v1.checks", "{}");
  eq(PS.clearAll(s), 3);
  eq(Object.keys(s._m), ["other"]);
  P.save(P.defaultProfile(), s, STAMP); eq(P.clear(s), 1);
});
test("깨진 묶음 정리: 틀린 항목 버림, 순서·활성 보정, 최대 5명", function () {
  var items = { p1: { v: 2, label: "" }, "bad id!": {}, p2: "문자열", p3: { v: 2, label: "셋" } };
  for (var i = 4; i <= 8; i++) items["p" + i] = { v: 2 };
  var s = memStore({ "hk.v1.profiles": JSON.stringify({ active: "p2", order: ["p3", "p3", "zz"], items: items }) });
  var l = PS.list(s, TODAY);
  eq(l.map(function (x) { return x.id; }), ["p3", "p1", "p4", "p5", "p6"]);
  eq(l[1].label, "나");
  eq(PS.active(s).id, "p3");
  eq(PS.active(memStore({ "hk.v1.profiles": "[]" })), { id: "p1", profile: P.defaultProfile() });
});
test("track 정리: 틀린 상태 버림, 메모 200자, at 형식", function () {
  var long = new Array(301).join("가");
  var p = P.sanitize({ v: 2, track: { a: { s: "preparing", n: long, at: "2026-12-01" }, b: { s: "won" }, c: "x", d: { s: "skip", at: "2026-99-01" } } }, false);
  eq(Object.keys(p.track), ["a", "d"]); eq(p.track.a.n.length, 200); eq(p.track.d, { s: "skip", n: "", at: null });
  T.throws(function () { P.importJson(JSON.stringify({ v: 2, track: { b: { s: "won" } } })); }, /'track.b.s'/);
  T.throws(function () { P.importJson(JSON.stringify({ v: 2, track: { b: { s: "done", at: "어제" } } })); }, /'track.b.at'/);
  T.throws(function () { P.importJson(JSON.stringify({ v: 2, track: [] })); }, /'track'/);
  T.throws(function () { P.importJson(JSON.stringify({ v: 2, label: 3 })); }, /'label'/);
});
test("importJson: v1·v2 모두 받고 결과는 v2", function () {
  var a = P.importJson(JSON.stringify(V1)); eq(a.v, 2); eq(a.label, "나"); eq(a.track, {});
  var p = P.defaultProfile(); p.label = "어머니"; p.track = { "gov24:1": { s: "applied", n: "서류 냄", at: "2026-12-08" } };
  var b = P.importJson(P.exportJson(p)); eq(b.label, "어머니"); eq(b.track, p.track);
});
test("list: todayISO 를 안 주면 기기 날짜로 나이(UI 편의) — 숫자 또는 null", function () {
  var s = memStore(); P.save(Object.assign(P.defaultProfile(), { birth: "1990-05-05" }), s, STAMP);
  T.ok(typeof PS.list(s)[0].age === "number");
});

/* ---- Core.ui ---- */
test("ui: 기본값, 잘못된 값은 기본으로, 저장 왕복, 인자 순서 둘 다", function () {
  var s = memStore();
  eq(U.load(s), { textScale: 1, contrast: "normal", simple: false });
  eq(U.load(null), U.defaults());
  eq(U.save(s, { textScale: 2, contrast: "high", simple: true }), { textScale: 2, contrast: "high", simple: true });
  eq(U.load(s), { textScale: 2, contrast: "high", simple: true });
  eq(JSON.parse(s.getItem("hk.v1.ui")).textScale, 2);
  U.save({ textScale: 4, contrast: "dark", simple: "yes" }, s);   // (ui, storage) 순서도 받음
  eq(U.load(s), U.defaults());
  eq(U.load(memStore({ "hk.v1.ui": "{깨짐" })), U.defaults());
  eq(U.load(memStore({ "hk.v1.ui": JSON.stringify({ textScale: "2" }) })), U.defaults());
  T.throws(function () { U.save(null, {}); }, /저장 공간/);
});
T.run("profiles.test.js");
