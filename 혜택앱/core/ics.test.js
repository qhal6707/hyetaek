"use strict";
var T = require("./_t.js"), I = require("./ics.js"), G = require("../../청약가점/logic.js");
var test = T.test, eq = T.eq;
var STAMP = "2026-12-09T03:10:00Z";

function lines(s) { return s.split("\r\n"); }
function unfold(s) { return s.replace(/\r\n /g, ""); }

test("CRLF 만 쓰고 끝도 CRLF", function () {
  var s = I.build([{ uid: "a", date: "2026-12-31", title: "마감", desc: "x", alarmDays: [1] }], { stamp: STAMP });
  T.ok(/\r\n$/.test(s));
  T.ok(!/[^\r]\n/.test(s), "LF 단독 없음");
  eq(lines(s)[0], "BEGIN:VCALENDAR");
  T.ok(s.indexOf("PRODID:-//hyetaek-app//benefit-calendar//KO") >= 0);
});
test("종일 일정: DTSTART/DTEND(다음날, 연말 넘김), DTSTAMP 고정", function () {
  var s = I.build([{ uid: "a", date: "2026-12-31", title: "t" }], { stamp: STAMP, prodId: "-//x//y//KO" });
  T.ok(s.indexOf("DTSTART;VALUE=DATE:20261231\r\n") >= 0);
  T.ok(s.indexOf("DTEND;VALUE=DATE:20270101\r\n") >= 0);
  T.ok(s.indexOf("DTSTAMP:20261209T031000Z\r\n") >= 0);
  T.ok(s.indexOf("PRODID:-//x//y//KO") >= 0);
  eq(I.build([], { stamp: new Date(STAMP) }), "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//hyetaek-app//benefit-calendar//KO\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\nEND:VCALENDAR\r\n");
});
test("UID: @ 없으면 도메인 붙임, 중복 UID 는 한 번, 잘못된 날짜는 건너뜀", function () {
  var s = I.build([{ uid: "hk-1", date: "2026-12-10", title: "a" }, { uid: "hk-1", date: "2026-12-11", title: "b" }, { uid: "z@q", date: "2026-02-30", title: "c" }, { uid: "y@q", date: "2026-12-12", title: "d" }], { stamp: STAMP });
  T.ok(s.indexOf("UID:hk-1@hyetaek.local") >= 0);
  eq((s.match(/BEGIN:VEVENT/g) || []).length, 2);
  T.ok(s.indexOf("UID:y@q") >= 0);
});
test("같은 입력 → 같은 출력(결정적)", function () {
  var ev = [{ uid: "a", date: "2026-12-10", title: "가", desc: "나", alarmDays: [7, 0] }];
  eq(I.build(ev, { stamp: STAMP }), I.build(ev, { stamp: STAMP }));
});
test("VALARM: n일 전 -P{n}D, 당일 -PT0S, 중복·음수 무시, 큰 순서", function () {
  var s = I.build([{ uid: "a", date: "2026-12-10", title: "t", alarmDays: [0, 7, 1, 7, -1, 1.5] }], { stamp: STAMP });
  var trig = lines(s).filter(function (l) { return l.indexOf("TRIGGER") === 0; });
  eq(trig, ["TRIGGER:-P7D", "TRIGGER:-P1D", "TRIGGER:-PT0S"]);
  eq(I.trigger(0), "-PT0S"); eq(I.trigger(3), "-P3D");
});
test("한글 줄접기: 모든 줄 75바이트 이하, 펼치면 원문", function () {
  var title = "청년월세한시특별지원사업신청마감안내입니다꼭확인하세요가나다라마바사아자차카타파하";
  var desc = "쉼표, 세미콜론; 백슬래시\\ 그리고\n줄바꿈 " + title + title;
  var s = I.build([{ uid: "a", date: "2026-12-10", title: title, desc: desc }], { stamp: STAMP });
  lines(s).forEach(function (l) { T.ok(Buffer.byteLength(l, "utf8") <= 75, l); });
  var u = unfold(s);
  T.ok(u.indexOf("SUMMARY:" + title + "\r\n") >= 0);
  T.ok(u.indexOf("DESCRIPTION:쉼표\\, 세미콜론\\; 백슬래시\\\\ 그리고\\n줄바꿈 ") >= 0);
});
test("줄접기는 청약가점 계산기와 같은 규칙(같은 함수)", function () {
  var long = "SUMMARY:" + new Array(60).join("가");
  eq(I.fold(long), G.icsFold(long));
  eq(I.text("a,b;c"), "a\\,b\\;c");
  var parts = I.fold(long).split("\r\n");
  T.ok(parts.length > 1); T.ok(parts.slice(1).every(function (p) { return p[0] === " "; }));
  eq(Buffer.byteLength(parts[0], "utf8"), 74);   // 8 + 22*3 = 74, 한 글자 더하면 77 이라 넘김
});
test("이모지(서로게이트 쌍)를 자르지 않음", function () {
  var s = I.build([{ uid: "a", date: "2026-12-10", title: new Array(30).join("😀") }], { stamp: STAMP });
  lines(s).forEach(function (l) { T.ok(Buffer.byteLength(l, "utf8") <= 75); T.ok(!/[\uD800-\uDBFF]$/.test(l)); });
});
test("stamp 없으면 기기 시계(UI 전용) 사용", function () {
  T.ok(/DTSTAMP:\d{8}T\d{6}Z/.test(I.build([{ uid: "a", date: "2026-12-10", title: "t" }])));
});
T.run("ics.test.js");
