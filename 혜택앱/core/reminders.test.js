"use strict";
var T = require("./_t.js"), Rm = require("./reminders.js"), P = require("./profile.js");
var test = T.test, eq = T.eq;
var TODAY = "2026-12-09";
var NONE = { start: null, end: null };

function Ben(id, end, type) { return { id: id, name: "혜택" + id, deadline: { type: type || "date", start: null, end: end, raw: "" } }; }
function Ann(id, over) {
  var a = { id: id, name: "아파트" + id, sido: "서울특별시", special: NONE, rank1Area: { start: "2026-12-20", end: "2026-12-20" }, rank1Gg: NONE,
    rank1Etc: { start: "2026-12-21", end: "2026-12-21" }, rank2Area: NONE, rank2Gg: NONE, rank2Etc: NONE, winnerDate: "2026-12-29", flags: {}, kind: "private" };
  Object.assign(a, over || {}); return a;
}
function prof(settings, over) { var p = P.defaultProfile(); Object.assign(p.settings, settings || {}); Object.assign(p, over || {}); return p; }

test("todayISO 필수", function () { T.throws(function () { Rm.plan([], prof(), ""); }, /todayISO/); });
test("혜택 마감: leadDays 마다 1건, 오늘 이전 제외, notifyHour 반영", function () {
  var r = Rm.plan([Ben("a", "2026-12-12")], prof({ notifyHour: 10 }), TODAY);
  eq(r.map(function (x) { return x.fireAt; }), ["2026-12-11T10:00", "2026-12-12T10:00"]);   // 7일 전(12-05)은 지남
  eq(r[0].title, "혜택a · 마감 D-1"); eq(r[1].title, "혜택a · 오늘 마감");
  T.ok(/^내일\(2026-12-12\) 신청이 마감돼요/.test(r[0].body));
});
test("오늘이 알림날이면 포함, 마감 지난 항목·상시·날짜 없음은 없음", function () {
  eq(Rm.plan([Ben("a", TODAY)], prof(), TODAY).length, 1);
  eq(Rm.plan([Ben("b", "2026-12-08"), Ben("c", null, "always"), Ben("d", null, "unknown"), Ben("e", null)], prof(), TODAY), []);
  eq(Rm.plan(null, null, TODAY), []);
  eq(Rm.plan(["gov24:1", 3, null], prof(), TODAY), []);   // id 문자열은 무시(객체를 넘겨야 함)
});
test("연말 넘김: 1월 2일 마감의 7일 전은 12월 26일", function () {
  var r = Rm.plan([Ben("y", "2027-01-02")], prof(), TODAY);
  eq(r.map(function (x) { return x.fireAt.slice(0, 10); }), ["2026-12-26", "2027-01-01", "2027-01-02"]);
});
test("야간 이동: 21~23시 → 20:30, 0~8시 → 08:30, 20시·9시는 그대로", function () {
  function at(h) { return Rm.plan([Ben("a", "2026-12-20")], prof({ notifyHour: h, leadDays: [0] }), TODAY)[0].fireAt.slice(11); }
  eq(at(21), "20:30"); eq(at(23), "20:30"); eq(at(0), "08:30"); eq(at(7), "08:30"); eq(at(8), "08:30");
  eq(at(20), "20:00"); eq(at(9), "09:00"); eq(at(undefined), "09:00"); eq(at(99), "09:00");
  eq(Rm.fireMinutes(22, false), 22 * 60);   // quietHours=false 면 이동 안 함(프로필에서는 늘 true)
});
test("청약: 사는 곳에 맞는 1순위 날짜와 발표일", function () {
  var r = Rm.plan([Ann("x")], prof({ leadDays: [0] }, { sido: "부산" }), TODAY);
  eq(r.map(function (x) { return x.fireAt.slice(0, 10) + " " + x.title; }),
    ["2026-12-21 아파트x · 오늘 1순위 접수(기타지역)", "2026-12-29 아파트x · 오늘 당첨자 발표"]);
  var r2 = Rm.plan([Ann("x")], prof({ leadDays: [1] }, { sido: "서울" }), TODAY);
  eq(r2[0].fireAt, "2026-12-19T09:00"); eq(r2[0].title, "아파트x · 1순위 접수(해당지역) D-1");
});
test("같은 입력 → 같은 key, key 는 서로 다름, nid 는 31비트 정수", function () {
  var items = [Ben("a", "2026-12-31"), Ann("b")];
  var r1 = Rm.plan(items, prof(), TODAY), r2 = Rm.plan(items, prof(), TODAY);
  eq(r1.map(function (x) { return x.key; }), r2.map(function (x) { return x.key; }));
  eq(new Set(r1.map(function (x) { return x.key; })).size, r1.length);
  r1.forEach(function (x) { T.ok(Number.isInteger(x.nid) && x.nid >= 0 && x.nid < 2147483648); });
  eq(r1[0].key, "hk:b:rank1:2026-12-20:d7@0900");
});
test("같은 항목을 두 번 넣거나 leadDays 가 겹쳐도 중복 없음", function () {
  var r = Rm.plan([Ben("a", "2026-12-31"), Ben("a", "2026-12-31")], prof({ leadDays: [1, 1, 0] }), TODAY);
  eq(r.length, 2);
});
test("최대 60건, 가까운 순", function () {
  var items = [];
  for (var i = 0; i < 40; i++) items.push(Ben("b" + i, "2027-0" + (1 + (i % 9)) + "-1" + (i % 10)));
  var r = Rm.plan(items, prof(), TODAY);
  eq(r.length, 60);
  for (var k = 1; k < r.length; k++) T.ok(r[k - 1].fireAt <= r[k].fireAt);
  var all = Rm.plan(items, prof({ leadDays: [7, 1, 0] }), TODAY);
  eq(all[59].fireAt <= "2027-12-31", true);
});
test("events / toIcsEvents", function () {
  var ev = Rm.events([Ben("a", "2026-12-31"), Ann("b")], prof({}, { sido: "서울" }));
  eq(ev.map(function (e) { return e.key; }), ["rank1", "winner", "deadline"]);
  var ics = Rm.toIcsEvents(ev, [1]);
  eq(ics[0].uid, "hk-b-rank1-20261220"); eq(ics[0].alarmDays, [1]); T.ok(/참고용이에요/.test(ics[0].desc));
});
test("문구 금지어 없음", function () {
  var txt = JSON.stringify(Rm.plan([Ben("a", "2026-12-31"), Ann("b")], prof(), TODAY));
  T.ok(!/받을 수 있|확률|가능성|순위 확정/.test(txt));
});
T.run("reminders.test.js");
