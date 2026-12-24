/* Core.share — 카카오톡·문자에 붙여 넣을 평문.
   개인 조건(나이·소득·지역·가구·상태, 이유 칩, 메모, 진행 상태)은 절대 넣지 않는다. 프로필 이름(label)도 includeLabel:true 일 때만.
   문구 규칙(SPEC 0.2): 후보·참고용으로만 말하고, 자격 판단은 소관 기관이 한다고 끝에 적는다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./date.js"), require("./apply.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.share = factory(root.HkCore.date, root.HkCore.apply); }
})(typeof self !== "undefined" ? self : this, function (D, A) {
  "use strict";
  var NOTE = "공공데이터 기반 참고용이에요. 최종 판단은 소관 기관이 해요.";
  var FOOT = "앱에서 확인한 후보이며 실제 자격은 소관기관이 확인해요.";
  var APP = "혜택챙김";

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function http(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null; }
  function one(s) { return String(s || "").replace(/\s+/g, " ").trim(); }   // 줄바꿈이 끼어 들어 형식이 깨지지 않게

  function deadlineText(b, todayISO) {
    var dl = isObj(b.deadline) ? b.deadline : {};
    if (dl.type === "always") return "신청 기한: 상시";
    if (dl.type === "date" && D.isISO(dl.end)) {
      var n = D.isISO(todayISO) ? D.diff(todayISO, dl.end) : null;
      var tail = n === null ? "" : n < 0 ? " · 마감 지남" : n === 0 ? " · 오늘 마감" : " · D-" + n;
      return "마감: " + D.korean(dl.end) + tail;
    }
    if (dl.type === "date" && D.isISO(dl.start)) return "신청 시작: " + D.korean(dl.start) + " (마감일은 원문에서 확인)";
    return "신청 기한: 원문에서 확인이 필요해요";
  }

  function benefitLines(b, i, todayISO) {
    var lines = [(i + 1) + ". " + one(b.name)];
    if (one(b.agency)) lines.push("   소관기관: " + one(b.agency));
    lines.push("   " + deadlineText(b, todayISO));
    var link = http(b.applyUrl) || http(b.detailUrl);
    lines.push("   " + (link ? "공식 신청처: " + link : "공식 신청처: 소관기관에 문의하세요"));
    return lines;
  }

  function guideLines(g, i, todayISO) {   // 상황별 할 일·해마다 오는 일정
    var lines = [(i + 1) + ". " + one(g.name) + (one(g.agency) ? " (" + one(g.agency) + ")" : "")], dl = isObj(g.deadline) ? g.deadline : {};
    if (D.isISO(dl.end)) { var n = D.isISO(todayISO) ? D.diff(todayISO, dl.end) : null; lines.push("   " + (one(dl.endLabel) || "기한") + ": " + D.korean(dl.end) + (n === null ? "" : n === 0 ? " · 오늘" : n > 0 ? " · D-" + n : " · 지남")); }
    if (http(g.applyUrl)) lines.push("   바로가기: " + http(g.applyUrl));
    return lines;
  }

  function announcementLines(a, i) {
    var lines = [(i + 1) + ". " + one(a.name) + (one(a.sido) ? " (" + one(a.sido) + ")" : "")];
    A.dates(a, null).forEach(function (e) {   // 사는 곳을 넣지 않는다: 1·2순위는 해당지역 일정
      lines.push("   " + e.label + ": " + D.korean(e.date) + (e.end && e.end !== e.date ? " ~ " + D.korean(e.end) : ""));
    });
    var link = http(a.homepage);
    lines.push("   " + (link ? "공고·홈페이지: " + link : "공고문은 공식 청약 사이트에서 확인하세요"));
    return lines;
  }

  /* summaryText(profile, results, todayISO, {limit:10, includeLabel:false})
     results: MatchResult[] (또는 Benefit[]). 이름·소관기관·마감·공식 링크만 넣는다 */
  function summaryText(profile, results, todayISO, opts) {
    if (!D.isISO(todayISO)) throw new Error("오늘 날짜(todayISO)가 필요해요: YYYY-MM-DD");
    var o = isObj(opts) ? opts : {};
    var limit = typeof o.limit === "number" && o.limit >= 1 ? Math.floor(o.limit) : 10;
    var list = (Array.isArray(results) ? results : []).map(function (r) { return isObj(r) && isObj(r.benefit) ? r.benefit : r; })
      .filter(function (b) { return isObj(b) && one(b.name); });
    var shown = list.slice(0, limit);
    var who = o.includeLabel === true && profile && one(profile.label) ? one(profile.label) + " · " : "";
    var out = ["[" + APP + "] " + who + "확인해 볼 혜택 " + shown.length + "건 (" + D.korean(todayISO) + " 기준)", NOTE, ""];
    if (!shown.length) out.push("공유할 항목이 없어요.");
    shown.forEach(function (b, i) { out = out.concat(benefitLines(b, i, todayISO)); out.push(""); });
    if (list.length > shown.length) { out.push("그 밖에 " + (list.length - shown.length) + "건은 앱에서 확인하세요."); out.push(""); }
    out.push(FOOT);
    return out.join("\n");
  }

  /* 저장 목록 버전. items = Benefit/Announcement 객체. todayISO 를 주면 D-day 를 붙인다(선택) */
  function listText(items, todayISO) {
    var list = (Array.isArray(items) ? items : []).filter(function (x) { return isObj(x) && one(x.name); });
    var today = D.isISO(todayISO) ? todayISO : null;
    var out = ["[" + APP + "] 저장한 목록 " + list.length + "건" + (today ? " (" + D.korean(today) + " 기준)" : ""), NOTE, ""];
    if (!list.length) out.push("저장한 항목이 없어요.");
    list.forEach(function (x, i) {
      var isAnn = "rank1Area" in x || "winnerDate" in x || "special" in x;
      out = out.concat(x.source === "guide" ? guideLines(x, i, today) : isAnn ? announcementLines(x, i) : benefitLines(x, i, today));
      out.push("");
    });
    out.push(FOOT);
    return out.join("\n");
  }

  return { summaryText: summaryText, listText: listText, NOTE: NOTE, FOOT: FOOT };
});
