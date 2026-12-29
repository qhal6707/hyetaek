/* 앱 상태: 가족 프로필(localStorage hk.v1.*), 화면 설정, 진행 상태, 데이터 불러오기, Core 호출 어댑터.
   Core 응답 모양이 조금 달라도 화면이 깨지지 않게 여기서 한 번 맞춘다. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, Core = root.Core;
  var LS = (function () { try { var k = "hk.v1.__t"; root.localStorage.setItem(k, "1"); root.localStorage.removeItem(k); return root.localStorage; } catch (e) { return null; } })();
  var MEM = {}; var store = LS || { getItem: function (k) { return k in MEM ? MEM[k] : null; }, setItem: function (k, v) { MEM[k] = String(v); }, removeItem: function (k) { delete MEM[k]; }, key: function (i) { return Object.keys(MEM)[i]; }, get length() { return Object.keys(MEM).length; } };
  var K_ONB = "hk.v1.onboarded", K_CHECKS = "hk.v1.checks";

  var subs = {};
  HK.on = function (ev, fn) { (subs[ev] = subs[ev] || []).push(fn); };
  HK.emit = function (ev, x) { (subs[ev] || []).forEach(function (fn) { try { fn(x); } catch (e) { root.console && console.error(e); } }); };

  var LABEL = {
    household: { child: "아이를 키워요", single: "1인 가구", single_parent: "한부모 가족", grandparent: "조손 가족", multi_child: "다자녀 가구", multicultural: "다문화 가족", no_house: "무주택", newcomer: "최근 전입" },
    status: { youth: "청년", worker: "직장인·근로자", jobseeker: "구직 중", student: "학생", founder: "창업·자영업", pregnant: "임신 중", birth: "출산·입양", infertility: "난임", disabled: "장애", veteran: "보훈 대상", farmer: "농어업인", illness: "질병·치료 중", senior: "만 65세 이상" },
    income: { b50: "중위소득 50% 이하", b75: "중위소득 51~75%", b100: "중위소득 76~100%", b200: "중위소득 101~200%", b200p: "중위소득 200% 초과", unknown: "모르겠어요" },
    gender: { F: "여성", M: "남성" },
    source: { gov24: "공공서비스(혜택) 정보", welfare_central: "중앙부처 복지서비스", welfare_local: "지자체 복지서비스", scholar: "장학금 정보", youth: "청년정책 정보", notice: "앱에서 정리한 정부 발표" }
  };
  var TRACK_ORDER = ["preparing", "applied", "waiting", "interested", "done", "skip"];
  var TRACK_FALLBACK = { interested: "관심 있어요", preparing: "준비하는 중", applied: "신청했어요", waiting: "결과 기다려요", done: "끝났어요", skip: "관심 없어요" };
  /* 프로필 조건 → 입력 단계(#/edit/N) */
  var FIELD_STEP = { birth: 1, gender: 1, sido: 2, sigungu: 2, household: 3, status: 3, incomeBand: 4, income: 4 };

  var S = HK.S = {
    LABEL: LABEL, store: store, persistent: !!LS, TRACK_ORDER: TRACK_ORDER, FIELD_STEP: FIELD_STEP,
    today: u.todayISO(),
    demo: root.HK_DEMO || null,
    profile: null, pid: null, hasProfile: false,
    ui: { textScale: 1, contrast: "normal", simple: false },
    data: { status: "idle", meta: null, benefits: [], anns: [], wins: [], stale: null, skipped: 0, error: "" },
    _m: null, _mk: ""
  };
  function safe(fn) { try { return fn(); } catch (e) { root.console && console.info("Core 호출 실패:", e && e.message); return null; } }
  S.safe = safe;
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  /* ---- 화면 설정(앱 공통) ---- */
  S.loadUi = function () {
    var x = safe(function () { return Core.ui.load(store); }) || {};
    S.ui = { textScale: [1, 2, 3].indexOf(x.textScale) >= 0 ? x.textScale : 1, contrast: x.contrast === "high" ? "high" : "normal", simple: x.simple === true };
    S.applyUi(); return S.ui;
  };
  S.setUi = function (patch) {
    for (var k in patch) S.ui[k] = patch[k];
    safe(function () { return Core.ui.save(store, S.ui); });
    S.applyUi(); HK.emit("ui", patch);
  };
  S.applyUi = function () {
    var de = document.documentElement;
    de.classList.remove("ts-1", "ts-2", "ts-3"); de.classList.add("ts-" + S.ui.textScale);
    de.classList.toggle("hc", S.ui.contrast === "high");
    de.classList.toggle("simple", !!S.ui.simple);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", S.ui.contrast === "high" ? "#F7F7F7" : "#F3F4F6");
  };

  /* ---- 프로필(활성 가족 프로필) ---- */
  function normalize(p) {
    var d = Core.profile.defaultProfile();
    p = p || d;
    p.apply = p.apply || d.apply; p.settings = p.settings || d.settings;
    p.household = p.household || []; p.status = p.status || []; p.saved = p.saved || [];
    p.apply.wantSido = p.apply.wantSido || [];
    if (!Array.isArray(p.settings.leadDays)) p.settings.leadDays = [7, 1, 0];
    if (p.settings.notifyHour == null) p.settings.notifyHour = 9;
    if (!p.label) p.label = "나";
    if (!p.track || typeof p.track !== "object") p.track = {};
    if (!p.plans || typeof p.plans !== "object") p.plans = {};
    return p;
  }
  S.loadProfile = function () {
    var a = safe(function () { return Core.profiles.active(store); });
    S.pid = a && a.id || "p1";
    S.profile = normalize(a && a.profile ? a.profile : null);
    S.hasProfile = S.onboarded();
    S._mk = "";
    return S.profile;
  };
  S.saveProfile = function (p) {
    if (p) S.profile = normalize(p);
    try { var r = Core.profiles.saveActive(store, S.profile); if (r && typeof r === "object" && r.v) S.profile = normalize(r); }
    catch (e) { u.toast("저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요."); }
    S.hasProfile = true; S._mk = ""; HK.emit("profile"); S.syncNative();
  };
  S.profiles = function () { return safe(function () { return Core.profiles.list(store, S.today); }) || [{ id: S.pid, label: S.profile.label, age: S.age(), sido: S.profile.sido }]; };
  S.switchProfile = function (id) {
    if (id === S.pid) return;
    try { Core.profiles.switchTo(store, id); } catch (e) { u.toast((e && e.message) || "바꾸지 못했어요."); return; }
    S.loadProfile(); HK.emit("profile");
    u.toast(S.profile.label + " 정보로 바꿨어요.");
  };
  S.addProfile = function (label) { var id = Core.profiles.add(store, label); Core.profiles.switchTo(store, id); S.loadProfile(); HK.emit("profile"); return id; };
  S.renameProfile = function (id, label) { Core.profiles.rename(store, id, label); if (id === S.pid) S.loadProfile(); HK.emit("profile"); };
  S.removeProfile = function (id) { Core.profiles.remove(store, id); S.loadProfile(); HK.emit("profile"); };
  S.isFamily = function () { return S.profiles().length > 1; };
  S.whoLabel = function () { return S.profile.label || "나"; };

  S.onboarded = function () { return store.getItem(K_ONB) === "1"; };
  S.setOnboarded = function () { store.setItem(K_ONB, "1"); };
  S.draft = function () { return clone(S.profile); };
  S.clearAll = function () {
    try { Core.profiles.clearAll(store); } catch (e) { /* 아래에서 함께 지움 */ }
    var keys = []; for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k && k.indexOf("hk.v1.") === 0) keys.push(k); }
    keys.forEach(function (k) { store.removeItem(k); });
    S.loadProfile(); S.hasProfile = false; S._mk = "";
    S.ui = { textScale: 1, contrast: "normal", simple: false }; S.applyUi();
    HK.emit("profile");
  };
  S.age = function () { try { return S.profile.birth ? Core.profile.ageOn(S.profile.birth, S.today) : null; } catch (e) { return null; } };
  S.applyCtx = function () { var a = {}, x = S.profile.apply || {}; for (var k in x) a[k] = x[k]; a.sido = S.profile.sido; a.sigungu = S.profile.sigungu; return a; };

  /* ---- 저장(알림 걸기) ---- */
  S.isSaved = function (id) { return S.profile.saved.indexOf(id) >= 0; };
  S.toggleSave = function (id) {
    var i = S.profile.saved.indexOf(id), on = i < 0;
    if (on) S.profile.saved.push(id); else S.profile.saved.splice(i, 1);
    S.saveProfile(); HK.emit("saved", id);
    return on;
  };

  /* ---- 진행 상태(track) ---- */
  S.TRACK_LABEL = function (s) { var L = safe(function () { return Core.track.LABELS; }) || TRACK_FALLBACK; return L[s] || TRACK_FALLBACK[s] || s; };
  S.trackNext = function (s) { var N = safe(function () { return Core.track.NEXT; }) || {}; return N[s] || null; };
  S.trackGet = function (id) { return safe(function () { return Core.track.get(S.profile, id); }) || (S.profile.track || {})[id] || null; };
  S.trackSet = function (id, state, note) {
    var np = safe(function () { return Core.track.set(S.profile, id, state, note, S.today); });
    if (!np) { u.toast("상태를 저장하지 못했어요."); return; }
    S.saveProfile(np); HK.emit("track", id);
  };
  S.trackClear = function (id) { var np = safe(function () { return Core.track.clear(S.profile, id); }); if (np) { S.saveProfile(np); HK.emit("track", id); } };
  S.trackCounts = function () { return safe(function () { return Core.track.summary(S.profile); }) || { interested: 0, preparing: 0, applied: 0, waiting: 0, done: 0 }; };
  function active(s) { return s === "interested" || s === "preparing" || s === "applied" || s === "waiting"; }
  /* 챙기는 항목 = 저장했거나 진행 중(관심~결과 기다림) */
  S.followIds = function () {
    var ids = S.profile.saved.slice(), t = S.profile.track || {};
    Object.keys(t).forEach(function (id) { if (active(t[id] && t[id].s) && ids.indexOf(id) < 0) ids.push(id); });
    return ids;
  };

  /* ---- 안내(상황별 할 일·해마다 오는 일정): 자료 연결과 상관없이 쓸 수 있다 ---- */
  S.guide = Core.guide || null;
  S.law = (root.HK_SITE && root.HK_SITE.law) || null;   // 자동 법령 대조 결과(빌드가 넣는다)
  function guideSave(fn) { try { var p = fn(); if (p) { S.saveProfile(p); return true; } } catch (e) { u.toast((e && e.message) || "저장하지 못했어요."); } return false; }
  S.planDate = function (sid, key, iso) { return guideSave(function () { return Core.guide.setDate(S.profile, sid, key, iso || null, S.today); }); };
  S.planDone = function (sid, tid, on) { return guideSave(function () { return Core.guide.setDone(S.profile, sid, tid, on, S.today); }); };
  S.planClear = function (sid) { return guideSave(function () { return Core.guide.clearPlan(S.profile, sid); }); };
  S.calDone = function (key, on) { return guideSave(function () { return Core.guide.setCalDone(S.profile, key, on, S.today); }); };
  S.sched = function (opts) { return safe(function () { return Core.guide.schedule(S.profile, S.today, opts); }) || []; };
  S.guideItems = function () { return safe(function () { return Core.guide.items(S.profile, S.today); }) || []; };
  S.isGuide = function (id) { return !!Core.guide && Core.guide.isGuideId(id); };
  /* 날짜를 챙겨 주는 모든 항목 = 저장·진행 중 + 날짜를 넣은 상황의 할 일 */
  S.agendaIds = function () { var ids = S.followIds(); S.guideItems().forEach(function (x) { if (ids.indexOf(x.id) < 0) ids.push(x.id); }); return ids; };

  /* ---- 구비서류 체크(hk.v1.checks, 가족 프로필별로 나눠 '프로필id|항목id' 키) ---- */
  function readChecks() { try { var o = JSON.parse(store.getItem(K_CHECKS) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  S.checks = function (id) { var a = readChecks()[S.pid + "|" + id]; return Array.isArray(a) ? a : []; };
  S.setCheck = function (id, idx, on) {
    var o = readChecks(), k = S.pid + "|" + id, a = Array.isArray(o[k]) ? o[k] : [], i = a.indexOf(idx);
    if (on && i < 0) a.push(idx); if (!on && i >= 0) a.splice(i, 1);
    if (a.length) o[k] = a; else delete o[k];
    store.setItem(K_CHECKS, JSON.stringify(o));
  };
  S.docs = function (b) { return safe(function () { return Core.text.docs(b); }) || []; };

  /* ---- 데이터 ---- */
  function pickItems(r, raw) {
    var n = Array.isArray(raw) ? raw.length : 0;
    if (Array.isArray(r)) return { items: r, skipped: Math.max(0, n - r.length) };
    if (r && typeof r === "object") {
      var keys = ["items", "valid", "ok", "list", "data", "benefits", "announcements", "winscores", "kept"];
      for (var i = 0; i < keys.length; i++) if (Array.isArray(r[keys[i]])) {
        var it = r[keys[i]], sk = r.skipped != null ? r.skipped : r.invalid != null ? r.invalid : r.dropped != null ? r.dropped : r.bad != null ? r.bad : n - it.length;
        if (Array.isArray(sk)) sk = sk.length;
        return { items: it, skipped: +sk || 0 };
      }
    }
    return { items: Array.isArray(raw) ? raw : [], skipped: 0 };
  }
  function getJson(url, force) {
    return fetch(url, { cache: force ? "reload" : "no-cache", credentials: "same-origin" }).then(function (res) {
      if (res.status === 404) { var e = new Error("missing"); e.code = "missing"; throw e; }
      if (!res.ok) { var e2 = new Error("http " + res.status); e2.code = "error"; throw e2; }
      return res.text().then(function (t) { try { return JSON.parse(t); } catch (x) { var e3 = new Error("bad json"); e3.code = "error"; throw e3; } });
    }, function (err) { var e = new Error(String(err && err.message || err)); e.code = navigator.onLine === false ? "offline" : "error"; throw e; });
  }
  S.toss = root.HK_PLATFORM === "toss";
  S.base = function () { return S.demo ? S.demo.base : (root.HK_DATA_BASE || "data/"); };
  /* 토스판에서 빼는 혜택: 대출·융자·이자 지원·보증 상품, 청약·분양(앱인토스 정책: 금융상품·부동산 분양 제한) */
  var LOAN = /대출|융자|이차보전|이자\s?(지원|보전)|보증료|전세보증|신용보증|특례보증|보증서|대부|햇살론|미소금융|동행론|힐링론|소액금융|소액신용카드|청약|공공분양|특별공급|우선공급/;
  S.isLoan = function (b) { return LOAN.test((b && b.name || "") + " " + (b && b.summary || "")); };
  /* 나뉜 자료(meta.split): '전국' + 가족 프로필 모두의 시도(통합 시도 이름 포함)만 받는다 */
  S.splitKeys = function (meta) {
    var m = meta && meta.split; if (!m || typeof m !== "object") return null;
    var mine = S.profiles().map(function (p) { return p.sido; }).concat([S.profile && S.profile.sido]).filter(Boolean);
    var same = (Core.region && Core.region.sameSido) || function (a, b) { return a === b; };
    return Object.keys(m).filter(function (k) { return k === "전국" || mine.some(function (s) { return same(k, s); }); }).sort();
  };
  S._loadedKeys = null;
  /* 프로필을 바꿔 새 시도가 생겼으면 다시 받는다 */
  /* 지금 프로필의 시도 자료까지 다 받았는지(나눠 받지 않는 자료면 늘 참) */
  S.regionsReady = function () {
    if (!S._loadedKeys) return true;
    return (S.splitKeys(S.data.meta) || []).every(function (k) { return S._loadedKeys.indexOf(k) >= 0; });
  };
  S.ensureRegions = function () {
    if (!S._loadedKeys || S.data.status !== "ok") return false;
    var need = S.splitKeys(S.data.meta) || [];
    if (need.every(function (k) { return S._loadedKeys.indexOf(k) >= 0; })) return false;
    S.loadData(false); return true;
  };
  function getBenefits(b, meta, force) {
    var keys = S.splitKeys(meta);
    if (!keys) { S._loadedKeys = null; return getJson(b + "benefits.json", force); }
    return Promise.all(keys.map(function (k) { return getJson(b + meta.split[k], force); })).then(function (parts) {
      S._loadedKeys = keys; return [].concat.apply([], parts.map(function (p) { return Array.isArray(p) ? p : []; }));
    });
  }
  /* 지난 공고 가점 파일은 meta 에 적혀 있을 때만 받는다(없는 파일을 요청해 오류를 남기지 않게) */
  function hasWins(meta) {
    if (!meta) return false;
    if (meta.counts && meta.counts.winscores != null) return true;
    return (meta.sources || []).some(function (s) { return /winscore/i.test(s.id || "") && s.ok !== false; });
  }
  S.loadData = function (force) {
    S.data = { status: "loading", meta: null, benefits: [], anns: [], wins: [], stale: null, skipped: 0, error: "" }; S._mk = ""; S._idx = null;
    HK.emit("data");
    var b = S.base();
    return getJson(b + "meta.json", force).then(function (meta) {
      return Promise.all([meta, getBenefits(b, meta, force), S.toss ? [] : getJson(b + "announcements.json", force)]);
    }).then(function (r) {
      var meta = r[0];
      if (S.toss) r[1] = (r[1] || []).filter(function (x) { return !S.isLoan(x); });
      return (!S.toss && hasWins(meta) ? getJson(b + "winscores.json", force).catch(function () { return null; }) : Promise.resolve(null)).then(function (w) {
        var all = { meta: meta, benefits: r[1], anns: r[2], wins: w };
        if (S.demo && S.demo.transform) all = S.demo.transform(all, S.today);
        var vb = pickItems(safe(function () { return Core.data.validateBenefits(all.benefits); }), all.benefits), va = pickItems(safe(function () { return Core.data.validateAnnouncements(all.anns); }), all.anns);
        var vw = all.wins ? pickItems(safe(function () { return Core.data.validateWinscores(all.wins); }), all.wins) : { items: [], skipped: 0 };
        var benefits = vb.items; try { benefits = Core.dedupe(benefits) || benefits; } catch (e) { /* 중복 제거 실패 시 원본 */ }
        var st = safe(function () { return Core.data.staleness(all.meta, S.today); }) || { state: "ok", days: null };
        S.data = { status: st.state === "missing" ? "missing" : "ok", meta: all.meta, benefits: benefits, anns: va.items, wins: vw.items, stale: st, skipped: vb.skipped + va.skipped, error: "" };
        S._idx = null; S._mk = "";
        HK.emit("data"); S.syncNative();
      });
    }).catch(function (e) {
      S.data = { status: e.code || "error", meta: null, benefits: [], anns: [], wins: [], stale: null, skipped: 0, error: String(e.message || e) };
      HK.emit("data");
    });
  };
  S.isStale = function () { return S.data.status === "ok" && S.data.stale && S.data.stale.state === "stale"; };

  S.index = function () {
    if (S._idx) return S._idx;
    var m = {}; S.data.benefits.forEach(function (b) { m[b.id] = { kind: "benefit", item: b }; }); S.data.anns.forEach(function (a) { m[a.id] = { kind: "ann", item: a }; });
    return (S._idx = m);
  };
  S.find = function (id) {
    if (S.isGuide(id)) { var g = safe(function () { return Core.guide.item(id, S.profile, S.today); }); return g ? { kind: "guide", item: g } : null; }
    return S.index()[id] || null;
  };

  function mkey() { return S.pid + "|" + (S.profile.updatedAt || "") + "|" + S.data.benefits.length + "|" + S.today; }
  S.matches = function () {
    if (S.data.status !== "ok") return [];
    var key = mkey();
    if (S._mk === key && S._m) return S._m;
    var r = safe(function () { return Core.match(S.profile, S.data.benefits, S.today); }) || [];
    S._m = r; S._mk = key; S._dg = null; return r;
  };
  S.matchOf = function (id) {
    var all = S.matches(); for (var i = 0; i < all.length; i++) if (all[i].benefit.id === id) return all[i];
    var f = S.find(id); return f && f.kind === "benefit" ? { benefit: f.item, level: "check", reasons: [], needs: ["지금 조건과는 맞지 않거나 마감된 항목이에요. 원문을 확인하세요."], dday: f.item.deadline && f.item.deadline.end ? u.diffDays(S.today, f.item.deadline.end) : null, exact: 0, outside: true } : null;
  };
  /* ---- 새로 맞는 혜택(앱 안 알림). 기기에만 저장: hk.v1.seen = { 프로필id: { pv: 조건 지문, ids: [지난번에 본 '해당될 수 있어요' id] } }
     처음 열 때와 조건을 바꾼 직후에는 지금 목록을 기준으로만 삼고 알리지 않는다(조건 때문에 바뀐 건 '새 혜택'이 아니라서). */
  var K_SEEN = "hk.v1.seen";
  function readSeen() { try { var o = JSON.parse(store.getItem(K_SEEN) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  /* 조건 지문: 저장·진행 상태를 바꿀 때마다 바뀌는 updatedAt 대신 맞춤에 쓰는 조건만 */
  function condKey() { var p = S.profile; return JSON.stringify([p.birth, p.gender, p.sido, p.sigungu, (p.household || []).slice().sort(), (p.status || []).slice().sort(), p.tagsDone === true, p.incomeBand]); }
  function maybeNow() {
    return S.matches().filter(function (m) { var id = m.benefit.id; return m.level === "maybe" && !S.isSaved(id) && !S.trackGet(id); });
  }
  S.newMatches = function () {
    if (S.data.status !== "ok" || !S.hasProfile || !S.regionsReady()) return [];   // 시도 자료를 받는 중이면 기준을 잡지 않는다
    var all = readSeen(), rec = all[S.pid], pv = condKey(), now = maybeNow();
    if (!rec || rec.pv !== pv || !Array.isArray(rec.ids)) {
      all[S.pid] = { pv: pv, ids: now.map(function (m) { return m.benefit.id; }) };
      try { store.setItem(K_SEEN, JSON.stringify(all)); } catch (e) {}
      return [];
    }
    var seen = {}; rec.ids.forEach(function (id) { seen[id] = 1; });
    return now.filter(function (m) { return !seen[m.benefit.id]; });
  };
  S.markSeen = function () {
    var all = readSeen();
    all[S.pid] = { pv: condKey(), ids: maybeNow().map(function (m) { return m.benefit.id; }) };
    try { store.setItem(K_SEEN, JSON.stringify(all)); } catch (e) {}
  };
  S.digest = function () {
    if (S.data.status === "loading" || S.data.status === "idle") return null;
    if (S.data.status !== "ok") return safe(function () { return Core.home.digest(S.profile, [], [], S.today, S.guideItems()); });   // 자료가 없어도 안내 일정은 챙긴다
    S.matches();
    if (S._dg && S._dgk === S._mk) return S._dg;
    S._dg = safe(function () { return Core.home.digest(S.profile, S.data.benefits, S.data.anns, S.today, S.guideItems()); }); S._dgk = S._mk;
    return S._dg;
  };
  S.hints = function () { return S.data.status === "ok" ? safe(function () { return Core.match.hints(S.profile, S.data.benefits, S.today); }) || [] : []; };
  S.whatIf = function (patch) { return safe(function () { return Core.whatIf(S.profile, S.data.benefits, S.today, patch); }); };
  S.search = function (q) { return safe(function () { return Core.search(S.data.benefits, q); }) || []; };
  S.highlight = function (t) { return safe(function () { return Core.text.highlight(t); }) || [{ t: String(t || ""), mark: null }]; };

  S.annList = function () {
    if (S.data.status !== "ok") return [];
    return safe(function () { return Core.apply.filter(S.data.anns, S.applyCtx(), S.today); }) || [];
  };
  S.annDates = function (a) { return safe(function () { return Core.apply.dates(a, S.applyCtx()); }) || []; };
  /* 접수 기간이 이미 시작됐고 아직 안 끝났으면 남은 일정은 '마감일'이다(시작일만 보면 접수 중인 공고가 목록에서 사라짐) */
  S.annUpcoming = function (a) {
    return S.annDates(a).map(function (e) {
      var open = e.date < S.today && e.end && e.end >= S.today;
      return open ? { key: e.key + "-end", label: e.label + " 마감", date: e.end } : { key: e.key, label: e.label, date: e.date };
    }).filter(function (e) { return e.date >= S.today; }).sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : 0; });
  };
  S.checklist = function (a) { return safe(function () { return Core.apply.rankChecklist(S.applyCtx(), a, S.today); }); };
  /* 지난 공고 가점: 같은 공고(관리번호)가 있으면 그것, 없으면 같은 시도의 지난 공고 최대 3건. 사실만 보여 준다. */
  S.winsFor = function (a) {
    var w = S.data.wins || []; if (!w.length) return [];
    var m = /^applyhome:([^:]+):/.exec(a.id || ""), hm = m ? m[1] : null;
    var same = w.filter(function (x) { return hm && String(x.houseManageNo) === hm; });
    if (same.length) return same;
    // 같은 시도에서 가장 최근 공고(관리번호가 클수록 최근)부터 3건
    return w.filter(function (x) { return x.sido && x.sido === a.sido; })
      .sort(function (p, q) { return String(q.houseManageNo).localeCompare(String(p.houseManageNo)); }).slice(0, 3);
  };

  /* 챙기는 항목의 날짜(다가오는 일정·달력·.ics 공통) */
  S.events = function () {
    var out = [];
    S.agendaIds().forEach(function (id) {
      var f = S.find(id); if (!f) return;
      if (f.kind !== "ann") {
        var d = f.item.deadline || {};
        if (d.type === "date") {
          if (d.start && d.start > S.today) out.push({ id: id, key: "start", kind: f.kind, label: d.startLabel || "신청 시작", date: d.start, item: f.item });
          if (d.end) out.push({ id: id, key: "end", kind: f.kind, label: d.endLabel || "신청 마감", date: d.end, item: f.item });
        }
      } else {
        S.annUpcoming(f.item).forEach(function (e) { out.push({ id: id, key: e.key, kind: "ann", label: e.label, date: e.date, item: f.item }); });
      }
    });
    return out.filter(function (e) { return e.date && e.date >= S.today; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  };
  S.calEvents = function () {
    var items = S.agendaIds().map(function (id) { var f = S.find(id); return f && f.item; }).filter(Boolean);
    var ev = safe(function () { return Core.calendar.eventsFor(items, S.profile); }) || [];
    return ev.filter(function (e) { return e && e.date; });
  };
  S.month = function (y, m) { return safe(function () { return Core.calendar.month(S.calEvents(), y, m, S.today); }); };
  S.plan = function () {
    var items = S.profile.saved.filter(function (id) { return !S.isGuide(id); }).map(function (id) { var f = S.find(id); return f && f.item; }).filter(Boolean).concat(S.guideItems());
    return safe(function () { return Core.reminders.plan(items, S.profile, S.today); }) || [];
  };
  S.native = function () { return root.Native && typeof root.Native.scheduleLocal === "function" ? root.Native : null; };
  S.syncNative = function () {
    var n = S.native(); if (!n || S.data.status !== "ok") return;
    try { n.scheduleLocal(S.plan()); } catch (e) { root.console && console.info("Native.scheduleLocal 실패:", e && e.message); }
  };
  S.ics = function () {
    var lead = S.profile.settings.leadDays || [7, 1, 0];
    var ev = S.events().map(function (e) {
      var name = e.item.name;
      var desc = ((e.kind === "ann" ? e.item.address : e.item.agency) + " · " + e.label + ". ") +
        "참고용 일정이에요. 정확한 날짜는 " + (e.kind === "ann" ? "입주자모집공고문" : "소관 기관 안내") + "에서 확인하세요.";
      return { uid: "hk-" + e.id.replace(/[^A-Za-z0-9]/g, "-") + "-" + e.key + "@hk.local", date: e.date, title: name + " " + e.label, desc: desc, alarmDays: lead.slice() };
    });
    var text = safe(function () { return Core.ics.build(ev, { prodId: "-//hk//benefit-calendar//KO", stamp: new Date() }); });
    return { text: text, count: ev.length };
  };

  /* 분야 추정(화면 필터용, 이름·요약의 낱말로만 나눔) */
  var CAT = [["주거", /주거|월세|전세|주택|이사|임차|보증|집/], ["일자리", /취업|일자리|구직|근로|면접|창업|직업|경력|고용/], ["출산·육아", /출산|임신|육아|양육|아동|자녀|아이|보육|난임/],
    ["교육", /장학|교육|학비|등록금|훈련|학습/], ["건강", /건강|검진|진료|의료|심리|마음|치료/], ["생활", /./]];
  S.category = function (b) { var t = (b.name || "") + " " + (b.summary || ""); for (var i = 0; i < CAT.length; i++) if (CAT[i][1].test(t)) return CAT[i][0]; return "생활"; };
  S.CATS = CAT.map(function (c) { return c[0]; });

  S.profileLine = function () {
    var p = S.profile, a = S.age(), out = [];
    if (a != null) out.push("만 " + a + "세");
    if (p.sido) out.push(p.sido + (p.sigungu ? " " + p.sigungu : ""));
    if (p.incomeBand && p.incomeBand !== "unknown") out.push(LABEL.income[p.incomeBand]);
    p.household.concat(p.status).forEach(function (x) { var l = LABEL.household[x] || LABEL.status[x]; if (l) out.push(l); });
    return out;
  };
  S.missingFields = function () {
    var p = S.profile, m = [];
    if (!p.birth) m.push("나이"); if (!p.sido) m.push("사는 곳"); if (!p.incomeBand || p.incomeBand === "unknown") m.push("소득 구간");
    return m;
  };
})(window);
