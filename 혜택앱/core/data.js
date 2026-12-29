/* Core.data — 데이터 파일 검증과 신선도. 불량 항목은 건너뛰고 몇 개를 건너뛰었는지 알려 준다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./vocab.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.data = factory(root.HkCore.date, root.HkCore.vocab); }
})(typeof self !== "undefined" ? self : this, function (D, V) {
  "use strict";
  var STALE_DAYS = 3;

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function str(x) { return typeof x === "string" ? x : ""; }
  function strOrNull(x) { return typeof x === "string" && x ? x : null; }
  function dateOrNull(x) { return D.isISO(x) ? x : null; }
  function numOrNull(x) { return typeof x === "number" && isFinite(x) ? x : null; }
  function listOf(x, allowed) { return Array.isArray(x) ? x.filter(function (v) { return typeof v === "string" && (!allowed || allowed.indexOf(v) >= 0); }) : []; }
  function httpOrNull(x) { return typeof x === "string" && /^https?:\/\//i.test(x) ? x : null; }   // javascript: 등 다른 주소는 버린다

  /* 혜택 하나를 정리. 필수(id·source·name·deadline.type)가 틀리면 이유 문자열 */
  function cleanBenefit(b) {
    if (!isObj(b)) return "객체가 아님";
    if (!str(b.id)) return "id 없음";
    if (V.SOURCE_KEYS.indexOf(b.source) < 0) return "알 수 없는 출처";
    if (!str(b.name).trim()) return "이름 없음";
    var dl = isObj(b.deadline) ? b.deadline : null;
    if (!dl || ["always", "date", "unknown"].indexOf(dl.type) < 0) return "마감 형식 오류";
    var t = isObj(b.tags) ? b.tags : {}, r = isObj(b.region) ? b.region : {};
    return {
      id: b.id, source: b.source, name: b.name.trim(), agency: str(b.agency), summary: str(b.summary).slice(0, 200),
      targetText: str(b.targetText), criteriaText: str(b.criteriaText), contentText: str(b.contentText), howText: str(b.howText),
      docsText: str(b.docsText),   // v2 선택 필드: 구비서류 원문(없으면 "")
      applyUrl: httpOrNull(b.applyUrl), detailUrl: httpOrNull(b.detailUrl), phone: strOrNull(b.phone), online: b.online === true,
      deadline: { type: dl.type, start: dateOrNull(dl.start), end: dateOrNull(dl.end), raw: str(dl.raw) },
      region: { sido: strOrNull(r.sido), sigungu: strOrNull(r.sigungu) },
      tags: { ageMin: numOrNull(t.ageMin), ageMax: numOrNull(t.ageMax), gender: t.gender === "M" || t.gender === "F" ? t.gender : null,
        incomeBands: listOf(t.incomeBands, V.INCOME_BANDS), household: listOf(t.household), status: listOf(t.status) },
      textRestrictions: listOf(b.textRestrictions),
      kind: ["biz", "farm", "minor", "special"].indexOf(b.kind) >= 0 ? b.kind : null,   // 사업자용·농어업인용·체험/견학·특정인용(tools/audience.py). 없으면 개인용
      big: [1, 2, 3, 4].indexOf(b.big) >= 0 ? b.big : 0, bigLow: b.bigLow === true, cash: b.cash === true,       // 먼저 보일 순서(4가 가장 앞)·저소득용
      modified: dateOrNull(b.modified)
    };
  }

  function period(x) { x = isObj(x) ? x : {}; return { start: dateOrNull(x.start), end: dateOrNull(x.end) }; }
  function flag(x) { return x === true || x === false ? x : null; }
  function cleanAnnouncement(a) {
    if (!isObj(a)) return "객체가 아님";
    if (!str(a.id)) return "id 없음";
    if (!str(a.name).trim()) return "이름 없음";
    var f = isObj(a.flags) ? a.flags : {};
    return {
      id: a.id, name: a.name.trim(), sido: str(a.sido), address: str(a.address), households: numOrNull(a.households),
      noticeDate: dateOrNull(a.noticeDate), winnerDate: dateOrNull(a.winnerDate), homepage: httpOrNull(a.homepage), noticeUrl: httpOrNull(a.noticeUrl),
      type: ["remainder", "optional"].indexOf(a.type) >= 0 ? a.type : "apt", general: period(a.general), contract: period(a.contract),
      moveIn: typeof a.moveIn === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(a.moveIn) ? a.moveIn : null,
      phone: strOrNull(a.phone), developer: strOrNull(a.developer), builder: strOrNull(a.builder),
      types: (Array.isArray(a.types) ? a.types : []).filter(function (t) { return isObj(t) && str(t.ty).trim(); }).map(function (t) {
        return { ty: str(t.ty).trim(), general: numOrNull(t.general), special: numOrNull(t.special), price: numOrNull(t.price) > 0 ? t.price : null }; }),
      special: period(a.special), rank1Area: period(a.rank1Area), rank1Gg: period(a.rank1Gg), rank1Etc: period(a.rank1Etc),
      rank2Area: period(a.rank2Area), rank2Gg: period(a.rank2Gg), rank2Etc: period(a.rank2Etc),
      flags: { speculative: flag(f.speculative), adjust: flag(f.adjust), priceCap: flag(f.priceCap), publicLand: flag(f.publicLand) },
      kind: ["private", "public"].indexOf(a.kind) >= 0 ? a.kind : "unknown"
    };
  }

  function validate(json, clean) {
    if (!Array.isArray(json)) return { items: [], total: 0, skipped: 0, problems: [], error: "목록 형식이 아니에요" };
    var items = [], problems = [], seen = {};
    json.forEach(function (x, i) {
      var r = clean(x);
      if (typeof r === "string") { problems.push({ index: i, reason: r }); return; }
      if (Object.prototype.hasOwnProperty.call(seen, r.id)) { problems.push({ index: i, reason: "id 중복" }); return; }
      seen[r.id] = true; items.push(r);
    });
    return { items: items, total: json.length, skipped: problems.length, problems: problems.slice(0, 20), error: null };
  }
  /* 지난 청약 당첨 가점(winscores.json, 있을 때만). 사실만 보여 주는 용도이며 가능성 계산에 쓰지 않는다.
     [{houseManageNo, pblancNo, name, sido, rows:[{type, kind, min|null, avg|null, max|null}]}]. 점수가 하나도 없는 행·항목은 건너뜀.
     결과 항목에는 중복 확인용 id("<houseManageNo>:<pblancNo>")가 붙는다. */
  function score(x) { return typeof x === "number" && isFinite(x) && x >= 0 ? x : null; }
  function idPart(x) { return typeof x === "number" && isFinite(x) ? String(x) : str(x).trim(); }
  function cleanWinscore(w) {
    if (!isObj(w)) return "객체가 아님";
    var h = idPart(w.houseManageNo), pb = idPart(w.pblancNo);
    if (!h) return "houseManageNo 없음";
    var rows = (Array.isArray(w.rows) ? w.rows : []).filter(isObj).map(function (r) {
      return { type: str(r.type).trim(), kind: str(r.kind).trim(), min: score(r.min), avg: score(r.avg), max: score(r.max) };
    }).filter(function (r) { return r.type && (r.min !== null || r.avg !== null || r.max !== null); });
    if (!rows.length) return "가점 행 없음";
    return { id: h + ":" + pb, houseManageNo: h, pblancNo: pb, name: str(w.name).trim(), sido: str(w.sido).trim(), rows: rows };
  }
  function validateWinscores(json) { return validate(json, cleanWinscore); }

  function validateBenefits(json) { return validate(json, cleanBenefit); }
  function validateAnnouncements(json) { return validate(json, cleanAnnouncement); }

  /* fetchedAt 의 날짜 부분(그 시간대 기준 날짜)과 오늘의 차이. 3일 초과면 stale */
  function staleness(meta, todayISO) {
    var f = isObj(meta) && typeof meta.fetchedAt === "string" ? meta.fetchedAt.slice(0, 10) : null;
    if (!f || !D.isISO(f) || !D.isISO(todayISO)) return { state: "missing", days: null };
    var days = Math.max(0, D.diff(f, todayISO));
    return { state: days > STALE_DAYS ? "stale" : "ok", days: days };
  }

  return { validateBenefits: validateBenefits, validateAnnouncements: validateAnnouncements, validateWinscores: validateWinscores,
    staleness: staleness, STALE_DAYS: STALE_DAYS };
});
