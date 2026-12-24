/* Core.calendar — 내 목록 달력. 일요일 시작 월간 칸(4~6주)과, 저장·진행 항목의 날짜 이벤트.
   이벤트 kind 는 Core.home.digest 와 같은 이름: benefit-deadline / benefit-start / apply-special / apply-rank1 / apply-rank2 / apply-winner */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./apply.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.calendar = factory(root.HkCore.date, root.HkCore.apply); }
})(typeof self !== "undefined" ? self : this, function (D, A) {
  "use strict";
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function isAnnouncement(x) { return isObj(x) && ("rank1Area" in x || "winnerDate" in x || "special" in x); }
  function isBenefit(x) { return isObj(x) && "deadline" in x; }

  /* 항목 하나의 날짜 이벤트 [{id, kind, date, end, name, label, title}] (지난 날짜도 포함, 거르지 않음).
     청약은 Core.apply.dates 를 그대로 쓴다(1순위·2순위는 사는 곳에 맞는 접수일). date 는 시작일, end 는 끝나는 날. */
  function itemEvents(item, profile) {
    var out = [];
    if (isAnnouncement(item)) {
      A.dates(item, profile).forEach(function (e) {
        out.push({ id: item.id, kind: "apply-" + e.key, date: e.date, end: e.end || e.date, name: item.name, label: e.label, title: item.name + " · " + e.label });
      });
    } else if (isBenefit(item)) {
      var dl = isObj(item.deadline) ? item.deadline : {};
      if (dl.type === "date") {
        var s = D.isISO(dl.start) ? dl.start : null, e = D.isISO(dl.end) ? dl.end : null;
        if (s && s !== e) out.push({ id: item.id, kind: "benefit-start", date: s, end: e || s, name: item.name, label: dl.startLabel || "신청 시작", title: item.name + " · " + (dl.startLabel || "신청 시작") });
        if (e) out.push({ id: item.id, kind: "benefit-deadline", date: e, end: e, name: item.name, label: dl.endLabel || "신청 마감", title: item.name + " · " + (dl.endLabel || "신청 마감") });
      }
    }
    return out;
  }
  function byDate(x, y) {
    if (x.date !== y.date) return x.date < y.date ? -1 : 1;
    var a = String(x.id) + "|" + x.kind, b = String(y.id) + "|" + y.kind;
    return a < b ? -1 : a > b ? 1 : 0;
  }

  /* 달력용 이벤트. items = 저장한 항목 + 진행 상태가 있는 항목(Benefit/Announcement 객체). '관심 없어요'(skip) 항목은 뺀다 */
  function eventsFor(items, profile) {
    var track = profile && isObj(profile.track) ? profile.track : {};
    var seen = {}, out = [];
    (Array.isArray(items) ? items : []).forEach(function (it) {
      if (!isObj(it) || typeof it.id !== "string") return;
      if (isObj(track[it.id]) && track[it.id].s === "skip") return;
      itemEvents(it, profile).forEach(function (e) {
        var k = e.id + "|" + e.kind + "|" + e.date;
        if (!seen[k]) { seen[k] = true; out.push(e); }
      });
    });
    return out.sort(byDate);
  }

  /* 월간 칸. weeks = [[{date|null, inMonth, today, items:[{id,title,kind}]} ×7] ×4~6]. 그 달이 아닌 칸은 date=null */
  function month(events, year, mon, todayISO) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    if (typeof year !== "number" || Math.floor(year) !== year || year < 1900 || year > 9999) throw new Error("연도가 올바르지 않아요.");
    if (typeof mon !== "number" || Math.floor(mon) !== mon || mon < 1 || mon > 12) throw new Error("월은 1~12 사이여야 해요.");
    var byDay = {};
    (Array.isArray(events) ? events : []).filter(function (e) { return isObj(e) && D.isISO(e.date); }).sort(byDate).forEach(function (e) {
      (byDay[e.date] = byDay[e.date] || []).push({ id: e.id, title: e.title, kind: e.kind });
    });
    var first = D.weekday(D.isoOf(year, mon, 1)), n = D.daysInMonth(year, mon);
    var weeksCount = Math.ceil((first + n) / 7), weeks = [];
    for (var w = 0; w < weeksCount; w++) {
      var row = [];
      for (var c = 0; c < 7; c++) {
        var day = w * 7 + c - first + 1;
        if (day < 1 || day > n) { row.push({ date: null, inMonth: false, today: false, items: [] }); continue; }
        var iso = D.isoOf(year, mon, day);
        row.push({ date: iso, inMonth: true, today: iso === todayISO, items: byDay[iso] || [] });
      }
      weeks.push(row);
    }
    return { year: year, month: mon, weeks: weeks };
  }

  /* 이전/다음 달: shift(2026, 12, 1) → {year:2027, month:1} */
  function shift(year, mon, delta) {
    var t = year * 12 + (mon - 1) + (delta | 0);
    return { year: Math.floor(t / 12), month: (t % 12) + 1 };
  }

  return { month: month, eventsFor: eventsFor, itemEvents: itemEvents, shift: shift };
});
