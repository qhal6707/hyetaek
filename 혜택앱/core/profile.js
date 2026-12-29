/* Core.profile / Core.profiles — 프로필 기본값·저장·백업 검증, 가족 프로필(최대 5명).
   저장소는 localStorage 처럼 getItem/setItem/removeItem 을 가진 객체. 키는 모두 "hk.v1." 로 시작한다(SPEC 0.1). 기기 밖으로 보내지 않는다.
   v2(SPEC_v2 B): profile.v=2, label·track 추가. 저장 키는 hk.v1.profiles = {active, order, items}.
   옛 단일 키 hk.v1.profile 은 처음 읽을 때 p1 로 옮기고 지운다. profile.load/save 는 '지금 고른(활성) 프로필'을 읽고 쓴다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./region.js"), require("./vocab.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.profile = factory(root.HkCore.date, root.HkCore.region, root.HkCore.vocab); }
})(typeof self !== "undefined" ? self : this, function (D, R, V) {
  "use strict";
  var PREFIX = "hk.v1.";
  var KEY = PREFIX + "profile";            // v1 단일 프로필 키(이관 전용)
  var PROFILES_KEY = PREFIX + "profiles";  // v2 가족 프로필 묶음
  var MAX_PROFILES = 5, LABEL_MAX = 10, NOTE_MAX = 200, DEFAULT_LABEL = "나";
  // 키 목록을 못 읽는 저장소에서 전체 삭제할 때 지울 알려진 키
  var KNOWN_KEYS = [KEY, PROFILES_KEY, PREFIX + "ui", PREFIX + "checks", PREFIX + "onboarded"];

  function defaultProfile() {
    return { v: 2, label: DEFAULT_LABEL, birth: null, gender: null, sido: null, sigungu: null, incomeBand: "unknown", household: [], status: [],
      tagsDone: false,   // 상황·가구를 묻는 화면을 끝냈는지. true 면 안 고른 것은 "해당 없음"
      apply: { wantSido: [], married: false, marriage: null, ownsNow: false, lastDisposal: null, dependents: 0, hasBank: false,
        bankJoin: null, spouseJoin: null, householder: null, wonWithin5y: null, housesOwned: null },
      settings: { notifyHour: 9, quietHours: true, leadDays: [7, 1, 0] },
      saved: [], track: {}, plans: {}, updatedAt: "" };
  }

  /* 프로필 이름: 앞뒤 공백 제거, 연속 공백 하나로, 최대 10자(글자 단위). 비면 "" */
  function cleanLabel(v) {
    if (typeof v !== "string") return "";
    return Array.from(v.replace(/\s+/g, " ").trim()).slice(0, LABEL_MAX).join("");
  }

  function fail(field, why) { throw new Error("백업 파일의 '" + field + "' 값이 올바르지 않아요." + (why ? " " + why : "")); }
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function uniq(a) { var o = []; a.forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); return o; }

  /* 값 검사기: strict=true 면 틀린 값에서 throw, false 면 기본값으로 바꾼다(저장소에서 읽을 때). */
  function check(strict) {
    function bad(field, why, fallback) { if (strict) fail(field, why); return fallback; }
    return {
      date: function (v, field) { if (v === null || v === undefined || v === "") return null; return D.isISO(v) ? v : bad(field, "날짜는 YYYY-MM-DD 형식이어야 해요.", null); },
      bool: function (v, field, def) { if (v === undefined) return def; return typeof v === "boolean" ? v : bad(field, "참/거짓 값이어야 해요.", def); },
      boolOrNull: function (v, field) { if (v === undefined || v === null) return null; return typeof v === "boolean" ? v : bad(field, "참/거짓 값이어야 해요.", null); },
      int: function (v, field, def, lo, hi) {
        if (v === undefined) return def;
        return (typeof v === "number" && Math.floor(v) === v && v >= lo && v <= hi) ? v : bad(field, lo + "~" + hi + " 사이 정수여야 해요.", def);
      },
      intOrNull: function (v, field, lo, hi) {
        if (v === undefined || v === null) return null;
        return (typeof v === "number" && Math.floor(v) === v && v >= lo && v <= hi) ? v : bad(field, lo + "~" + hi + " 사이 정수여야 해요.", null);
      },
      sido: function (v, field) { if (v === undefined || v === null || v === "") return null; var n = R.normalizeSido(v); return n || bad(field, "시도 이름을 알 수 없어요.", null); },
      text: function (v, field) { if (v === undefined || v === null || v === "") return null; return typeof v === "string" ? R.normalizeSigungu(v) : bad(field, "글자여야 해요.", null); },
      enumOf: function (v, field, list, def) { if (v === undefined || v === null) return def; return list.indexOf(v) >= 0 ? v : bad(field, "알 수 없는 값이에요.", def); },
      tags: function (v, field, keys) {
        if (v === undefined || v === null) return [];
        if (!Array.isArray(v)) return bad(field, "목록이어야 해요.", []);
        var out = [];
        v.forEach(function (x) { if (keys.indexOf(x) >= 0) out.push(x); else if (strict) fail(field, "'" + x + "'은(는) 알 수 없는 항목이에요."); });
        return uniq(out);
      },
      strList: function (v, field) {
        if (v === undefined || v === null) return [];
        if (!Array.isArray(v)) return bad(field, "목록이어야 해요.", []);
        var out = [];
        v.forEach(function (x) { if (typeof x === "string" && x) out.push(x); else if (strict) fail(field, "글자 목록이어야 해요."); });
        return uniq(out);
      }
    };
  }

  /* 어떤 객체든 Profile 모양으로 맞춘다. strict 이면 틀린 값에서 한글 오류로 throw */
  function sanitize(p, strict) {
    var C = check(strict), d = defaultProfile();
    if (!isObj(p)) { if (strict) throw new Error("백업 파일 내용이 프로필 형식이 아니에요."); return d; }
    if (p.v !== undefined && p.v !== 1 && p.v !== 2) { if (strict) throw new Error("지원하지 않는 백업 버전이에요(v=" + String(p.v) + ")."); return d; }
    var a = isObj(p.apply) ? p.apply : (p.apply === undefined || p.apply === null ? {} : (strict ? fail("apply", "묶음 값이어야 해요.") : {}));
    var s = isObj(p.settings) ? p.settings : (p.settings === undefined || p.settings === null ? {} : (strict ? fail("settings", "묶음 값이어야 해요.") : {}));
    var label = p.label === undefined || p.label === null ? "" : (typeof p.label === "string" ? cleanLabel(p.label) : (strict ? fail("label", "글자여야 해요.") : ""));
    var out = {
      v: 2,
      label: label || DEFAULT_LABEL,
      birth: C.date(p.birth, "birth"),
      gender: C.enumOf(p.gender, "gender", ["M", "F"], null),
      sido: C.sido(p.sido, "sido"),
      sigungu: C.text(p.sigungu, "sigungu"),
      incomeBand: C.enumOf(p.incomeBand, "incomeBand", V.INCOME_BANDS.concat(["unknown"]), "unknown"),
      household: C.tags(p.household, "household", V.HOUSEHOLD_KEYS),
      status: C.tags(p.status, "status", V.STATUS_KEYS),
      tagsDone: C.bool(p.tagsDone, "tagsDone", false),
      apply: {
        wantSido: C.strList(a.wantSido, "apply.wantSido").map(function (x) { return C.sido(x, "apply.wantSido"); }).filter(Boolean),
        married: C.bool(a.married, "apply.married", false),
        marriage: C.date(a.marriage, "apply.marriage"),
        ownsNow: C.bool(a.ownsNow, "apply.ownsNow", false),
        lastDisposal: C.date(a.lastDisposal, "apply.lastDisposal"),
        dependents: C.int(a.dependents, "apply.dependents", 0, 0, 30),
        hasBank: C.bool(a.hasBank, "apply.hasBank", false),
        bankJoin: C.date(a.bankJoin, "apply.bankJoin"),
        spouseJoin: C.date(a.spouseJoin, "apply.spouseJoin"),
        householder: C.boolOrNull(a.householder, "apply.householder"),
        wonWithin5y: C.boolOrNull(a.wonWithin5y, "apply.wonWithin5y"),
        housesOwned: C.intOrNull(a.housesOwned, "apply.housesOwned", 0, 99)
      },
      settings: {
        notifyHour: C.int(s.notifyHour, "settings.notifyHour", 9, 0, 23),
        quietHours: true,   // SPEC: 야간(21~08시) 발송 안 함은 고정
        leadDays: (function () {
          if (s.leadDays === undefined || s.leadDays === null) return d.settings.leadDays.slice();
          if (!Array.isArray(s.leadDays)) { if (strict) fail("settings.leadDays", "0~60 사이 정수 목록이어야 해요."); return d.settings.leadDays.slice(); }
          var ok = s.leadDays.filter(function (n) { return typeof n === "number" && Math.floor(n) === n && n >= 0 && n <= 60; });
          if (strict && ok.length !== s.leadDays.length) fail("settings.leadDays", "0~60 사이 정수 목록이어야 해요.");
          return uniq(ok).sort(function (x, y) { return y - x; });
        })()
      },
      saved: C.strList(p.saved, "saved"),
      track: sanitizeTrack(p.track, strict, C),
      plans: sanitizePlans(p.plans, strict, C),
      updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : ""
    };
    out.apply.wantSido = uniq(out.apply.wantSido);
    return out;
  }

  /* track = { [항목id]: { s: 상태, n: 메모(최대 200자), at: "YYYY-MM-DD"|null } }.
     읽을 때(strict=false)는 틀린 항목을 버리고, 백업 복원(strict)에서는 한글 오류로 멈춘다. 메모가 길면 잘라 둔다. */
  function sanitizeTrack(t, strict, C) {
    var out = {};
    if (t === undefined || t === null) return out;
    if (!isObj(t)) { if (strict) fail("track", "묶음 값이어야 해요."); return out; }
    Object.keys(t).sort().forEach(function (id) {
      var e = t[id], f = "track." + id;
      if (!id || id.length > 200) { if (strict) fail("track", "항목 id 가 올바르지 않아요."); return; }
      if (!isObj(e)) { if (strict) fail(f, "묶음 값이어야 해요."); return; }
      if (V.TRACK_STATES.indexOf(e.s) < 0) { if (strict) fail(f + ".s", "알 수 없는 진행 상태예요."); return; }
      var n = e.n === undefined || e.n === null ? "" : e.n;
      if (typeof n !== "string") { if (strict) fail(f + ".n", "글자여야 해요."); n = ""; }
      out[id] = { s: e.s, n: Array.from(n).slice(0, NOTE_MAX).join(""), at: C.date(e.at, f + ".at") };
    });
    return out;
  }

  /* plans = { [상황 id]: { dates: {칸: "YYYY-MM-DD"}, done: [할 일 id], at } } — 상황별 할 일(core/guide.js). 모르는 모양은 버린다(백업 복원에서는 오류) */
  var KEY_RE = /^[a-z][a-z0-9-]{0,30}$/;
  function sanitizePlans(t, strict, C) {
    var out = {};
    if (t === undefined || t === null) return out;
    if (!isObj(t)) { if (strict) fail("plans", "묶음 값이어야 해요."); return out; }
    Object.keys(t).sort().forEach(function (id) {
      var e = t[id], f = "plans." + id;
      if (!KEY_RE.test(id)) { if (strict) fail("plans", "상황 이름이 올바르지 않아요."); return; }
      if (!isObj(e)) { if (strict) fail(f, "묶음 값이어야 해요."); return; }
      var dates = {}, src = isObj(e.dates) ? e.dates : {};
      Object.keys(src).forEach(function (k) { if (KEY_RE.test(k)) { var d = C.date(src[k], f + ".dates." + k); if (d) dates[k] = d; } });
      out[id] = { dates: dates, done: C.strList(e.done, f + ".done").filter(function (x) { return KEY_RE.test(x); }).slice(0, 60), at: C.date(e.at, f + ".at") };
    });
    return out;
  }

  /* ---------------- 가족 프로필 저장소 ---------------- */
  function getRaw(storage, k) { try { return storage ? storage.getItem(k) : null; } catch (e) { return null; } }
  function parseOrNull(raw) { if (!raw) return null; try { return JSON.parse(raw); } catch (e) { return null; } }
  function validId(id) { return typeof id === "string" && /^[A-Za-z0-9_-]{1,20}$/.test(id); }
  function single(p) { return { active: "p1", order: ["p1"], items: { p1: p } }; }

  /* 저장된 묶음을 정리한다: 틀린 항목은 버리고, 순서·활성 id 를 맞추고, 최대 5명. 비면 p1 기본 프로필 하나 */
  function normalizeStore(obj) {
    if (!isObj(obj) || !isObj(obj.items)) return single(defaultProfile());
    var items = {}, ids = Object.keys(obj.items).filter(function (id) { return validId(id) && isObj(obj.items[id]); });
    var order = (Array.isArray(obj.order) ? obj.order : []).filter(function (id, i, a) { return ids.indexOf(id) >= 0 && a.indexOf(id) === i; });
    ids.sort().forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    order = order.slice(0, MAX_PROFILES);
    order.forEach(function (id) { items[id] = sanitize(obj.items[id], false); });
    if (!order.length) return single(defaultProfile());
    return { active: order.indexOf(obj.active) >= 0 ? obj.active : order[0], order: order, items: items };
  }
  function writeStore(storage, st) { storage.setItem(PROFILES_KEY, JSON.stringify(st)); }

  /* 묶음 읽기. 묶음이 없고 옛 키(hk.v1.profile)가 있으면 p1 로 옮겨 저장하고 옛 키를 지운다(저장이 성공했을 때만 지움).
     둘 다 없으면 저장하지 않은 기본 묶음(p1 '나')을 돌려준다. */
  function readStore(storage) {
    var cur = parseOrNull(getRaw(storage, PROFILES_KEY));
    if (cur !== null) return normalizeStore(cur);
    var legacyRaw = getRaw(storage, KEY);
    if (!legacyRaw) return single(defaultProfile());
    var legacy = parseOrNull(legacyRaw);
    var st = single(legacy === null ? defaultProfile() : sanitize(legacy, false));
    try { writeStore(storage, st); storage.removeItem(KEY); } catch (e) { /* 못 쓰는 저장소면 읽기만 */ }
    return st;
  }
  function needStorage(storage) { if (!storage || typeof storage.setItem !== "function") throw new Error("저장 공간을 쓸 수 없어요."); }
  function needId(st, id) { if (!Object.prototype.hasOwnProperty.call(st.items, id)) throw new Error("그 프로필을 찾지 못했어요."); }
  function stamp(p, stampISO) { p.updatedAt = stampISO || D.nowStamp(); return p; }   // 시각을 안 주면 [UI 전용] 시계

  /* 목록: [{id, label, age|null, sido|null}] (order 순서). todayISO 를 안 주면 [UI 전용] 기기 날짜로 나이를 센다 */
  function plist(storage, todayISO) {
    var st = readStore(storage), today = D.isISO(todayISO) ? todayISO : D.todayLocal();
    return st.order.map(function (id) {
      var p = st.items[id];
      return { id: id, label: p.label, age: p.birth ? D.ageOn(p.birth, today) : null, sido: p.sido || null };
    });
  }
  function pactive(storage) { var st = readStore(storage); return { id: st.active, profile: sanitize(st.items[st.active], false) }; }
  function switchTo(storage, id) {
    needStorage(storage);
    var st = readStore(storage); needId(st, id);
    st.active = id; writeStore(storage, st);
    return { id: id, profile: sanitize(st.items[id], false) };
  }
  /* 빈 프로필을 만들고 그 프로필로 전환한다(온보딩으로 이어지게). 새 id 를 돌려준다 */
  function add(storage, label) {
    needStorage(storage);
    var st = readStore(storage), name = cleanLabel(label);
    if (!name) throw new Error("이름을 입력해 주세요. 예: 어머니");
    if (st.order.length >= MAX_PROFILES) throw new Error("가족 프로필은 " + MAX_PROFILES + "명까지 만들 수 있어요.");
    var n = 1; while (Object.prototype.hasOwnProperty.call(st.items, "p" + n)) n++;
    var id = "p" + n, p = defaultProfile(); p.label = name;
    st.items[id] = p; st.order.push(id); st.active = id;
    writeStore(storage, st);
    return id;
  }
  function rename(storage, id, label) {
    needStorage(storage);
    var st = readStore(storage); needId(st, id);
    var name = cleanLabel(label);
    if (!name) throw new Error("이름을 입력해 주세요. 예: 어머니");
    st.items[id].label = name; writeStore(storage, st);
    return name;
  }
  /* 지우고 남은 활성 id 를 돌려준다. 마지막 한 명은 지우지 않는다 */
  function remove(storage, id) {
    needStorage(storage);
    var st = readStore(storage); needId(st, id);
    if (st.order.length <= 1) throw new Error("마지막 남은 프로필은 지울 수 없어요. 모든 정보를 지우려면 '전체 삭제'를 쓰세요.");
    delete st.items[id];
    st.order = st.order.filter(function (x) { return x !== id; });
    if (st.active === id) st.active = st.order[0];
    writeStore(storage, st);
    return st.active;
  }
  /* 활성 프로필 저장. 정리된 프로필을 돌려준다 */
  function saveActive(storage, profile, stampISO) {
    needStorage(storage);
    var st = readStore(storage), p = stamp(sanitize(profile, false), stampISO);
    st.items[st.active] = p; writeStore(storage, st);
    return p;
  }
  /* hk.v1.* 키를 전부 지운다(전체 삭제). 키 목록을 못 읽는 저장소면 알려진 키(KNOWN_KEYS)만 */
  function clearAll(storage) {
    var keys = [];
    if (storage && typeof storage.length === "number" && typeof storage.key === "function") {
      for (var i = 0; i < storage.length; i++) { var k = storage.key(i); if (k && k.indexOf(PREFIX) === 0) keys.push(k); }
    } else keys = KNOWN_KEYS.slice();
    keys.forEach(function (k) { storage.removeItem(k); });
    return keys.length;
  }

  /* ---------------- v1 호환 API(활성 프로필 대상) ---------------- */
  function load(storage) { return pactive(storage).profile; }
  /* stampISO 를 주지 않으면 [UI 전용] 시계로 updatedAt 을 찍는다 */
  function save(profile, storage, stampISO) { return saveActive(storage, profile, stampISO); }
  /* v1 과 같은 '전체 삭제'(hk.v1.* 전부). 한 사람만 지우려면 profiles.remove */
  function clear(storage) { return clearAll(storage); }

  function exportJson(profile) { return JSON.stringify(sanitize(profile, false), null, 2); }

  /* v1·v2 백업을 모두 받는다. 결과는 항상 v2 */
  function importJson(text) {
    var obj;
    if (typeof text !== "string" || !text.trim()) throw new Error("백업 파일이 비어 있어요.");
    try { obj = JSON.parse(text); } catch (e) { throw new Error("백업 파일을 읽지 못했어요. JSON 형식이 아니에요."); }
    if (!isObj(obj)) throw new Error("백업 파일 내용이 프로필 형식이 아니에요.");
    if (obj.v !== 1 && obj.v !== 2) throw new Error(obj.v === undefined ? "이 앱의 백업 파일이 아니에요." : "지원하지 않는 백업 버전이에요(v=" + String(obj.v) + ").");
    return sanitize(obj, true);
  }

  var profiles = { KEY: PROFILES_KEY, MAX: MAX_PROFILES, list: plist, active: pactive, switchTo: switchTo, add: add, rename: rename,
    remove: remove, saveActive: saveActive, clearAll: clearAll };

  return { KEY: KEY, PROFILES_KEY: PROFILES_KEY, PREFIX: PREFIX, LABEL_MAX: LABEL_MAX, NOTE_MAX: NOTE_MAX, defaultProfile: defaultProfile,
    sanitize: sanitize, cleanLabel: cleanLabel, load: load, save: save, clear: clear,
    exportJson: exportJson, importJson: importJson, ageOn: D.ageOn, profiles: profiles };
});
