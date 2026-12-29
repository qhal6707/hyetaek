/* Core.home.digest / Core.match.hints / Core.whatIf — '오늘' 탭에 필요한 요약.
   모든 날짜 계산은 Core.date 로만 하고, 오늘 날짜는 인자(todayISO)로 받는다(시계를 읽지 않는다).
   문구 규칙(SPEC 0.2): 후보는 '해당될 수 있어요/확인이 필요해요' 두 단계뿐, 금액 합계·가능성 표현 없음. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./date.js"), require("./match.js"), require("./calendar.js"), require("./track.js"));
  } else {
    var H = root.HkCore || {};
    root.HkCore = H; H.home = factory(H.date, H.match, H.calendar, H.track);
  }
})(typeof self !== "undefined" ? self : this, function (D, M, C, T) {
  "use strict";
  var WEEK = 7, MONTH = 30, LIST_MAX = 10, TOP_MAX = 3;

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function needToday(t) { if (!D.isISO(t)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD"); }
  function stateOf(p, id) { var t = isObj(p) && isObj(p.track) ? p.track[id] : null; return isObj(t) && T.STATES.indexOf(t.s) >= 0 ? t.s : null; }
  function deepCopy(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }

  /* ---------------- 비어 있는 조건 → 정확도 힌트 ---------------- */
  var FIELDS = [
    { field: "birth", label: "나이", need: M.NEEDS.age, empty: function (p) { return !p.birth; } },
    { field: "sido", label: "사는 곳", need: M.NEEDS.sido, empty: function (p) { return !p.sido; } },
    { field: "incomeBand", label: "소득 구간", need: M.NEEDS.income, empty: function (p) { return !p.incomeBand || p.incomeBand === "unknown"; } },
    { field: "household", label: "가구 상황", need: M.NEEDS.household, empty: function (p) { return !arr(p.household).length && p.tagsDone !== true; } },
    { field: "status", label: "내 상황", need: M.NEEDS.status, empty: function (p) { return !arr(p.status).length && p.tagsDone !== true; } },
    { field: "gender", label: "성별", need: M.NEEDS.gender, empty: function (p) { return !p.gender; } }
  ];

  /* gain = 지금 결과 중 '이 조건을 넣으면 더 정확해져요'(needs)에 그 조건이 걸린 혜택 수 = 넣으면 판정이 바뀔 수 있는 혜택 수 */
  function hintsFrom(p, results) {
    var out = [];
    FIELDS.forEach(function (f, order) {
      if (!f.empty(p)) return;
      var hit = results.filter(function (r) { return r.needs.indexOf(f.need) >= 0; });
      out.push({ field: f.field, label: f.label, gain: hit.length, sample: hit.slice(0, 3).map(function (r) { return r.benefit.name; }), _o: order });
    });
    out.sort(function (a, b) { return b.gain - a.gain || a._o - b._o; });
    out.forEach(function (h) { delete h._o; });
    return out;
  }
  /* Core.match.hints(profile, benefits, todayISO) → [{field, label, gain, sample}] (비어 있는 조건만, gain 큰 순) */
  function hints(profile, benefits, todayISO) {
    needToday(todayISO);
    var p = isObj(profile) ? profile : {};
    return hintsFrom(p, M.match(p, benefits, todayISO));
  }
  function hintText(gain) { return gain > 0 ? "이 조건을 넣으면 " + gain + "개가 더 정확해져요" : "넣어 두면 새 혜택도 더 정확히 맞춰 볼 수 있어요"; }

  /* ---------------- 조건 바꿔보기(가정) ---------------- */
  function counts(results) {
    var c = { maybe: 0, check: 0, total: results.length };
    results.forEach(function (r) { c[r.level]++; });
    return c;
  }
  /* patch 를 덮어쓴 새 프로필(원본은 그대로). apply 는 한 단계 안쪽까지 합친다.
     sido 만 바꾸고 sigungu 를 안 주면 sigungu 는 비운다(예전 시군구가 새 시도와 맞지 않으므로) */
  function applyPatch(profile, patch) {
    var p = deepCopy(isObj(profile) ? profile : {}) || {}, x = isObj(patch) ? deepCopy(patch) : {};
    Object.keys(x).forEach(function (k) {
      if (k === "apply" && isObj(x.apply)) p.apply = Object.assign({}, isObj(p.apply) ? p.apply : {}, x.apply);
      else p[k] = x[k];
    });
    if (Object.prototype.hasOwnProperty.call(x, "sido") && !Object.prototype.hasOwnProperty.call(x, "sigungu") && x.sido !== (profile || {}).sido) p.sigungu = null;
    return p;
  }
  /* whatIf(profile, benefits, todayISO, patch) → {before, after, gained, lost, upgraded, downgraded}
     gained/lost = 새로 나타난/사라진 결과(MatchResult), upgraded/downgraded = 둘 다 있는데 단계가 바뀐 것(after 쪽 결과) */
  function whatIf(profile, benefits, todayISO, patch) {
    needToday(todayISO);
    var before = M.match(profile || {}, benefits, todayISO);
    var after = M.match(applyPatch(profile, patch), benefits, todayISO);
    var bi = {}, ai = {};
    before.forEach(function (r) { bi[r.benefit.id] = r; });
    after.forEach(function (r) { ai[r.benefit.id] = r; });
    return {
      before: counts(before), after: counts(after),
      gained: after.filter(function (r) { return !bi.hasOwnProperty(r.benefit.id); }),
      lost: before.filter(function (r) { return !ai.hasOwnProperty(r.benefit.id); }),
      upgraded: after.filter(function (r) { var b = bi[r.benefit.id]; return b && b.level === "check" && r.level === "maybe"; }),
      downgraded: after.filter(function (r) { var b = bi[r.benefit.id]; return b && b.level === "maybe" && r.level === "check"; })
    };
  }
  /* "소득 구간이 한 단계 낮다면?" 버튼용 patch. 소득 구간을 모르거나 이미 가장 낮으면 null */
  var BANDS = ["b50", "b75", "b100", "b200", "b200p"];
  function incomeStep(profile, delta) {
    var i = BANDS.indexOf(profile && profile.incomeBand), j = i + (delta | 0);
    return i < 0 || j < 0 || j >= BANDS.length || j === i ? null : { incomeBand: BANDS[j] };
  }

  /* ---------------- 오늘 요약 ---------------- */
  /* 이벤트를 '오늘 기준으로 챙길 날짜'로: 아직 안 온 날은 그날, 이미 시작한 접수 기간은 끝나는 날(진행 중), 다 지났으면 null */
  function dueDate(e, todayISO) {
    if (e.date >= todayISO) return e.date;
    if (e.kind !== "benefit-start" && e.kind !== "apply-winner" && D.isISO(e.end) && e.end >= todayISO) return e.end;
    return null;
  }
  var STATE_ORDER = { preparing: 0, interested: 1, waiting: 2, applied: 3 };

  /* extras = 안내 항목(Core.guide.items): 챙기는 것으로 보고 날짜만 함께 보여 준다. 혜택 후보(맞춤 판정)에는 넣지 않는다 */
  function digest(profile, benefits, announcements, todayISO, extras) {
    needToday(todayISO);
    var p = isObj(profile) ? profile : {};
    var bs = arr(benefits).filter(isObj), as = arr(announcements).filter(isObj);
    var byId = {};
    as.forEach(function (a) { if (typeof a.id === "string") byId[a.id] = a; });
    bs.forEach(function (b) { if (typeof b.id === "string") byId[b.id] = b; });
    var saved = arr(p.saved).filter(function (x) { return typeof x === "string"; });
    var trackIds = isObj(p.track) ? Object.keys(p.track).sort() : [];

    var ex = arr(extras).filter(function (x) { return isObj(x) && typeof x.id === "string"; });
    ex.forEach(function (x) { byId[x.id] = x; });

    // 우선 항목: 저장했거나 진행 중(관심~결과 기다림). 끝났어요·관심 없어요는 뺀다
    var prio = [];
    saved.concat(trackIds).forEach(function (id) {
      var st = stateOf(p, id);
      if (st === "done" || st === "skip") return;
      if (saved.indexOf(id) < 0 && !T.isActive(st)) return;
      if (prio.indexOf(id) < 0 && byId[id]) prio.push(id);
    });

    ex.forEach(function (x) { if (prio.indexOf(x.id) < 0) prio.push(x.id); });

    var results = M.match(p, bs, todayISO);
    var entries = [], seen = {};
    function push(e, isPrio) {
      var due = dueDate(e, todayISO);
      if (!due) return;
      var k = e.id + "|" + e.kind + "|" + due;
      if (seen[k]) return;
      seen[k] = true;
      entries.push({ kind: e.kind, id: e.id, title: e.name, label: e.label, date: due, dday: D.diff(todayISO, due),
        saved: saved.indexOf(e.id) >= 0, state: stateOf(p, e.id), _prio: isPrio });
    }
    prio.forEach(function (id) { C.itemEvents(byId[id], p).forEach(function (e) { push(e, true); }); });
    results.forEach(function (r) {   // 그다음 '해당될 수 있어요' 후보의 마감일
      if (r.level !== "maybe" || prio.indexOf(r.benefit.id) >= 0) return;
      var st = stateOf(p, r.benefit.id);
      if (st === "skip" || st === "done") return;
      C.itemEvents(r.benefit, p).forEach(function (e) { if (e.kind === "benefit-deadline") push(e, false); });
    });

    function pick(lo, hi) {
      var xs = entries.filter(function (e) { return e.dday >= lo && e.dday <= hi; });
      xs.sort(function (a, b) { return (b._prio - a._prio) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.kind < b.kind ? -1 : 1); });
      xs = xs.slice(0, LIST_MAX);
      xs.sort(function (a, b) { return (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || (b._prio - a._prio) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || (a.kind < b.kind ? -1 : 1); });
      return xs;
    }
    var thisWeek = pick(0, WEEK), soon = pick(WEEK + 1, MONTH);

    // 긴급 배너: 오늘·내일 날짜가 있으면 urgent, 아니면 이번 주에 저장·진행 항목 일정이 있을 때 info
    var banner = null, parts = [];
    [0, 1].forEach(function (d) {
      var xs = thisWeek.filter(function (e) { return e.dday === d; });
      if (!xs.length) return;
      var dl = xs.filter(function (e) { return e.kind === "benefit-deadline"; }).length;
      var noun = dl === xs.length ? "마감" : dl === 0 ? "일정" : "마감·일정";
      parts.push((d === 0 ? "오늘 " : "내일 ") + noun + " " + xs.length + "건");
    });
    if (parts.length) banner = { tone: "urgent", text: parts.join(" · ") + "이 있어요" };
    else {
      var mine = thisWeek.filter(function (e) { return e._prio; }).length;
      if (mine) banner = { tone: "info", text: "이번 주 챙길 일정 " + mine + "건이 있어요" };
    }

    var top = results.filter(function (r) {
      var st = stateOf(p, r.benefit.id);
      return st !== "skip" && st !== "applied" && st !== "waiting" && st !== "done";
    }).slice(0, TOP_MAX);

    // 진행 중 요약과 '다음에 할 것' 하나: 가장 가까운 날짜가 있는 것 → 상태 순서(준비 중 > 관심 > 결과 기다림 > 신청함) → id
    var next = null, cand = [];
    trackIds.forEach(function (id) {
      var st = stateOf(p, id);
      if (!T.isActive(st) || !byId[id]) return;
      var due = null;
      C.itemEvents(byId[id], p).forEach(function (e) { var d = dueDate(e, todayISO); if (d && (!due || d < due)) due = d; });
      cand.push({ id: id, st: st, due: due });
    });
    cand.sort(function (a, b) {
      if (!!a.due !== !!b.due) return a.due ? -1 : 1;
      if (a.due && a.due !== b.due) return a.due < b.due ? -1 : 1;
      return (STATE_ORDER[a.st] - STATE_ORDER[b.st]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    if (cand.length) next = { id: cand[0].id, title: byId[cand[0].id].name, state: cand[0].st };

    var h = hintsFrom(p, results), total = FIELDS.length, filled = total - h.length;
    var clean = function (xs) { return xs.map(function (e) { var o = {}; Object.keys(e).forEach(function (k) { if (k !== "_prio") o[k] = e[k]; }); return o; }); };
    return {
      thisWeek: clean(thisWeek), soon: clean(soon), top: top,
      progress: { counts: T.summary(p), next: next },
      completeness: { pct: Math.round(filled / total * 100), filled: filled, total: total,
        missing: h.map(function (x) { return { field: x.field, label: x.label, gain: x.gain, hint: hintText(x.gain) }; }) },
      banner: banner
    };
  }

  return { digest: digest, hints: hints, whatIf: whatIf, applyPatch: applyPatch, incomeStep: incomeStep, FIELDS: FIELDS.map(function (f) { return { field: f.field, label: f.label }; }) };
});
