/* 청약 가점 계산 로직 (민영주택 가점제, 주택공급에 관한 규칙 별표1 제2호나목, 총 84점).
   점수표 근거: 2026-12-09 Opus 확인 자료(별표1 [2023-12-20 개정] PDF·청약홈 계산기). 화면과 시험이 같은 파일을 쓴다. */
(function (root) {
  "use strict";
  function parseDate(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return isNaN(d) ? null : d;
  }
  function ymd(d) { return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }
  function addYears(d, n) { var a = ymd(d); return new Date(Date.UTC(a[0] + n, a[1] - 1, a[2])); }
  function wholeMonths(a, b) {            // a 부터 b 까지 꽉 찬 개월 수(미래·역순은 0)
    var x = ymd(a), y = ymd(b);
    var m = (y[0] - x[0]) * 12 + (y[1] - x[1]) - (y[2] < x[2] ? 1 : 0);
    return m < 0 ? 0 : m;
  }
  function wholeYears(a, b) { return Math.floor(wholeMonths(a, b) / 12); }

  /* ① 무주택기간 (최대 32점) */
  function homelessStart(o) {
    var age30 = addYears(o.birth, 30);
    var base = (o.married && o.marriage && o.marriage < age30) ? o.marriage : age30;  // 30세 전 혼인 → 혼인신고일
    if (o.lastDisposal && o.lastDisposal > base) return o.lastDisposal;                // 주택 처분 → 처분일(가장 최근)
    return base;
  }
  function homelessScore(o) {
    if (o.ownsNow) return { score: 0, why: "owns" };
    var start = homelessStart(o);
    if (o.notice < start) return { score: 0, why: "under30", start: start };          // 만 30세 미만 미혼 등
    var y = wholeYears(start, o.notice);
    return { score: y < 1 ? 2 : Math.min(32, 2 + 2 * y), years: y, start: start };
  }
  /* ② 부양가족 (최대 35점, 본인 제외 인원) */
  function dependentScore(n) { n = Math.max(0, Math.floor(n || 0)); return Math.min(35, 5 + 5 * n); }
  /* ③ 청약통장 가입기간 (최대 17점) */
  function bankScoreMonths(m) {
    if (m < 6) return 1;
    if (m < 12) return 2;
    return Math.min(17, 2 + Math.floor(m / 12));
  }
  function bankScore(o) {                                                              // o: {has, join, spouseJoin, notice}
    if (!o.has || !o.join) return { score: 0, own: 0, add: 0 };
    var own = bankScoreMonths(wholeMonths(o.join, o.notice));
    var add = 0;
    if (o.spouseJoin) add = Math.min(3, bankScoreMonths(Math.floor(wholeMonths(o.spouseJoin, o.notice) / 2)));  // 배우자 기간의 50%, 최대 3점
    return { score: Math.min(17, own + add), own: own, add: add, months: wholeMonths(o.join, o.notice) };
  }
  function total(o) {
    var h = homelessScore(o), d = dependentScore(o.dependents), b = bankScore(o);
    return { h: h, d: d, b: b, total: h.score + d + b.score };
  }
  /* 앞으로의 가점: 부양가족·주택 보유 상태는 지금과 같다고 가정하고 공고일만 n년 뒤로 민다 */
  function project(o, years) {
    var c = {}; for (var k in o) c[k] = o[k];
    c.notice = addYears(o.notice, years);
    return total(c);
  }
  /* 점수가 오르는 날짜: 공고일을 하루씩 밀며 합계가 바뀌는 날을 찾는다(부양가족·주택 보유 상태는 지금과 같다고 가정) */
  function timeline(o, days) {
    var pts = [], prev = total(o), base = o.notice;
    for (var i = 1; i <= (days || 3660); i++) {
      var c = {}; for (var k in o) c[k] = o[k];
      c.notice = new Date(base.getTime() + i * 86400000);
      var cur = total(c);
      if (cur.total !== prev.total) { pts.push({ date: c.notice, total: cur.total, delta: cur.total - prev.total, h: cur.h.score - prev.h.score, b: cur.b.score - prev.b.score }); prev = cur; }
    }
    return pts;
  }
  /* 배우자 통장 합산이 점수에 더하는 점수 */
  function spouseEffect(o) {
    if (!o.spouseJoin) return 0;
    var c = {}; for (var k in o) c[k] = o[k]; c.spouseJoin = null;
    return total(o).total - total(c).total;
  }
  /* 캘린더 파일(.ics, RFC 5545): 점수가 오르는 날마다 종일 일정 1개 + 전날 알림. 알림은 사용자의 캘린더 앱이 보낸다(서버 없음).
     points: timeline() 결과 [{date, total, h, b}], opt: {notice: 기준 공고일 문자열, stamp: Date(파일 만든 시각), seed: UID 구분용 문자열} */
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function icsDate(d) { return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()); }
  function icsStamp(d) { return icsDate(d) + "T" + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + "Z"; }
  function icsText(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n"); }
  function icsFold(line) {                                                             // 75바이트(UTF-8)마다 접기, 글자 중간은 자르지 않음
    var out = [], cur = "", bytes = 0, limit = 75;
    for (var i = 0; i < line.length; i++) {
      var c = line.charCodeAt(i), ch = line.charAt(i), n = c < 0x80 ? 1 : c < 0x800 ? 2 : 3;
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < line.length) { ch += line.charAt(++i); n = 4; }
      if (bytes + n > limit) { out.push(cur); cur = " "; bytes = 1; limit = 75; }
      cur += ch; bytes += n;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function icsBuild(points, opt) {
    opt = opt || {};
    var stamp = icsStamp(opt.stamp || new Date()), seed = String(opt.seed || Date.now().toString(36));
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//jg-tools//gajum//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    (points || []).slice(0, 8).forEach(function (p, i) {
      var parts = []; if (p.h) parts.push("무주택기간 +" + p.h); if (p.b) parts.push("청약통장 +" + p.b);
      var desc = "이날 이후 공고부터 가점 " + p.total + "점(" + parts.join(", ") + ")." + (opt.notice ? " " + opt.notice + " 공고일로 계산한 값에서 부양가족·주택 상태가 같다고 가정했어요." : "") +
        "\n참고용 계산이에요. 신청 전에 청약홈(applyhome.co.kr)과 입주자모집공고문에서 확인하세요.";
      var next = new Date(p.date.getTime() + 86400000);
      L.push("BEGIN:VEVENT", "UID:gajum-" + seed + "-" + (i + 1) + "-" + icsDate(p.date) + "@jg-tools", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + icsDate(p.date), "DTEND;VALUE=DATE:" + icsDate(next), "SUMMARY:" + icsText("청약 가점 " + p.total + "점으로 올라요"),
        "DESCRIPTION:" + icsText(desc), "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText("내일 청약 가점이 " + p.total + "점으로 올라요"), "TRIGGER:-P1D", "END:VALARM", "END:VEVENT");
    });
    L.push("END:VCALENDAR");
    return L.map(icsFold).join("\r\n") + "\r\n";
  }
  var api = { icsBuild: icsBuild, icsText: icsText, icsFold: icsFold, timeline: timeline, spouseEffect: spouseEffect, project: project, parseDate: parseDate, addYears: addYears, wholeMonths: wholeMonths, wholeYears: wholeYears,
    homelessStart: homelessStart, homelessScore: homelessScore, dependentScore: dependentScore,
    bankScoreMonths: bankScoreMonths, bankScore: bankScore, total: total };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Gajum = api;
})(this);
