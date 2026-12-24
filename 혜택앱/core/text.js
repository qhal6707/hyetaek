/* Core.text — 선정기준·지원대상 원문에서 중요한 말을 표시(highlight), 구비서류 문자열을 목록으로(docs).
   highlight 는 원문 글자를 하나도 바꾸지 않는다: 조각의 t 를 모두 이으면 입력과 같다(시험으로 보장). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./region.js"));
  else { root.HkCore = root.HkCore || {}; root.HkCore.text = factory(root.HkCore.region); }
})(typeof self !== "undefined" ? self : this, function (R) {
  "use strict";
  var CMP = "(?:이하|이내|미만|초과|이상)";
  /* 순서가 우선순위다(같은 자리에서 앞 규칙이 이김). 모든 규칙은 빈 문자열과 맞지 않아야 한다. 안쪽 괄호는 전부 (?: ) */
  var RULES = [
    { mark: "income", re: "(?:기준\\s*)?중위소득\\s*\\d+(?:\\.\\d+)?\\s*%(?:\\s*" + CMP + ")?" },
    { mark: "income", re: "(?:기준\\s*)?중위소득" },
    { mark: "income", re: "소득인정액|소득\\s*기준|소득" },
    { mark: "income", re: "\\d+(?:\\.\\d+)?\\s*%(?:\\s*" + CMP + ")?" },
    { mark: "asset", re: "금융재산|일반재산|재산|자산" },
    { mark: "age", re: "만\\s*\\d{1,3}\\s*세?\\s*[~∼～\\-]\\s*(?:만\\s*)?\\d{1,3}\\s*세(?:\\s*(?:이하|미만|이상|초과|까지))?" },
    { mark: "age", re: "만\\s*\\d{1,3}\\s*세(?:\\s*(?:이상|이하|미만|초과|부터|까지))?" },
    { mark: "age", re: "\\d{1,3}\\s*세?\\s*[~∼～]\\s*\\d{1,3}\\s*세(?:\\s*(?:이하|미만|이상|초과|까지))?" },
    { mark: "age", re: "\\d{1,3}\\s*세\\s*" + CMP },
    { mark: "period", re: "\\d{4}\\s*[.\\-/년]\\s*\\d{1,2}\\s*[.\\-/월]\\s*\\d{1,2}\\s*일?\\.?(?:\\s*\\([월화수목금토일]\\))?(?:\\s*까지)?" },
    { mark: "period", re: "\\d+\\s*개월(?:\\s*(?:이상|이내|미만|동안|간|이후))?" },
    { mark: "period", re: "\\d+\\s*(?:년|주|일)\\s*(?:이상|이내|미만|동안|간|이후)" },
    { mark: "period", re: "신청\\s*기간|신청\\s*기한|기간|기한|까지" },
    { mark: "region", re: R.SIDO.join("|") },
    { mark: "region", re: "시·군·구|시ㆍ군ㆍ구|시군구|읍·면·동|읍ㆍ면ㆍ동|읍면동|주민등록|전입|관내|거주" },
    { mark: "must", re: "중복\\s*(?:지원|수혜|신청)?\\s*불가|반드시|제외|불가능|불가|필수" }
  ];
  var MARKS = ["income", "asset", "age", "region", "period", "must"];
  var BIG = new RegExp(RULES.map(function (r) { return "(" + r.re + ")"; }).join("|"), "g");
  var LEGEND = { income: "소득", asset: "재산", age: "나이", region: "지역·거주", period: "기간", must: "꼭 볼 조건" };

  /* [{t, mark}] — mark 는 null 또는 income/asset/age/region/period/must. 빈 입력(또는 글자가 아님)이면 [] */
  function highlight(text) {
    var s = typeof text === "string" ? text : "";
    if (!s) return [];
    var out = [], last = 0, m;
    BIG.lastIndex = 0;
    while ((m = BIG.exec(s)) !== null) {
      if (!m[0]) { BIG.lastIndex++; continue; }   // 안전장치(빈 매치가 생기지 않게 짰지만)
      var mark = null;
      for (var g = 1; g < m.length; g++) if (m[g] !== undefined) { mark = RULES[g - 1].mark; break; }
      if (m.index > last) out.push({ t: s.slice(last, m.index), mark: null });
      out.push({ t: m[0], mark: mark });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ t: s.slice(last), mark: null });
    return out;
  }

  /* 구비서류: benefit.docsText 를 줄바꿈·쉼표·가운뎃점·번호(1. 1) ① - • 가.) 기준으로 나눈다. 괄호 안은 나누지 않는다.
     앞의 번호·기호는 떼고, 빈 것·중복은 버리고, 최대 12개. 없으면 [] */
  var MAX_DOCS = 12;
  var OPEN = "([{「『〔<（", CLOSE = ")]}」』〕>）";
  var SEP = "\n,·ㆍ、;，";
  var BULLET_RE = /^(?:\d{1,2}[.)]|[가나다라마바사아자차카타파하][.)])\s/;   // 줄 중간에서 나누는 번호(기호 -·• 는 줄 처음에서만 뗀다)
  var STRIP_RE = /^\s*(?:(?:\d{1,2}[.)](?!\d)|[가나다라마바사아자차카타파하][.)](?=\s)|[①-⑳]|[-•○●▪■□◦*])\s*)+/;
  function docs(benefit) {
    var s = benefit && typeof benefit.docsText === "string" ? benefit.docsText.replace(/\r\n?/g, "\n") : "";
    if (!s.trim()) return [];
    var parts = [], cur = "", depth = 0;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (depth === 0) {
        if (SEP.indexOf(ch) >= 0) { parts.push(cur); cur = ""; continue; }
        // 번호 앞에서 나눈다: 줄 처음이거나 공백 뒤(바로 앞 글자가 숫자·마침표가 아닐 때 — 날짜 "2026. 1. 2." 보호)
        if (cur.trim()) {
          if (/[①-⑳]/.test(ch)) { parts.push(cur); cur = ""; }
          else if (/\s/.test(s.charAt(i - 1) || "") && BULLET_RE.test(s.slice(i, i + 4))) {
            var prev = cur.replace(/\s+$/, "");
            if (!/[\d.]$/.test(prev)) { parts.push(cur); cur = ""; }
          }
        }
      }
      if (OPEN.indexOf(ch) >= 0) depth++;
      else if (CLOSE.indexOf(ch) >= 0 && depth > 0) depth--;
      cur += ch;
    }
    parts.push(cur);
    var out = [];
    parts.forEach(function (p) {
      var t = p.replace(STRIP_RE, "").replace(/\s+/g, " ").trim();
      if (!t || !/[0-9A-Za-z가-힣]/.test(t)) return;
      if (out.indexOf(t) < 0) out.push(t);
    });
    return out.slice(0, MAX_DOCS);
  }

  return { highlight: highlight, docs: docs, MARKS: MARKS, LEGEND: LEGEND, MAX_DOCS: MAX_DOCS };
});
