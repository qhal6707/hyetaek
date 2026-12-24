/* Core.ics — 종일 일정 캘린더 파일(.ics, RFC 5545). 알림은 사용자의 캘린더 앱이 보낸다(서버 없음).
   글자 이스케이프·75바이트 줄접기는 기존 청약가점 계산기(Gajum.icsText / Gajum.icsFold)를 그대로 쓴다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("../../청약가점/logic.js"));
  else {
    if (!root.Gajum) throw new Error("청약가점/logic.js(window.Gajum)를 core/ics.js 보다 먼저 불러와야 해요.");
    root.HkCore = root.HkCore || {}; root.HkCore.ics = factory(root.HkCore.date, root.Gajum);
  }
})(typeof self !== "undefined" ? self : this, function (D, G) {
  "use strict";

  /* stamp: Date 또는 ISO 문자열("2026-12-09T03:10:00Z" 등) → "20261209T031000Z" */
  function stampText(stamp) {
    var d = stamp instanceof Date ? stamp : (typeof stamp === "string" ? new Date(stamp) : null);
    if (!d || isNaN(d.getTime())) d = new Date(D.nowStamp());   // [UI 전용] 시각을 안 줬을 때만 기기 시계
    return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }
  function compact(iso) { return iso.replace(/-/g, ""); }
  function cleanUid(uid) {
    var s = String(uid || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, "-");
    return s.indexOf("@") >= 0 ? s : s + "@hyetaek.local";
  }

  /* 알림 트리거. 종일 일정의 시작은 그날 0시(사용자 시간대)이므로:
     n>0 → "-P{n}D"(n일 전 0시). n=0 → "-PT0S"(당일 0시).
     SPEC 은 "당일 09:00"(TRIGGER;RELATED=START:PT9H)도 검토했지만, 시작 시각 뒤로 밀리는 알림은 캘린더 앱마다 처리가 달라
     단순한 쪽(-PT0S)을 택했다. 시간 지정 일정(DTSTART 에 시각)으로 바꾸지 않는다. */
  function trigger(n) { return n === 0 ? "-PT0S" : "-P" + n + "D"; }

  /* events: [{uid, date:"YYYY-MM-DD", title, desc, alarmDays:number[]}], opts: {prodId, stamp} */
  function build(events, opts) {
    opts = opts || {};
    var stamp = stampText(opts.stamp);
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:" + String(opts.prodId || "-//hyetaek-app//benefit-calendar//KO").replace(/[\r\n]/g, ""),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    var seen = {};
    (Array.isArray(events) ? events : []).forEach(function (ev) {
      if (!ev || !D.isISO(ev.date)) return;
      var uid = cleanUid(ev.uid || ("hk-" + ev.date + "-" + ev.title));
      if (seen[uid]) return;   // 같은 UID 는 한 번만
      seen[uid] = true;
      L.push("BEGIN:VEVENT", "UID:" + uid, "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + compact(ev.date), "DTEND;VALUE=DATE:" + compact(D.addDays(ev.date, 1)),
        "SUMMARY:" + G.icsText(ev.title || ""));
      if (ev.desc) L.push("DESCRIPTION:" + G.icsText(ev.desc));
      L.push("TRANSP:TRANSPARENT");
      var days = (Array.isArray(ev.alarmDays) ? ev.alarmDays : []).filter(function (n) { return typeof n === "number" && n >= 0 && Math.floor(n) === n; });
      days.filter(function (n, i) { return days.indexOf(n) === i; }).sort(function (x, y) { return y - x; }).forEach(function (n) {
        L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + G.icsText((n === 0 ? "오늘: " : n === 1 ? "내일: " : n + "일 뒤: ") + (ev.title || "")),
          "TRIGGER:" + trigger(n), "END:VALARM");
      });
      L.push("END:VEVENT");
    });
    L.push("END:VCALENDAR");
    return L.map(G.icsFold).join("\r\n") + "\r\n";
  }

  return { build: build, text: G.icsText, fold: G.icsFold, trigger: trigger };
});
