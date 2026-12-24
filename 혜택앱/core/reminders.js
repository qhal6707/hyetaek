/* Core.reminders — 저장한 항목의 마감·접수일로 알림 예약 목록을 만든다(네이티브 래퍼·ics 공용).
   savedItems 는 Benefit 또는 Announcement 객체 목록(UI 가 profile.saved 의 id 로 찾아서 넘긴다). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./apply.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.reminders = factory(root.HkCore.date, root.HkCore.apply); }
})(typeof self !== "undefined" ? self : this, function (D, A) {
  "use strict";
  var MAX = 60;
  // 21:00~08:00 은 보내지 않는다. 시각은 정시(notifyHour)만 쓰므로 아래 범위로 옮기면 충분하다.
  var EARLIEST = 8 * 60 + 30, LATEST = 20 * 60 + 30;  // 옮길 때는 08:30~20:30 안으로

  function isAnnouncement(x) { return !!x && typeof x === "object" && ("rank1Area" in x || "winnerDate" in x || "special" in x); }
  function isBenefit(x) { return !!x && typeof x === "object" && "deadline" in x; }

  /* 저장 항목 → 날짜 이벤트 [{id, key, date, title, kind}] (오늘 이전 것도 포함, 거르지 않음) */
  function events(savedItems, profile) {
    var out = [];
    (Array.isArray(savedItems) ? savedItems : []).forEach(function (it) {
      if (isAnnouncement(it)) {
        A.dates(it, profile).forEach(function (e) {
          out.push({ id: it.id, key: e.key, date: e.date, kind: "announcement", name: it.name, label: e.label, title: it.name + " " + e.label });
        });
      } else if (isBenefit(it)) {
        var dl = it.deadline || {};
        if (it.source === "guide") {   // 상황별 할 일·해마다 오는 일정(core/guide.js): 시작하는 날도 알린다
          if (D.isISO(dl.start)) out.push({ id: it.id, key: "start", date: dl.start, kind: "guide", name: it.name, label: dl.startLabel || "시작하는 날", title: it.name + " " + (dl.startLabel || "시작하는 날") });
          if (D.isISO(dl.end)) out.push({ id: it.id, key: "end", date: dl.end, kind: "guide", name: it.name, label: dl.endLabel || "기한", title: it.name + " " + (dl.endLabel || "기한") });
        } else if (dl.type === "date" && D.isISO(dl.end)) out.push({ id: it.id, key: "deadline", date: dl.end, kind: "benefit", name: it.name, label: "신청 마감", title: it.name + " 신청 마감" });
      }
    });
    return out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.id + x.key < y.id + y.key ? -1 : 1); });
  }

  /* 알림 시각(분). 야간이면 08:30~20:30 안으로 옮긴다: 21시 이후 → 20:30, 08:30 이전 → 08:30 */
  function fireMinutes(hour, quiet) {
    var h = (typeof hour === "number" && Math.floor(hour) === hour && hour >= 0 && hour <= 23) ? hour : 9;
    var m = h * 60;
    if (quiet !== false) {
      if (m > LATEST) m = LATEST;        // 20:30 이후(21시대 포함) → 20:30
      if (m < EARLIEST) m = EARLIEST;    // 08:30 이전(새벽 포함) → 08:30
    }
    return m;
  }
  function hhmm(m) { return D.pad2(Math.floor(m / 60)) + ":" + D.pad2(m % 60); }

  function whenText(n) { return n === 0 ? "오늘" : n === 1 ? "내일" : n + "일 뒤"; }
  function message(e, n) {
    if (e.kind === "benefit") return { title: e.name + " · " + (n === 0 ? "오늘 마감" : "마감 D-" + n), body: whenText(n) + "(" + e.date + ") 신청이 마감돼요. 공식 신청처에서 확인하세요." };
    if (e.kind === "guide") return { title: e.name + " · " + (n === 0 ? "오늘" : "D-" + n), body: whenText(n) + "(" + e.date + ") " + e.label + "이에요. 앱에서 할 일과 신청처를 확인하세요." };
    if (e.key === "winner") return { title: e.name + " · " + (n === 0 ? "오늘 당첨자 발표" : "당첨자 발표 D-" + n), body: whenText(n) + "(" + e.date + ") 당첨자 발표 예정이에요. 공고문에서 일정을 확인하세요." };
    return { title: e.name + " · " + (n === 0 ? "오늘 " + e.label : e.label + " D-" + n), body: whenText(n) + "(" + e.date + ") " + e.label + " 시작이에요. 공고문에서 일정을 확인하세요." };
  }

  /* 같은 key → 같은 숫자 id(네이티브 알림용 31비트 FNV-1a) */
  function numId(key) {
    var h = 0x811c9dc5;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h & 0x7fffffff;
  }

  function plan(savedItems, profile, todayISO) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var st = (profile && profile.settings) || {};
    var leads = (Array.isArray(st.leadDays) ? st.leadDays : [7, 1, 0]).filter(function (n) { return typeof n === "number" && n >= 0 && Math.floor(n) === n; });
    leads = leads.filter(function (n, i) { return leads.indexOf(n) === i; });
    var time = hhmm(fireMinutes(st.notifyHour, st.quietHours));
    var out = [], seen = {};
    events(savedItems, profile).forEach(function (e) {
      leads.forEach(function (n) {
        var day = D.addDays(e.date, -n);
        if (!day || day < todayISO) return;   // 오늘 이전 제외
        var key = "hk:" + e.id + ":" + e.key + ":" + e.date + ":d" + n + "@" + time.replace(":", "");
        if (seen[key]) return;
        seen[key] = true;
        var msg = message(e, n);
        out.push({ key: key, nid: numId(key), id: e.id, fireAt: day + "T" + time, date: e.date, lead: n, title: msg.title, body: msg.body });
      });
    });
    out.sort(function (x, y) { return x.fireAt < y.fireAt ? -1 : x.fireAt > y.fireAt ? 1 : (x.key < y.key ? -1 : x.key > y.key ? 1 : 0); });
    return out.slice(0, MAX);
  }

  /* ics 용: 이벤트를 Core.ics.build 입력으로(알림은 leadDays) */
  function toIcsEvents(evs, leadDays) {
    return (evs || []).map(function (e) {
      return { uid: "hk-" + e.id + "-" + e.key + "-" + e.date.replace(/-/g, ""), date: e.date, title: e.title,
        desc: e.label + " · " + e.date + "\n공공데이터 기반 참고용이에요. 최종 판단은 소관 기관이 해요.", alarmDays: leadDays || [7, 1, 0] };
    });
  }

  return { plan: plan, events: events, toIcsEvents: toIcsEvents, fireMinutes: fireMinutes, numId: numId, MAX: MAX };
});
