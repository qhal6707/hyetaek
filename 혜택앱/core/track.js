/* Core.track — 신청 진행 상태(관심 있어요 → 준비하는 중 → 신청했어요 → 결과 기다려요 → 끝났어요, 그리고 관심 없어요).
   profile.track[id] = { s, n, at }. 저장(saved)과는 따로 움직인다. 모든 함수는 원래 프로필을 바꾸지 않고 새 프로필을 돌려준다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./vocab.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.track = factory(root.HkCore.date, root.HkCore.vocab); }
})(typeof self !== "undefined" ? self : this, function (D, V) {
  "use strict";
  var STATES = V.TRACK_STATES.slice();                 // ["interested","preparing","applied","waiting","done","skip"]
  var ACTIVE = ["interested", "preparing", "applied", "waiting"];   // '진행 중'
  var COUNT_KEYS = ["interested", "preparing", "applied", "waiting", "done"];
  var LABELS = {};
  STATES.forEach(function (s) { LABELS[s] = V.TRACK[s]; });
  /* 다음 단계 버튼 문구(동사형). 끝났어요는 다음 단계가 없어 null */
  var NEXT = { interested: "준비 시작하기", preparing: "신청했다고 표시하기", applied: "결과 기다리는 중으로 바꾸기",
    waiting: "끝났다고 표시하기", done: null, skip: "다시 관심 두기" };
  /* 그 버튼을 누르면 바뀔 상태 */
  var NEXT_STATE = { interested: "preparing", preparing: "applied", applied: "waiting", waiting: "done", done: null, skip: "interested" };
  var NOTE_MAX = 200;

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function copyProfile(p) {
    var out = {};
    Object.keys(isObj(p) ? p : {}).forEach(function (k) { out[k] = p[k]; });
    var t = isObj(out.track) ? out.track : {}, nt = {};
    Object.keys(t).forEach(function (id) { if (isObj(t[id])) nt[id] = { s: t[id].s, n: t[id].n, at: t[id].at }; });
    out.track = nt;
    return out;
  }

  /* set(profile, id, state, note?, todayISO). note 를 안 주면(undefined) 기존 메모 유지, 문자열이면 바꿈(최대 200자).
     편의상 set(profile, id, state, todayISO) 처럼 네 개만 주고 네 번째가 날짜면 그것을 todayISO 로 본다. */
  function set(profile, id, state, note, todayISO) {
    if (todayISO === undefined && typeof note === "string" && D.isISO(note) && arguments.length === 4) { todayISO = note; note = undefined; }
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    if (typeof id !== "string" || !id) throw new Error("항목 id 가 필요해요.");
    if (STATES.indexOf(state) < 0) throw new Error("알 수 없는 진행 상태예요: " + String(state));
    if (note !== undefined && note !== null && typeof note !== "string") throw new Error("메모는 글자여야 해요.");
    var p = copyProfile(profile), prev = p.track[id];
    var n = typeof note === "string" ? note : (prev && typeof prev.n === "string" ? prev.n : "");
    p.track[id] = { s: state, n: Array.from(n).slice(0, NOTE_MAX).join(""), at: todayISO };
    return p;
  }
  function get(profile, id) {
    var t = isObj(profile) && isObj(profile.track) ? profile.track : {};
    var e = Object.prototype.hasOwnProperty.call(t, id) ? t[id] : null;
    return isObj(e) && STATES.indexOf(e.s) >= 0 ? { s: e.s, n: typeof e.n === "string" ? e.n : "", at: e.at || null } : null;
  }
  function clear(profile, id) {
    var p = copyProfile(profile);
    delete p.track[id];
    return p;
  }
  /* 상태별 개수 {interested, preparing, applied, waiting, done} (skip 은 세지 않음) */
  function summary(profile) {
    var c = {};
    COUNT_KEYS.forEach(function (k) { c[k] = 0; });
    var t = isObj(profile) && isObj(profile.track) ? profile.track : {};
    Object.keys(t).forEach(function (id) { var e = t[id]; if (isObj(e) && c.hasOwnProperty(e.s)) c[e.s]++; });
    return c;
  }
  function isActive(state) { return ACTIVE.indexOf(state) >= 0; }
  function stateOf(profile, id) { var e = get(profile, id); return e ? e.s : null; }

  return { STATES: STATES, ACTIVE: ACTIVE, LABELS: LABELS, NEXT: NEXT, NEXT_STATE: NEXT_STATE, NOTE_MAX: NOTE_MAX,
    set: set, get: get, clear: clear, summary: summary, isActive: isActive, stateOf: stateOf };
});
