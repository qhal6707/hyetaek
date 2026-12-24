/* STUB — replaced by core/. 에이전트 A의 core/MANIFEST.txt 가 없을 때만 빌드에 들어간다.
   SPEC §3 API를 화면이 돌아갈 만큼만 단순하게 흉내 낸 것. 규칙 판단의 기준이 아니다. */
(function (root) {
  "use strict";
  if (root.Core && !root.Core.__stub) return;
  var SIDO = ["서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시",
    "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"];
  var SHORT = { "서울": 0, "부산": 1, "대구": 2, "인천": 3, "광주": 4, "대전": 5, "울산": 6, "세종": 7, "경기": 8, "강원": 9, "충북": 10, "충남": 11, "전북": 12, "전남": 13, "경북": 14, "경남": 15, "제주": 16 };
  function normalizeSido(t) {
    if (!t) return null; t = String(t).trim();
    if (SIDO.indexOf(t) >= 0) return t;
    var k = t.slice(0, 2); if (t.indexOf("충청북") === 0) k = "충북"; if (t.indexOf("충청남") === 0) k = "충남";
    if (t.indexOf("전라북") === 0 || t.indexOf("전북") === 0) k = "전북"; if (t.indexOf("전라남") === 0) k = "전남";
    if (t.indexOf("경상북") === 0) k = "경북"; if (t.indexOf("경상남") === 0) k = "경남";
    return SHORT[k] != null ? SIDO[SHORT[k]] : null;
  }
  function sidoOfAgency(a) { if (!a) return null; var w = String(a).split(/\s+/)[0]; return normalizeSido(w); }

  var KEY = "hk.v1.profile";
  function defaultProfile() {
    return { v: 1, birth: null, gender: null, sido: null, sigungu: null, incomeBand: "unknown", household: [], status: [],
      apply: { wantSido: [], married: false, marriage: null, ownsNow: false, lastDisposal: null, dependents: 0, hasBank: false, bankJoin: null, spouseJoin: null, householder: null, wonWithin5y: null, housesOwned: null },
      settings: { notifyHour: 9, quietHours: true, leadDays: [7, 1, 0] }, saved: [], updatedAt: new Date().toISOString() };
  }
  function merge(p) {
    var d = defaultProfile(); if (!p || typeof p !== "object") return d;
    for (var k in d) if (p[k] !== undefined && k !== "apply" && k !== "settings") d[k] = p[k];
    for (var a in d.apply) if (p.apply && p.apply[a] !== undefined) d.apply[a] = p.apply[a];
    for (var s in d.settings) if (p.settings && p.settings[s] !== undefined) d.settings[s] = p.settings[s];
    return d;
  }
  function load(st) { try { var t = st.getItem(KEY); return t ? merge(JSON.parse(t)) : null; } catch (e) { return null; } }
  function save(p, st) { p.updatedAt = new Date().toISOString(); st.setItem(KEY, JSON.stringify(p)); return p; }
  function clear(st) { st.removeItem(KEY); }
  function exportJson(p) { return JSON.stringify({ app: "hk", v: 1, profile: p }, null, 1); }
  function importJson(t) {
    var o; try { o = JSON.parse(t); } catch (e) { throw new Error("백업 파일을 읽지 못했어요. JSON 형식이 아니에요."); }
    var p = o && o.profile ? o.profile : o;
    if (!p || p.v !== 1) throw new Error("이 앱의 백업 파일이 아니에요.");
    return merge(p);
  }
  function pd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? [+m[1], +m[2], +m[3]] : null; }
  function ageOn(birth, d) { var b = pd(birth), t = pd(d); if (!b || !t) return null; var a = t[0] - b[0]; if (t[1] < b[1] || (t[1] === b[1] && t[2] < b[2])) a--; return a; }
  function days(a, b) { var x = pd(a), y = pd(b); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  var BAND = { b50: "중위소득 0~50%", b75: "중위소득 51~75%", b100: "중위소득 76~100%", b200: "중위소득 101~200%", b200p: "중위소득 200% 초과" };

  function match(p, list, today) {
    p = p || defaultProfile(); var out = [];
    (list || []).forEach(function (b) {
      var t = b.tags || {}, dl = b.deadline || {}, reasons = [], needs = [], exact = 0, age = ageOn(p.birth, today);
      if (dl.type === "date" && dl.end && dl.end < today) return;
      if (t.ageMin != null || t.ageMax != null) {
        if (age == null) needs.push("나이를 입력하면 더 정확해져요");
        else if ((t.ageMin != null && age < t.ageMin) || (t.ageMax != null && age > t.ageMax)) return;
        else { exact++; reasons.push({ kind: "age", label: "만 " + age + "세 · 대상 " + (t.ageMin != null ? t.ageMin : "") + "~" + (t.ageMax != null ? t.ageMax : "") + "세" }); }
      }
      if (t.gender) { if (!p.gender) needs.push("성별을 입력하면 더 정확해져요"); else if (p.gender !== t.gender) return; else exact++; }
      if (t.incomeBands && t.incomeBands.length) {
        if (p.incomeBand === "unknown" || !p.incomeBand) needs.push("소득 구간을 고르면 더 정확해져요");
        else if (t.incomeBands.indexOf(p.incomeBand) < 0) return; else { exact++; reasons.push({ kind: "income", label: BAND[p.incomeBand] }); }
      }
      var r = b.region || {};
      if (r.sido) {
        if (!p.sido) needs.push("사는 곳을 입력하면 더 정확해져요");
        else if (p.sido !== r.sido) return;
        else if (r.sigungu) { if (!p.sigungu) needs.push("시군구를 입력하면 더 정확해져요"); else if (p.sigungu !== r.sigungu) return; else { exact++; reasons.push({ kind: "region", label: r.sido + " " + r.sigungu }); } }
        else { exact++; reasons.push({ kind: "region", label: r.sido }); }
      }
      ["household", "status"].forEach(function (k) {
        var need = t[k] || []; if (!need.length) return;
        var hit = need.filter(function (x) { return (p[k] || []).indexOf(x) >= 0; });
        if (!hit.length) { out.__x = 1; return; }
        exact += hit.length; reasons.push({ kind: k, label: hit.join(", ") });
      });
      if (out.__x) { delete out.__x; return; }
      (b.textRestrictions || []).forEach(function (x) { needs.push(x + " 기준은 원문에서 확인하세요"); });
      var dday = dl.type === "date" && dl.end ? days(today, dl.end) : null;
      out.push({ benefit: b, level: exact >= 1 && !needs.length ? "maybe" : "check", reasons: reasons, needs: needs, dday: dday, exact: exact });
    });
    return out.sort(function (a, b) {
      if (a.level !== b.level) return a.level === "maybe" ? -1 : 1;
      if (a.exact !== b.exact) return b.exact - a.exact;
      var x = a.dday == null ? 1e9 : a.dday, y = b.dday == null ? 1e9 : b.dday; if (x !== y) return x - y;
      if (a.benefit.online !== b.benefit.online) return a.benefit.online ? -1 : 1;
      return a.benefit.name < b.benefit.name ? -1 : 1;
    });
  }
  function dedupe(list) {
    var pr = { gov24: 0, welfare_local: 1, welfare_central: 2, youth: 3, scholar: 4 }, m = {}, order = [];
    (list || []).forEach(function (b) {
      var k = (b.agency + "|" + b.name).replace(/\s+/g, ""); var cur = m[k];
      if (!cur) { m[k] = b; order.push(k); return; }
      if (pr[b.source] < pr[cur.source] || (pr[b.source] === pr[cur.source] && (b.modified || "") > (cur.modified || ""))) m[k] = b;
    });
    return order.map(function (k) { return m[k]; });
  }
  var CAP = ["서울특별시", "인천광역시", "경기도"];
  function lastEnd(a) {
    var e = null; ["special", "rank1Area", "rank1Gg", "rank1Etc", "rank2Area", "rank2Gg", "rank2Etc"].forEach(function (k) { var x = a[k] || {}; var v = x.end || x.start; if (v && (!e || v > e)) e = v; });
    return e || a.winnerDate;
  }
  function firstStart(a) { var s = null; ["special", "rank1Area", "rank1Gg", "rank1Etc"].forEach(function (k) { var v = (a[k] || {}).start; if (v && (!s || v < s)) s = v; }); return s || a.winnerDate || "9999"; }
  function filter(list, ap, today) {
    var want = (ap && ap.wantSido) || [];
    return (list || []).filter(function (a) { var e = lastEnd(a); return want.indexOf(a.sido) >= 0 && e && e >= today; })
      .sort(function (a, b) { return firstStart(a) < firstStart(b) ? -1 : 1; });
  }
  function areaType(a) {
    var f = a.flags || {}; if (f.speculative === true || f.adjust === true) return "regulated";
    if (CAP.indexOf(a.sido) >= 0) return "capital"; if (f.speculative == null && f.adjust == null) return "unknown"; return "other";
  }
  function rankChecklist(ap, a, today) {
    ap = ap || {}; var t = areaType(a), items = [], need = t === "regulated" ? 24 : t === "capital" ? 12 : t === "other" ? 6 : null;
    var months = null; if (ap.hasBank && ap.bankJoin) { var b = pd(ap.bankJoin), d = pd(today); months = (d[0] - b[0]) * 12 + (d[1] - b[1]) - (d[2] < b[2] ? 1 : 0); }
    items.push({ label: "청약통장 가입기간" + (need ? " " + (need >= 12 ? need / 12 + "년" : need + "개월") + " 이상" : ""), status: !ap.hasBank ? "no" : months == null || need == null ? "check" : months >= need ? "ok" : "no",
      note: (months != null ? "지금 " + Math.floor(months / 12) + "년 " + (months % 12) + "개월. " : "") + "위축지역이면 1개월이에요." });
    if (t === "regulated") {
      items.push({ label: "세대주예요", status: ap.householder == null ? "check" : ap.householder ? "ok" : "no", note: "규제지역 1순위는 세대주여야 해요." });
      items.push({ label: "과거 5년 안에 당첨된 세대원이 없어요", status: ap.wonWithin5y == null ? "check" : ap.wonWithin5y ? "no" : "ok", note: "" });
      items.push({ label: "2주택 이상 가진 세대가 아니에요", status: ap.housesOwned == null ? "check" : ap.housesOwned >= 2 ? "no" : "ok", note: "" });
    }
    items.push({ label: "예치기준금액 충족", status: "check", note: "공고문의 예치금 기준 확인" });
    var c = { ok: 0, no: 0, check: 0 }; items.forEach(function (i) { c[i.status]++; });
    var summary = a.kind === "public" ? "이 앱은 민영주택 기준이에요" : "1순위 요건 중 확인된 항목 " + c.ok + "개 충족 · 확인 필요 " + c.check + "개 · 맞지 않는 항목 " + c.no + "개";
    return { areaType: t, items: items, summary: summary, note: "단지마다 조건이 달라서 최종 기준은 공고문이에요." };
  }
  function dates(a, ap, home) {
    var gg = home === "경기도", same = home && home === a.sido;
    var r1 = same || !home ? a.rank1Area : gg && a.rank1Gg && a.rank1Gg.start ? a.rank1Gg : a.rank1Etc && a.rank1Etc.start ? a.rank1Etc : a.rank1Area;
    var r2 = same || !home ? a.rank2Area : gg && a.rank2Gg && a.rank2Gg.start ? a.rank2Gg : a.rank2Etc && a.rank2Etc.start ? a.rank2Etc : a.rank2Area;
    var ev = [];
    if (a.special && a.special.start) ev.push({ key: "special", label: "특별공급", date: a.special.start });
    if (r1 && r1.start) ev.push({ key: "rank1", label: "1순위", date: r1.start });
    if (r2 && r2.start) ev.push({ key: "rank2", label: "2순위", date: r2.start });
    if (a.winnerDate) ev.push({ key: "winner", label: "당첨자 발표", date: a.winnerDate });
    return ev;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n"); }
  function fold(line) { var out = [], cur = "", n = 0; for (var i = 0; i < line.length; i++) { var c = line.charCodeAt(i), w = c < 128 ? 1 : c < 2048 ? 2 : 3; if (n + w > 75) { out.push(cur); cur = " "; n = 1; } cur += line[i]; n += w; } out.push(cur); return out.join("\r\n"); }
  function build(events, opt) {
    opt = opt || {}; var st = (opt.stamp || new Date()).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:" + (opt.prodId || "-//hk//stub//KO"), "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    (events || []).forEach(function (e) {
      var d = e.date.replace(/-/g, ""), p = pd(e.date), nx = new Date(Date.UTC(p[0], p[1] - 1, p[2] + 1));
      L.push("BEGIN:VEVENT", "UID:" + e.uid, "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + nx.getUTCFullYear() + pad(nx.getUTCMonth() + 1) + pad(nx.getUTCDate()), "SUMMARY:" + esc(e.title), "DESCRIPTION:" + esc(e.desc || ""));
      (e.alarmDays || []).forEach(function (n) { L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + esc(e.title), "TRIGGER:" + (n ? "-P" + n + "D" : "-PT0S"), "END:VALARM"); });
      L.push("END:VEVENT");
    });
    L.push("END:VCALENDAR"); return L.map(fold).join("\r\n") + "\r\n";
  }
  function addDays(iso, n) { var p = pd(iso), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function plan(items, p, today) {
    p = p || defaultProfile(); var s = p.settings || {}, h = s.notifyHour == null ? 9 : s.notifyHour, out = [];
    if (s.quietHours !== false) { if (h >= 21) h = 20; if (h < 8) h = 8; }
    var hm = pad(h) + ":" + (s.quietHours !== false && (h === 8 || h === 20) ? "30" : "00");
    (items || []).forEach(function (it) {
      var ev = [];
      if (it.deadline) { if (it.deadline.type === "date" && it.deadline.end) ev.push({ k: "end", label: "신청 마감", date: it.deadline.end }); }
      else if (it.rank1Area) dates(it, null, p.sido).forEach(function (e) { ev.push({ k: e.key, label: e.label, date: e.date }); });
      ev.forEach(function (e) {
        (s.leadDays || [7, 1, 0]).forEach(function (n) {
          var day = addDays(e.date, -n); if (day < today) return;
          out.push({ key: it.id + "|" + e.k + "|" + n, id: it.id, fireAt: day + "T" + hm, title: it.name.replace(/^\[[^\]]*\]\s*/, ""), body: e.label + (n ? " " + n + "일 전이에요" : " 당일이에요") + " (" + e.date + ")" });
        });
      });
    });
    return out.sort(function (a, b) { return a.fireAt < b.fireAt ? -1 : a.fireAt > b.fireAt ? 1 : 0; }).slice(0, 60);
  }
  function vb(j, f) { var ok = [], bad = 0; (Array.isArray(j) ? j : []).forEach(function (x) { if (x && typeof x.id === "string" && typeof x.name === "string" && f(x)) ok.push(x); else bad++; }); return { items: ok, skipped: bad }; }
  function staleness(meta, today) {
    if (!meta || !meta.fetchedAt) return { state: "missing", days: null };
    var d = days(meta.fetchedAt.slice(0, 10), today); return { state: d > 3 ? "stale" : "ok", days: d };
  }
  root.Core = { __stub: true,
    region: { SIDO: SIDO, normalizeSido: normalizeSido, sidoOfAgency: sidoOfAgency },
    profile: { defaultProfile: defaultProfile, load: load, save: save, clear: clear, exportJson: exportJson, importJson: importJson, ageOn: ageOn },
    match: match, dedupe: dedupe,
    apply: { filter: filter, rankChecklist: rankChecklist, dates: function (a, ap) { return dates(a, ap, ap && ap.sido); } },
    ics: { build: build }, reminders: { plan: plan },
    data: { validateBenefits: function (j) { return vb(j, function (x) { return !!x.deadline; }); }, validateAnnouncements: function (j) { return vb(j, function () { return true; }); }, staleness: staleness }
  };
})(typeof window !== "undefined" ? window : this);

