"use strict";
var T = require("./_t.js"), K = require("./track.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";

test("set: 불변 갱신, at=todayISO, 메모 유지/변경, 200자", function () {
  var p0 = P.defaultProfile(), frozen = JSON.stringify(p0);
  var p1 = K.set(p0, "gov24:1", "interested", "엄마랑 같이", TODAY);
  eq(JSON.stringify(p0), frozen);
  eq(p1.track["gov24:1"], { s: "interested", n: "엄마랑 같이", at: TODAY });
  var p2 = K.set(p1, "gov24:1", "preparing", undefined, "2026-12-10");
  eq(p2.track["gov24:1"], { s: "preparing", n: "엄마랑 같이", at: "2026-12-10" });
  eq(p1.track["gov24:1"].s, "interested");
  var p3 = K.set(p2, "gov24:1", "applied", "", TODAY); eq(p3.track["gov24:1"].n, "");
  eq(K.set(p0, "x", "done", new Array(250).join("나"), TODAY).track.x.n.length, 200);
  eq(K.set(p0, "x", "waiting", TODAY).track.x, { s: "waiting", n: "", at: TODAY });   // 네 인자 편의형
  eq(p1.saved, p0.saved);   // 저장 여부와 독립
});
test("set: 한글 오류", function () {
  var p = P.defaultProfile();
  T.throws(function () { K.set(p, "a", "won", "", TODAY); }, /진행 상태/);
  T.throws(function () { K.set(p, "a", "done", "", "12/09"); }, /todayISO/);
  T.throws(function () { K.set(p, "", "done", "", TODAY); }, /id/);
  T.throws(function () { K.set(p, "a", "done", 3, TODAY); }, /메모/);
});
test("get / clear / summary", function () {
  var p = K.set(K.set(K.set(K.set(P.defaultProfile(), "a", "preparing", "", TODAY), "b", "preparing", "", TODAY), "c", "skip", "", TODAY), "d", "done", "", TODAY);
  eq(K.get(p, "a"), { s: "preparing", n: "", at: TODAY }); eq(K.get(p, "zz"), null); eq(K.get(null, "a"), null);
  eq(K.summary(p), { interested: 0, preparing: 2, applied: 0, waiting: 0, done: 1 });
  var q = K.clear(p, "a"); eq(K.get(q, "a"), null); eq(K.get(p, "a").s, "preparing");
  eq(K.summary(null), { interested: 0, preparing: 0, applied: 0, waiting: 0, done: 0 });
});
test("LABELS·NEXT 문구", function () {
  eq(K.LABELS, { interested: "관심 있어요", preparing: "준비하는 중", applied: "신청했어요", waiting: "결과 기다려요", done: "끝났어요", skip: "관심 없어요" });
  K.STATES.forEach(function (s) { T.ok(K.NEXT.hasOwnProperty(s) && K.NEXT_STATE.hasOwnProperty(s), s); });
  eq(K.NEXT.done, null); eq(K.NEXT_STATE.interested, "preparing");
  Object.keys(K.NEXT).forEach(function (s) { T.ok(!/받을 수 있/.test(K.NEXT[s] || "")); });
});
T.run("track.test.js");
