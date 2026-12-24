/* Core.guide — 상황별 할 일과 해마다 오는 일정의 날짜 계산. 자료는 core/guide_data.js.
   날짜 규칙(offset): { years, months, incl, first, last, days, nextMonthDay, nextYear } 를 이 순서로 적용한다.
   - 기간은 첫날을 빼고 센다(민법 157조). incl=true 는 첫날을 넣어 센다(가족관계등록법 37조: 신고기간은 발생일부터).
   - 마지막 날이 토·일·공휴일이면 다음 평일까지인 경우가 많지만, 여기서는 더 이른 원래 날을 쓴다(늦는 쪽으로 틀리지 않게).
   달력·알림·오늘 요약이 그대로 쓰도록 할 일을 혜택과 같은 모양(deadline)의 '안내 항목'으로 바꿔 준다.
   id: "cal:<일정>" (해마다 오는 일정) · "do:<상황>:<할 일>" (상황별 할 일). 진행은 profile.plans 에만 저장한다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./guide_data.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.guide = factory(root.HkCore.date, root.HkCore.guideData); }
})(typeof self !== "undefined" ? self : this, function (D, G) {
  "use strict";
  var STALE_DAYS = 180, LAW_FRESH = 14, CAL = "cal";
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function need(t) { if (!D.isISO(t)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD"); }
  function by(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  /* 달 더하기. 그 달에 같은 날이 없으면 그 달 마지막 날 → {iso, clamped} */
  function addMonths(iso, n) {
    var p = D.parse(iso), t = p.y * 12 + (p.m - 1) + n, y = Math.floor(t / 12), m = (t % 12) + 1, max = D.daysInMonth(y, m);
    return { iso: D.isoOf(y, m, Math.min(p.d, max)), clamped: p.d > max };
  }
  function offset(base, o) {
    if (!D.isISO(base)) return null;
    o = o || {};
    var p = D.parse(base);
    if (o.nextYear) return (p.y + 1) + "-" + o.nextYear;
    if (o.nextMonthDay) { var q = D.parse(addMonths(D.isoOf(p.y, p.m, 1), 1).iso); return D.isoOf(q.y, q.m, o.nextMonthDay); }
    var iso = base, months = (o.years || 0) * 12 + (o.months || 0);
    if (months) { var r = addMonths(iso, months); iso = r.iso; if (o.incl && !r.clamped) iso = D.addDays(iso, -1); }
    var z = D.parse(iso);
    if (o.first) iso = D.isoOf(z.y, z.m, 1);
    if (o.last) iso = D.isoOf(z.y, z.m, D.daysInMonth(z.y, z.m));
    return o.days ? D.addDays(iso, o.days) : iso;
  }
  function hasOffset(o) { return isObj(o) && Object.keys(o).length > 0; }

  /* ---------------- 상황별 할 일 ---------------- */
  function planOf(profile, id) {
    var ps = isObj(profile) && isObj(profile.plans) ? profile.plans : {}, p = isObj(ps[id]) ? ps[id] : {};
    return { dates: isObj(p.dates) ? p.dates : {}, done: Array.isArray(p.done) ? p.done : [], at: p.at || null, on: isObj(ps[id]) };
  }
  function window_(t, dates) {
    if (t.fixed) return { start: t.fixed.start || null, end: t.fixed.end, base: true };
    if (!t.rule) return null;
    var b = dates[t.rule.base]; if (!D.isISO(b)) return { start: null, end: null, base: false, key: t.rule.base };
    return { start: hasOffset(t.rule.start) ? offset(b, t.rule.start) : null, end: offset(b, t.rule.end), base: true };
  }
  /* 할 일 하나의 상태. state: todo(날짜 없음) | need(날짜를 넣어야 함) | later(아직 시작 전) | open | past | done */
  function taskView(t, dates, done, todayISO) {
    var w = window_(t, dates), v = { id: t.id, task: t, start: w && w.start || null, end: w && w.end || null, dday: null, state: "todo", note: null };
    if (w && !w.base) v.state = "need";
    else if (w) {
      v.dday = D.diff(todayISO, v.end);
      v.state = v.dday < 0 ? "past" : v.start && v.start > todayISO ? "later" : "open";
      if (v.state === "past" && t.soft) { v.state = "todo"; v.note = t.soft; v.start = v.end = v.dday = null; }   // 지나도 늦지 않은 일
    }
    v.done = done.indexOf(t.id) >= 0;
    return v;
  }
  function situation(id) { return by(G.SITUATIONS, id); }
  function tasks(id, profile, todayISO) {
    need(todayISO);
    var s = situation(id); if (!s) return [];
    var p = planOf(profile, id);
    return s.tasks.map(function (t) { return taskView(t, p.dates, p.done, todayISO); });
  }
  /* 진행 요약 {on, total, done, next|null}. next = 아직 안 끝낸 것 중 가장 가까운 날짜 */
  function progress(id, profile, todayISO) {
    var p = planOf(profile, id), vs = tasks(id, profile, todayISO), next = null;
    vs.forEach(function (v) { if (!v.done && v.end && v.dday >= 0 && (!next || v.end < next.end)) next = v; });
    return { on: p.on && (Object.keys(p.dates).length > 0 || p.done.length > 0), total: vs.length, done: vs.filter(function (v) { return v.done; }).length, next: next };
  }
  function activePlans(profile, todayISO) {
    return G.SITUATIONS.map(function (s) { return { situation: s, progress: progress(s.id, profile, todayISO) }; }).filter(function (x) { return x.progress.on; });
  }

  /* ---------------- 프로필에 적기(원래 프로필은 바꾸지 않는다) ---------------- */
  function copyPlans(profile) {
    var out = {}; Object.keys(profile || {}).forEach(function (k) { out[k] = profile[k]; });
    var ps = {}; Object.keys(isObj(out.plans) ? out.plans : {}).forEach(function (k) {
      var p = planOf(profile, k), d = {}; Object.keys(p.dates).forEach(function (x) { d[x] = p.dates[x]; });
      ps[k] = { dates: d, done: p.done.slice(), at: p.at };
    });
    out.plans = ps; return out;
  }
  function ensure(p, id, todayISO) { if (!p.plans[id]) p.plans[id] = { dates: {}, done: [], at: todayISO }; return p.plans[id]; }
  function setDate(profile, id, key, iso, todayISO) {
    need(todayISO);
    var s = situation(id); if (!s || !by(s.dates.map(function (d) { return { id: d.key }; }), key)) throw new Error("알 수 없는 날짜 칸이에요.");
    if (iso && !D.isISO(iso)) throw new Error("날짜는 YYYY-MM-DD 형식이어야 해요.");
    var p = copyPlans(profile), x = ensure(p, id, todayISO);
    if (iso) x.dates[key] = iso; else delete x.dates[key];
    if (!Object.keys(x.dates).length && !x.done.length) delete p.plans[id];
    return p;
  }
  function setDone(profile, id, taskId, on, todayISO) {
    need(todayISO);
    var s = situation(id); if (!s || !by(s.tasks, taskId)) throw new Error("알 수 없는 할 일이에요.");
    var p = copyPlans(profile), x = ensure(p, id, todayISO), i = x.done.indexOf(taskId);
    if (on && i < 0) x.done.push(taskId); if (!on && i >= 0) x.done.splice(i, 1);
    if (!Object.keys(x.dates).length && !x.done.length) delete p.plans[id];
    return p;
  }
  function clearPlan(profile, id) { var p = copyPlans(profile); delete p.plans[id]; return p; }

  /* ---------------- 해마다 오는 일정 ---------------- */
  function occurrence(y, todayISO, skipTo) {   // 오늘 이후에 끝나는 가장 가까운 회차. skipTo(끝냈다고 표시한 날)까지는 건너뛴다
    var yr = D.parse(todayISO).y;
    for (var i = 0; i < 3; i++) {
      var s = (yr + i) + "-" + y.from, e = (yr + i) + "-" + y.to;
      if (e >= todayISO && !(skipTo && e <= skipTo)) return { start: s, end: e };
    }
    return null;
  }
  function doneUntil(profile, id) { var d = planOf(profile, CAL).dates[id]; return D.isISO(d) ? d : null; }
  /* 나에게 해당되는 정도: 2 맞음 · 1 알 수 없음/모두 · 0 아님(넣은 조건과 안 맞음) */
  function relevance(x, profile, todayISO, endISO) {
    var p = isObj(profile) ? profile : {}, st = Array.isArray(p.status) ? p.status : [], age = p.birth ? D.ageOn(p.birth, todayISO) : null;
    var has = function (k) { return st.indexOf(k) >= 0 ? 2 : st.length ? 0 : 1; };
    if (x.need === "founder" || x.need === "worker") return has(x.need);
    if (x.need === "student") return st.indexOf("student") >= 0 ? 2 : st.length || (age !== null && (age < 17 || age > 35)) ? 0 : 1;
    if (x.need === "low") return p.incomeBand === "b50" ? 2 : !p.incomeBand || p.incomeBand === "unknown" ? 1 : 0;
    if (x.need === "checkup") {
      if (age === null) return 1;
      if (age < 20) return 0;
      return (D.parse(p.birth).y % 2) === (D.parse(endISO).y % 2) ? 2 : 0;
    }
    return 1;
  }
  function calView(x, kind, w, profile, todayISO) {
    return { id: "cal:" + x.id, key: x.id, kind: kind, title: x.t, who: x.who, desc: x.d, cat: x.cat, money: !!x.money, start: w.start, end: w.end, label: x.end,
      dday: D.diff(todayISO, w.end), open: w.start <= todayISO, rel: relevance(x, profile, todayISO, w.end), quiet: !!x.quiet, late: x.late || null, go: x.go, tel: x.tel || null, src: x.src };
  }
  function calOne(key, profile, todayISO) {
    var y = by(G.YEARLY, key), f = y ? null : by(G.FIXED, key), skip = doneUntil(profile, key);
    if (y) { var w = occurrence(y, todayISO, skip); return w ? calView(y, "yearly", w, profile, todayISO) : null; }
    if (f) return calView(f, "fixed", { start: f.start, end: f.date }, profile, todayISO);
    return null;
  }
  /* 앞으로 days 일 안에 끝나는(또는 열려 있는) 일정. all=true 면 조건과 안 맞는 것도 포함 */
  function schedule(profile, todayISO, opts) {
    need(todayISO); opts = opts || {};
    var lim = opts.days == null ? 60 : opts.days, out = [];
    G.YEARLY.concat(G.FIXED).forEach(function (x) {
      var v = calOne(x.id, profile, todayISO); if (!v || v.dday < 0) return;
      if (v.kind === "fixed" && doneUntil(profile, x.id)) return;
      if (!opts.all && v.rel === 0) return;
      if (v.dday > (opts.all ? lim : Math.min(lim, v.late || lim))) return;
      if (!opts.all && v.quiet) return;
      out.push(v);
    });
    return out.sort(function (a, b) { return a.end < b.end ? -1 : a.end > b.end ? 1 : (b.rel - a.rel) || (a.key < b.key ? -1 : 1); });
  }
  /* 날짜가 안 정해진 것: 그 달이거나 45일 안에 그 달이 오면 */
  function approx(profile, todayISO) {
    need(todayISO);
    var p = D.parse(todayISO), q = D.parse(D.addDays(todayISO, 45));
    return G.APPROX.filter(function (x) { return (x.month === p.m && p.d <= 20 || x.month === q.m && q.m !== p.m) && relevance(x, profile, todayISO, todayISO) > 0; });
  }
  function setCalDone(profile, key, on, todayISO) {
    need(todayISO);
    var v = calOne(key, on ? profile : null, todayISO); if (!v) throw new Error("알 수 없는 일정이에요.");
    var p = copyPlans(profile), x = ensure(p, CAL, todayISO);
    if (on) x.dates[key] = v.end; else delete x.dates[key];
    if (!Object.keys(x.dates).length) delete p.plans[CAL];
    return p;
  }

  /* ---------------- 안내 항목(달력·알림·오늘 요약이 쓰는 모양) ---------------- */
  function asItem(id, name, agency, start, end, label, go, startLabel) {
    return { id: id, source: "guide", name: name, agency: agency, summary: "", online: !!(go && go.url), applyUrl: go && go.url || null, detailUrl: null,
      deadline: { type: end || start ? "date" : "unknown", start: start || null, end: end || null, raw: "", startLabel: startLabel || null, endLabel: label || "기한" } };
  }
  /* id → 안내 항목. 모르는 id 면 null */
  function item(id, profile, todayISO) {
    need(todayISO);
    var m = /^(cal|do):([a-z0-9-]+)(?::([a-z0-9-]+))?$/.exec(String(id || "")); if (!m) return null;
    if (m[1] === "cal") { var v = calOne(m[2], profile, todayISO); return v ? asItem(id, v.title, v.who, null, v.end, v.label, v.go) : null; }
    var s = situation(m[2]), t = s && by(s.tasks, m[3]); if (!t) return null;
    var w = window_(t, planOf(profile, s.id).dates) || {};
    return asItem(id, t.t, s.title, w.start, w.end, t.end, t.go, w.start ? t.startLabel || "시작하는 날" : null);
  }
  /* 지금 챙기는 안내 항목: 알림 저장한 일정 + 날짜를 넣은 상황의 안 끝낸 할 일(날짜가 있고 안 지난 것) */
  function items(profile, todayISO) {
    need(todayISO);
    var out = [], saved = isObj(profile) && Array.isArray(profile.saved) ? profile.saved : [];
    saved.forEach(function (id) { if (/^cal:/.test(id)) { var x = item(id, profile, todayISO); if (x && x.deadline.end >= todayISO) out.push(x); } });
    G.SITUATIONS.forEach(function (s) {
      if (!planOf(profile, s.id).on) return;
      tasks(s.id, profile, todayISO).forEach(function (v) { if (!v.done && v.end && v.dday >= 0) out.push(item("do:" + s.id + ":" + v.id, profile, todayISO)); });
    });
    return out;
  }
  function isGuideId(id) { return /^(cal|do):/.test(String(id || "")); }
  /* 안내 자료를 확인한 지 오래됐는지 */
  /* law = 자동 대조 결과 {checkedAt, changed:[{law, articles, ef}]}. 최근에 대조했으면 기관 안내만 더 오래(400일) 두고 본다 */
  function stale(todayISO, law) {
    var n = D.diff(G.CHECKED, todayISO), at = isObj(law) ? String(law.checkedAt || "").slice(0, 10) : "", auto = D.isISO(at) && at > G.CHECKED && D.diff(at, todayISO) <= LAW_FRESH ? at : null;
    return { checked: G.CHECKED, days: n, old: n > (auto ? 400 : STALE_DAYS), law: auto };
  }
  /* 근거 이름(src.name)에 든 조문이 바뀌었으면 {law, articles, ef}, 아니면 null */
  function srcChange(name, law) {
    var list = isObj(law) && Array.isArray(law.changed) ? law.changed : [], parts = String(name || "").split(" · ");
    for (var i = 0; i < list.length; i++) for (var j = 0; j < parts.length; j++) {
      var c = list[i], p = parts[j].trim(); if (!isObj(c) || !c.law || p.indexOf(c.law + " ") !== 0) continue;
      var arts = p.slice(c.law.length + 1).split("·"), hit = (c.articles || []).filter(function (a) { return arts.indexOf(a) >= 0; });
      if (hit.length) return { law: c.law, articles: hit, ef: D.isISO(c.ef) ? c.ef : null };
    }
    return null;
  }
  function phone(n) { for (var i = 0; i < G.PHONES.length; i++) if (G.PHONES[i].n === n) return G.PHONES[i]; return null; }

  return { CHECKED: G.CHECKED, SITUATIONS: G.SITUATIONS, HIDDEN: G.HIDDEN, PHONES: G.PHONES, situation: situation, tasks: tasks, progress: progress, activePlans: activePlans, plan: planOf,
    setDate: setDate, setDone: setDone, clearPlan: clearPlan, schedule: schedule, calendarItem: calOne, approx: approx, setCalDone: setCalDone, calDoneUntil: doneUntil,
    item: item, items: items, isGuideId: isGuideId, stale: stale, srcChange: srcChange, phone: phone, offset: offset, STALE_DAYS: STALE_DAYS };
});