/* ===== STUB v2 (SPEC_v2 §B·§C) =====
   실제 Core(에이전트 A)가 해당 함수를 제공하지 않을 때만 채운다(있으면 아무것도 덮어쓰지 않음).
   build.py 는 실제 Core에 v2 함수가 모두 있으면 이 파일을 아예 넣지 않는다.
   규칙 판단의 기준이 아니다 — 화면을 만들기 위한 단순한 흉내. */
(function (root) {
  "use strict";
  var Core = root.Core; if (!Core) return;
  var stubbed = Core.__stubV2 = [];
  function need(path) { var o = Core, k = path.split("."); for (var i = 0; i < k.length; i++) { if (o == null || o[k[i]] == null) { stubbed.push(path); return true; } o = o[k[i]]; } return false; }
  function pd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? [+m[1], +m[2], +m[3]] : null; }
  function days(a, b) { var x = pd(a), y = pd(b); if (!x || !y) return null; return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(y, m, d) { var t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isTrackActive(s) { return s === "interested" || s === "preparing" || s === "applied" || s === "waiting"; }

  /* --- profile v2 + profiles --- */
  var PK = "hk.v1.profiles", OLD = "hk.v1.profile";
  function v2(p, label) {
    var d = Core.profile.defaultProfile(); p = p && typeof p === "object" ? p : {};
    for (var k in d) if (p[k] !== undefined && k !== "apply" && k !== "settings") d[k] = p[k];
    for (var a in d.apply) if (p.apply && p.apply[a] !== undefined) d.apply[a] = p.apply[a];
    for (var s in d.settings) if (p.settings && p.settings[s] !== undefined) d.settings[s] = p.settings[s];
    d.v = 2; d.label = String(p.label || label || "나").slice(0, 10); d.track = p.track && typeof p.track === "object" ? p.track : {};
    return d;
  }
  function readAll(st) {
    var o = null; try { o = JSON.parse(st.getItem(PK) || "null"); } catch (e) { o = null; }
    if (!o || !o.items || !o.order || !o.order.length) {
      var old = null; try { old = JSON.parse(st.getItem(OLD) || "null"); } catch (e) { old = null; }
      o = { active: "p1", order: ["p1"], items: { p1: v2(old, "나") } };
      st.setItem(PK, JSON.stringify(o)); if (old) st.removeItem(OLD);
    }
    if (!o.items[o.active]) o.active = o.order[0];
    return o;
  }
  function writeAll(st, o) { st.setItem(PK, JSON.stringify(o)); }
  if (need("profiles")) Core.profiles = {
    list: function (st) { var o = readAll(st); return o.order.map(function (id) { var p = o.items[id]; return { id: id, label: p.label, age: p.birth ? Core.profile.ageOn(p.birth, new Date().toISOString().slice(0, 10)) : null, sido: p.sido }; }); },
    active: function (st) { var o = readAll(st); return { id: o.active, profile: v2(o.items[o.active]) }; },
    switchTo: function (st, id) { var o = readAll(st); if (!o.items[id]) throw new Error("없는 프로필이에요."); o.active = id; writeAll(st, o); },
    add: function (st, label) {
      var o = readAll(st); if (o.order.length >= 5) throw new Error("가족 프로필은 5명까지 만들 수 있어요.");
      var n = 1; while (o.items["p" + n]) n++; var id = "p" + n;
      o.items[id] = v2(null, label || "가족"); o.order.push(id); writeAll(st, o); return id;
    },
    rename: function (st, id, label) { var o = readAll(st); if (!o.items[id]) return; o.items[id].label = String(label || "").trim().slice(0, 10) || o.items[id].label; writeAll(st, o); },
    remove: function (st, id) {
      var o = readAll(st); if (o.order.length <= 1) throw new Error("마지막 한 명은 지울 수 없어요.");
      delete o.items[id]; o.order = o.order.filter(function (x) { return x !== id; }); if (o.active === id) o.active = o.order[0]; writeAll(st, o);
    },
    saveActive: function (st, p) { var o = readAll(st); var q = v2(p); q.updatedAt = new Date().toISOString(); o.items[o.active] = q; writeAll(st, o); return q; },
    clearAll: function (st) { var ks = []; for (var i = 0; i < st.length; i++) { var k = st.key(i); if (k && k.indexOf("hk.v1.") === 0) ks.push(k); } ks.forEach(function (k) { st.removeItem(k); }); }
  };

  if (need("ui")) Core.ui = {
    load: function (st) {
      var d = { textScale: 1, contrast: "normal", simple: false }, o = null; try { o = JSON.parse(st.getItem("hk.v1.ui") || "null"); } catch (e) { o = null; }
      if (o) { if ([1, 2, 3].indexOf(o.textScale) >= 0) d.textScale = o.textScale; if (o.contrast === "high") d.contrast = "high"; if (o.simple === true) d.simple = true; }
      return d;
    },
    save: function (st, ui) { st.setItem("hk.v1.ui", JSON.stringify(ui)); return ui; }
  };

  /* --- track --- */
  var LABELS = { interested: "관심 있어요", preparing: "준비하는 중", applied: "신청했어요", waiting: "결과 기다려요", done: "끝났어요", skip: "관심 없어요" };
  if (need("track")) Core.track = {
    LABELS: LABELS,
    NEXT: { interested: "서류 준비 시작하기", preparing: "신청했다고 표시하기", applied: "결과 기다림으로 바꾸기", waiting: "끝났다고 표시하기", done: null, skip: null },
    set: function (p, id, s, note, today) { var q = clone(p); q.track = q.track || {}; q.track[id] = { s: s, n: String(note || (q.track[id] && q.track[id].n) || "").slice(0, 200), at: today }; return q; },
    get: function (p, id) { return (p.track || {})[id] || null; },
    clear: function (p, id) { var q = clone(p); if (q.track) delete q.track[id]; return q; },
    summary: function (p) { var c = { interested: 0, preparing: 0, applied: 0, waiting: 0, done: 0 }; var t = p.track || {}; for (var k in t) if (c[t[k].s] != null) c[t[k].s]++; return c; }
  };

  /* --- text --- */
  var HL = [["income", /기준\s?중위소득\s?\d+\s?%(?:\s?이하)?|중위소득|소득/], ["asset", /재산|자산/], ["age", /만\s?\d+\s?세|\d+\s?~\s?\d+\s?세/], ["region", /거주|[가-힣]+(?:시|군|구)\s(?=거주)/],
    ["period", /\d{4}-\d{2}-\d{2}|까지|기간/], ["must", /반드시|제외|불가/]];
  if (need("text")) Core.text = {
    highlight: function (text) {
      text = String(text || ""); var out = [], i = 0;
      while (i < text.length) {
        var best = null;
        HL.forEach(function (h) { var re = new RegExp(h[1].source, "g"); re.lastIndex = i; var m = re.exec(text); if (m && m[0] && (!best || m.index < best.i)) best = { i: m.index, t: m[0], k: h[0] }; });
        if (!best) { out.push({ t: text.slice(i), mark: null }); break; }
        if (best.i > i) out.push({ t: text.slice(i, best.i), mark: null });
        out.push({ t: best.t, mark: best.k }); i = best.i + best.t.length;
      }
      return out;
    },
    docs: function (b) { var t = (b && b.docsText) || ""; if (!t) return []; return t.split(/\r?\n|,|·|\s(?=\d+[.)]\s)/).map(function (x) { return x.replace(/^\s*\d+[.)]\s*/, "").trim(); }).filter(Boolean).slice(0, 12); }
  };

  /* --- glossary(일부만, 실제 목록은 Core가 제공) --- */
  var TERMS = [
    { key: "median", term: "중위소득", plain: "우리나라 모든 가구를 소득 순서로 줄 세웠을 때 한가운데 가구의 소득이에요. 혜택마다 '중위소득 몇 % 이하'처럼 기준으로 써요.", example: "중위소득 50% 이하 = 가운데 가구 소득의 절반 이하" },
    { key: "nohouse", term: "무주택", plain: "본인과 같은 세대 사람 모두 집을 가지고 있지 않은 상태예요." },
    { key: "householder", term: "세대주", plain: "주민등록등본에서 그 세대를 대표하는 사람이에요." },
    { key: "nearpoor", term: "차상위", plain: "기초생활수급자는 아니지만 소득이 낮아 지원이 필요한 계층이에요." },
    { key: "asset", term: "재산", plain: "집·땅·예금·자동차 같은 가진 것을 돈으로 따진 값이에요. 소득과 따로 보는 경우가 많아요." },
    { key: "rank1", term: "1순위", plain: "청약에서 먼저 기회를 받는 순서예요. 통장 가입기간·지역 등 조건을 채워야 해요." },
    { key: "special", term: "특별공급", plain: "신혼부부·다자녀·생애최초처럼 정해진 대상에게 따로 떼어 둔 물량이에요." },
    { key: "deposit", term: "예치기준금액", plain: "청약하려면 통장에 들어 있어야 하는 최소 금액이에요. 지역과 면적마다 달라요." },
    { key: "speculative", term: "투기과열지구", plain: "집값이 많이 오른 곳으로 정부가 정한 지역이에요. 청약 조건이 더 엄격해요." },
    { key: "adjust", term: "조정대상지역", plain: "집값 과열 우려로 정한 지역이에요. 청약·대출 조건이 달라질 수 있어요." },
    { key: "notice", term: "입주자모집공고", plain: "분양 단지의 일정·자격·금액을 알리는 공식 문서예요. 청약의 기준이에요." },
    { key: "dependents", term: "부양가족", plain: "같은 주민등록등본에 있으면서 내가 돌보는 가족이에요. 청약 가점에 들어가요." }
  ];
  TERMS.forEach(function (t) { t.plain += " 정확한 기준은 공고문이나 소관 기관에서 확인하세요."; });
  if (need("glossary")) Core.glossary = {
    TERMS: TERMS,
    find: function (text) { text = String(text || ""); var out = []; TERMS.forEach(function (t) { if (out.length < 5 && text.indexOf(t.term) >= 0) out.push(t.key); }); return out; }
  };

  /* --- search --- */
  var CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  function cho(s) { return String(s || "").replace(/[가-힣]/g, function (c) { return CHO[Math.floor((c.charCodeAt(0) - 0xAC00) / 588)]; }); }
  if (need("search")) Core.search = function (list, q) {
    q = String(q || "").trim(); if (!q) return (list || []).slice();
    var words = q.split(/\s+/);
    return (list || []).map(function (b) {
      var score = 0, fields = [[b.name, 3], [b.agency, 2], [b.summary, 1]];
      for (var i = 0; i < words.length; i++) {
        var w = words[i], isCho = /^[ㄱ-ㅎ]+$/.test(w), best = 0;
        fields.forEach(function (f) { var s = String(f[0] || ""); if ((isCho ? cho(s) : s).indexOf(w) >= 0) best = Math.max(best, f[1]); });
        if (!best) return null; score += best;
      }
      return { b: b, s: score };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.b; });
  };

  /* --- what-if, hints --- */
  function counts(r) { var m = r.filter(function (x) { return x.level === "maybe"; }).length; return { maybe: m, check: r.length - m, total: r.length }; }
  if (need("whatIf")) Core.whatIf = function (p, list, today, patch) {
    var q = clone(p); for (var k in patch) q[k] = patch[k];
    var a = Core.match(p, list, today), b = Core.match(q, list, today);
    var ida = {}, idb = {}; a.forEach(function (x) { ida[x.benefit.id] = x; }); b.forEach(function (x) { idb[x.benefit.id] = x; });
    return { before: counts(a), after: counts(b),
      gained: b.filter(function (x) { return !ida[x.benefit.id] || (x.level === "maybe" && ida[x.benefit.id].level !== "maybe"); }),
      lost: a.filter(function (x) { return !idb[x.benefit.id]; }) };
  };
  var HINT = { birth: "나이", sido: "사는 곳", incomeBand: "소득 구간", household: "가구", status: "지금 상황", gender: "성별" };
  var TAGF = { birth: function (t) { return t.ageMin != null || t.ageMax != null; }, sido: function (t, b) { return !!(b.region && b.region.sido); }, incomeBand: function (t) { return (t.incomeBands || []).length > 0; },
    household: function (t) { return (t.household || []).length > 0; }, status: function (t) { return (t.status || []).length > 0; }, gender: function (t) { return !!t.gender; } };
  function empty(p, f) { var v = p[f]; return v == null || v === "unknown" || (Array.isArray(v) && !v.length); }
  if (need("match.hints")) Core.match.hints = function (p, list, today) {
    var live = Core.match(p, list, today);
    return Object.keys(HINT).filter(function (f) { return empty(p, f); }).map(function (f) {
      var hit = live.filter(function (m) { return TAGF[f](m.benefit.tags || {}, m.benefit); });
      return { field: f, label: HINT[f], gain: hit.length, sample: hit.slice(0, 3).map(function (m) { return m.benefit.name; }) };
    }).sort(function (a, b) { return b.gain - a.gain; });
  };

  /* --- home.digest --- */
  if (need("home")) Core.home = { digest: function (p, list, anns, today) {
    var res = Core.match(p, list, today), t = p.track || {}, saved = p.saved || [], ev = [];
    var keep = {}; saved.forEach(function (id) { keep[id] = 1; }); for (var id in t) if (isTrackActive(t[id].s)) keep[id] = 1;
    res.forEach(function (m) { if (m.level === "maybe") keep[m.benefit.id] = keep[m.benefit.id] || 2; });
    (list || []).forEach(function (b) {
      if (!keep[b.id] || (t[b.id] && (t[b.id].s === "skip" || t[b.id].s === "done"))) return;
      var d = b.deadline || {}; if (d.type !== "date") return;
      if (d.start && d.start > today) ev.push({ kind: "benefit-start", id: b.id, title: b.name, date: d.start });
      if (d.end && d.end >= today) ev.push({ kind: "benefit-deadline", id: b.id, title: b.name, date: d.end });
    });
    (anns || []).forEach(function (a) {
      if (!keep[a.id]) return;
      Core.apply.dates(a, { sido: p.sido, wantSido: (p.apply || {}).wantSido }).forEach(function (e) { if (e.date >= today) ev.push({ kind: "apply-" + e.key, id: a.id, title: a.name + " " + e.label, date: e.date }); });
    });
    ev.forEach(function (e) { e.dday = days(today, e.date); e.saved = saved.indexOf(e.id) >= 0; e.state = t[e.id] ? t[e.id].s : null; e._p = keep[e.id] === 1 ? 0 : 1; });
    ev.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._p - b._p; });
    ev.forEach(function (e) { delete e._p; });
    var thisWeek = ev.filter(function (e) { return e.dday <= 7; }).slice(0, 10), soon = ev.filter(function (e) { return e.dday >= 8 && e.dday <= 30; }).slice(0, 10);
    var top = res.filter(function (m) { var s = t[m.benefit.id] && t[m.benefit.id].s; return s !== "skip" && s !== "done" && s !== "applied"; }).slice(0, 3);
    var c = Core.track.summary(p), next = null;
    ["preparing", "interested", "applied", "waiting"].some(function (s) { for (var k in t) if (t[k].s === s) { var b = (list || []).filter(function (x) { return x.id === k; })[0] || (anns || []).filter(function (x) { return x.id === k; })[0]; next = { id: k, title: b ? b.name : k, state: s }; return true; } return false; });
    var hints = Core.match.hints(p, list, today), F = ["birth", "gender", "sido", "incomeBand", "household", "status"], filled = F.filter(function (f) { return !empty(p, f); }).length;
    var urgent = thisWeek.filter(function (e) { return e.dday <= 1; });
    var banner = urgent.length ? { tone: "urgent", text: (urgent.some(function (e) { return e.dday === 0; }) ? "오늘" : "내일") + " 챙길 일정이 " + urgent.length + "건 있어요" } : null;
    return { thisWeek: thisWeek, soon: soon, top: top, progress: { counts: c, next: next },
      completeness: { pct: Math.round(filled / F.length * 100), filled: filled, total: F.length, missing: hints.map(function (x) { return { field: x.field, label: x.label, gain: x.gain, hint: x.label + "을(를) 넣으면 " + x.gain + "개가 더 정확해져요" }; }) },
      banner: banner };
  } };

  /* --- share --- */
  function dl(b) { var d = b.deadline || {}; return d.type === "always" ? "상시" : d.type === "date" && d.end ? "마감 " + d.end : "마감 알 수 없음"; }
  if (need("share")) Core.share = {
    summaryText: function (p, results, today, o) {
      o = o || {}; var lim = o.limit || 10, L = ["[혜택챙김] 확인해 볼 만한 혜택 (" + today + ")", "공공데이터 기반 참고용이에요.", ""];
      (results || []).slice(0, lim).forEach(function (m, i) { var b = m.benefit || m; L.push((i + 1) + ". " + b.name, "   " + b.agency + " · " + dl(b), "   " + (b.applyUrl || b.detailUrl || "신청 주소 없음")); });
      L.push("", "앱에서 확인한 후보이며 실제 자격은 소관기관이 확인해요."); return L.join("\n");
    },
    listText: function (items) { var L = ["[혜택챙김] 저장한 목록", ""]; (items || []).forEach(function (b, i) { L.push((i + 1) + ". " + b.name + (b.agency ? " · " + b.agency : "")); }); L.push("", "참고용 목록이에요. 실제 자격은 소관기관이 확인해요."); return L.join("\n"); }
  };

  /* --- calendar --- */
  if (need("calendar")) Core.calendar = {
    month: function (events, y, m, today) {
      var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), weeks = [], wk = [];
      var by = {}; (events || []).forEach(function (e) { (by[e.date] = by[e.date] || []).push({ id: e.id, title: e.title, kind: e.kind }); });
      for (var i = 0; i < first; i++) wk.push({ date: null, inMonth: false, today: false, items: [] });
      for (var d = 1; d <= n; d++) { var s = iso(y, m, d); wk.push({ date: s, inMonth: true, today: s === today, items: by[s] || [] }); if (wk.length === 7) { weeks.push(wk); wk = []; } }
      if (wk.length) { while (wk.length < 7) wk.push({ date: null, inMonth: false, today: false, items: [] }); weeks.push(wk); }
      return { year: y, month: m, weeks: weeks };
    },
    eventsFor: function (items, p) {
      var out = [];
      (items || []).forEach(function (it) {
        if (!it) return;
        if (it.deadline) { var d = it.deadline; if (d.type === "date") { if (d.start) out.push({ id: it.id, title: it.name + " 신청 시작", kind: "benefit-start", date: d.start }); if (d.end) out.push({ id: it.id, title: it.name + " 마감", kind: "benefit-deadline", date: d.end }); } }
        else Core.apply.dates(it, { sido: p && p.sido }).forEach(function (e) { out.push({ id: it.id, title: it.name + " " + e.label, kind: "apply-" + e.key, date: e.date }); });
      });
      return out;
    }
  };

  if (need("data.validateWinscores")) Core.data.validateWinscores = function (j) {
    var ok = [], bad = 0; (Array.isArray(j) ? j : []).forEach(function (x) { if (x && x.name && Array.isArray(x.rows)) ok.push(x); else bad++; }); return { items: ok, skipped: bad };
  };
})(typeof window !== "undefined" ? window : this);
