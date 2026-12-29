/* Core.match / Core.dedupe — 프로필과 혜택 목록을 맞춰 본다(SPEC 3).
   결과는 "해당될 수 있어요"(maybe) / "확인이 필요해요"(check) 두 단계뿐. 프로필이 비어 있으면 그 조건으로 빼지 않고 needs 에 적는다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./region.js"), require("./vocab.js"), require("./worth.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.match = factory(root.HkCore.date, root.HkCore.region, root.HkCore.vocab, root.HkCore.worth); }
})(typeof self !== "undefined" ? self : this, function (D, R, V, W) {
  "use strict";

  /* 사용자에게 보일 "확인할 것" 문구(한 곳에서 관리) */
  var NEEDS = {
    age: "나이를 입력하면 더 정확해져요",
    gender: "성별을 입력하면 더 정확해져요",
    income: "소득 구간을 고르면 더 정확해져요",
    sido: "사는 곳을 입력하면 더 정확해져요",
    sigungu: "시군구를 입력하면 더 정확해져요",
    sigunguDetail: "사는 곳의 구·동까지 원문에서 확인하세요",
    regionText: "지역 조건은 원문에서 확인하세요",
    household: "가구 상황을 고르면 더 정확해져요",
    noHouse: "무주택 조건이 있어요. 원문에서 확인하세요",
    status: "내 상황(임신·구직 등)을 고르면 더 정확해져요",
    special: "이름에 적힌 대상(직업·상황)이 맞는지 원문에서 확인하세요"
  };
  var RESTRICTION_NEEDS = {
    "재산": "재산 기준은 원문에서 확인하세요",
    "건강보험료": "건강보험료 기준은 원문에서 확인하세요",
    "차상위": "차상위 해당 여부는 원문에서 확인하세요",
    "기초생활": "기초생활수급 여부는 원문에서 확인하세요",
    "근로": "근로 조건은 원문에서 확인하세요",
    "거주기간": "거주 기간 조건은 원문에서 확인하세요",
    "소득": "소득 기준은 원문에서 확인하세요",
    "원문": "자세한 조건은 원문에서 확인하세요"      // 파이프라인이 상세 원문을 못 받았을 때
  };
  function restrictionNeed(kw) { return RESTRICTION_NEEDS[kw] || (String(kw) + " 조건은 원문에서 확인하세요"); }
  function pushU(list, s) { if (list.indexOf(s) < 0) list.push(s); }
  function arr(x) { return Array.isArray(x) ? x : []; }

  function ageRangeText(min, max) {
    if (min !== null && max !== null) return min + "~" + max + "세";
    if (min !== null) return min + "세 이상";
    return max + "세 이하";
  }
  function num(x) { return typeof x === "number" && isFinite(x) ? x : null; }

  /* 마감까지 남은 날. 마감 날짜가 없으면 null */
  function ddayOf(b, todayISO) {
    var dl = b.deadline || {};
    if (dl.type !== "date" || !D.isISO(dl.end)) return null;
    return D.diff(todayISO, dl.end);
  }

  /* '아이를 키워요'를 안 눌렀어도 아이 지원이 맞는 사람: 임신·출산, 만 19세 미만 본인 */
  function hasChild(p, age) {
    var s = arr(p.status);
    return s.indexOf("pregnant") >= 0 || s.indexOf("birth") >= 0 || (age !== null && age < 19);
  }

  /* 혜택 하나 판정. 제외면 null */
  function judge(p, b, todayISO, age) {
    var t = b.tags || {}, reasons = [], needs = [], exact = 0;
    var dl = b.deadline || {};
    if (dl.type === "date" && D.isISO(dl.end) && dl.end < todayISO) return null;            // 마감 지남
    /* 사업자용·농어업인용은 그렇다고 고른 사람에게만, 체험·견학 같은 것은 맞춤 목록에 넣지 않는다 */
    if (b.kind === "minor") return null;
    var job = b.kind === "biz" ? "founder" : b.kind === "farm" ? "farmer" : null;
    if (job && arr(p.status).indexOf(job) < 0) return null;

    var amin = num(t.ageMin), amax = num(t.ageMax);
    if (amin !== null || amax !== null) {
      if (age === null) pushU(needs, NEEDS.age);
      else if ((amin !== null && age < amin) || (amax !== null && age > amax)) return null;
      else { exact++; reasons.push({ kind: "age", label: "만 " + age + "세 · 대상 " + ageRangeText(amin, amax) }); }
    }

    if (t.gender === "M" || t.gender === "F") {
      if (!p.gender) pushU(needs, NEEDS.gender);
      else if (p.gender !== t.gender) return null;
      else { exact++; reasons.push({ kind: "gender", label: V.GENDER[t.gender] + " 대상" }); }
    }

    var bands = arr(t.incomeBands);
    if (bands.length) {
      if (!p.incomeBand || p.incomeBand === "unknown") pushU(needs, NEEDS.income);
      else if (bands.indexOf(p.incomeBand) < 0) return null;
      else { exact++; reasons.push({ kind: "income", label: V.INCOME[p.incomeBand] }); }
    }

    var reg = b.region || {};
    if (reg.sido) {
      var bs = R.normalizeSido(reg.sido), us = R.normalizeSido(p.sido);
      if (!bs) pushU(needs, NEEDS.regionText);
      else if (!us) pushU(needs, NEEDS.sido);
      else if (!R.sameSido(bs, us)) return null;   // 통합 시도(전남광주통합특별시)는 옛 광주광역시·전라남도와 같은 곳
      else {
        var label = bs;
        if (reg.sigungu) {
          if (!p.sigungu) pushU(needs, NEEDS.sigungu);
          else {
            var same = R.sameSigungu(reg.sigungu, p.sigungu);
            if (same === false) return null;
            if (same === null) pushU(needs, NEEDS.sigunguDetail);
            else label = bs + " " + R.normalizeSigungu(reg.sigungu);
          }
        }
        exact++; reasons.push({ kind: "region", label: label });
      }
    } else if (reg.sigungu) {
      pushU(needs, NEEDS.regionText);   // 시군구만 있고 시도가 없으면 판단하지 않는다
    }

    var groups = [["household", V.HOUSEHOLD, NEEDS.household], ["status", V.STATUS, NEEDS.status]];
    for (var g = 0; g < groups.length; g++) {
      var key = groups[g][0], labels = groups[g][1], want = arr(t[key]), mine = arr(p[key]);
      if (!want.length) continue;
      if (key === "household" && want.indexOf("child") >= 0 && mine.indexOf("child") < 0 && hasChild(p, age)) mine = mine.concat(["child"]);
      if (!mine.length) {
        if (p.tagsDone === true) {                                          // 다 보고 안 골랐다 = 해당 없음
          if (want.indexOf("no_house") < 0) return null;
          pushU(needs, NEEDS.noHouse); continue;
        }
        pushU(needs, groups[g][2]); continue;                               // 아직 안 물어봄 = 모름, 빼지 않는다
      }
      if (key === "status" && job && want.indexOf(job) < 0) want = want.concat([job]);             // 사업자·농어업인용은 위에서 이미 맞춰 봄
      var both = want.filter(function (x) { return mine.indexOf(x) >= 0; });
      if (!both.length) {
        if (want.indexOf("no_house") < 0) return null;
        pushU(needs, NEEDS.noHouse); continue;                               // 무주택은 안 누르고 지나치기 쉬워(월세 지원 등) 빼지 않고 확인하게 한다
      }
      both.forEach(function (x) { exact++; reasons.push({ kind: key, label: labels[x] || x }); });
    }

    if (job && !arr(t.status).length) { exact++; reasons.push({ kind: "status", label: V.STATUS[job] }); }

    var restr = arr(b.textRestrictions);
    restr.forEach(function (kw) { pushU(needs, restrictionNeed(kw)); });

    var special = b.kind === "special";      // 앱에 고를 칸이 없는 특정인용: 맞다고 말하지 않고 맨 뒤로
    if (special) pushU(needs, NEEDS.special);
    var level = (exact >= 1 && !needs.length && !restr.length) ? "maybe" : "check";
    var out = { benefit: b, level: level, reasons: reasons, needs: needs, dday: ddayOf(b, todayISO), exact: exact, pri: W.priority(b, p, todayISO) };
    if (special) out.special = true;
    return out;
  }

  function strCmp(a, b) { a = String(a || ""); b = String(b || ""); return a < b ? -1 : a > b ? 1 : 0; }
  function compare(x, y) {
    if (!x.special !== !y.special) return x.special ? 1 : -1;
    if ((x.pri || 0) !== (y.pri || 0)) return (y.pri || 0) - (x.pri || 0);      // 많이 찾고 큰 것 먼저(자료의 big)
    if (x.level !== y.level) return x.level === "maybe" ? -1 : 1;
    if (x.exact !== y.exact) return y.exact - x.exact;
    var dx = x.dday === null ? Infinity : x.dday, dy = y.dday === null ? Infinity : y.dday;
    if (dx !== dy) return dx < dy ? -1 : 1;
    var ox = x.benefit.online === true, oy = y.benefit.online === true;
    if (ox !== oy) return ox ? -1 : 1;
    return strCmp(x.benefit.name, y.benefit.name) || strCmp(x.benefit.id, y.benefit.id);
  }

  function match(profile, benefits, todayISO) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var p = profile || {};
    var age = p.birth ? D.ageOn(p.birth, todayISO) : null;
    var out = [];
    arr(benefits).forEach(function (b) { if (b && typeof b === "object") { var r = judge(p, b, todayISO, age); if (r) out.push(r); } });
    return out.sort(compare);
  }

  /* 같은 혜택이 여러 출처에 있으면 하나만. 키 = 띄어쓰기·기호를 뺀 소관기관명+서비스명.
     고르는 순서: 출처 우선순위(gov24 > welfare_local > welfare_central > youth > scholar) → 같은 출처면 수정일 최신 → id 사전순.
     결과 순서는 각 키가 처음 나온 자리 그대로. */
  var PRIORITY = { gov24: 0, welfare_local: 1, welfare_central: 2, youth: 3, scholar: 4 };
  function normKey(s) { return String(s || "").toLowerCase().replace(/[\s ·ㆍ.,()\[\]{}<>「」『』\-_'"“”‘’~!?/]+/g, ""); }
  function better(a, b) {   // a 가 b 보다 나은가
    var pa = PRIORITY.hasOwnProperty(a.source) ? PRIORITY[a.source] : 99, pb = PRIORITY.hasOwnProperty(b.source) ? PRIORITY[b.source] : 99;
    if (pa !== pb) return pa < pb;
    var ma = D.isISO(a.modified) ? a.modified : "", mb = D.isISO(b.modified) ? b.modified : "";
    if (ma !== mb) return ma > mb;
    return strCmp(a.id, b.id) < 0;
  }
  function dedupe(benefits) {
    var order = [], pick = {};
    arr(benefits).forEach(function (b) {
      if (!b || typeof b !== "object") return;
      var k = normKey(b.agency) + "|" + normKey(b.name);
      if (!Object.prototype.hasOwnProperty.call(pick, k)) { order.push(k); pick[k] = b; }
      else if (better(b, pick[k])) pick[k] = b;
    });
    return order.map(function (k) { return pick[k]; });
  }

  return { match: match, dedupe: dedupe, NEEDS: NEEDS, restrictionNeed: restrictionNeed, compare: compare, normKey: normKey, PRIORITY: PRIORITY };
});
