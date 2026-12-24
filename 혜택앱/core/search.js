/* Core.search — 혜택 검색. 공백으로 나눈 낱말이 모두(AND) 이름·소관기관·요약 중 어딘가에 들어 있으면 결과.
   한글 부분일치, 초성 검색("ㅊㄴ" → "청년…", "청ㄴ" 처럼 섞어도 됨), 띄어쓰기 무시.
   정렬: 낱말마다 가장 무거운 칸의 점수(이름 3 > 기관 2 > 요약 1)를 더한 값이 큰 순, 같으면 원래 순서. 빈 질의는 전체. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.search = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
  var FIELDS = [["name", 3], ["agency", 2], ["summary", 1]];

  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
  function choOf(ch) {
    var c = ch.charCodeAt(0);
    return c >= 0xAC00 && c <= 0xD7A3 ? CHO[Math.floor((c - 0xAC00) / 588)] : ch;
  }
  /* field 안에 q 가 있는가. q 의 글자가 초성 자음이면 field 글자의 초성과 비교 */
  function contains(field, q) {
    if (!q) return true;
    var hasJamo = false;
    for (var k = 0; k < q.length; k++) if (CHO.indexOf(q.charAt(k)) >= 0) { hasJamo = true; break; }
    if (!hasJamo) return field.indexOf(q) >= 0;
    var n = field.length, m = q.length;
    for (var i = 0; i + m <= n; i++) {
      var ok = true;
      for (var j = 0; j < m; j++) {
        var fc = field.charAt(i + j), qc = q.charAt(j);
        if (fc === qc) continue;
        if (CHO.indexOf(qc) >= 0 && choOf(fc) === qc) continue;
        ok = false; break;
      }
      if (ok) return true;
    }
    return false;
  }

  function search(benefits, query) {
    var list = Array.isArray(benefits) ? benefits : [];
    var tokens = String(query === undefined || query === null ? "" : query).toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return list.slice();
    var rows = [];
    list.forEach(function (b, idx) {
      if (!b || typeof b !== "object") return;
      var f = FIELDS.map(function (x) { return [norm(b[x[0]]), x[1]]; }), score = 0;
      for (var t = 0; t < tokens.length; t++) {
        var best = 0;
        for (var i = 0; i < f.length; i++) if (f[i][1] > best && contains(f[i][0], tokens[t])) best = f[i][1];
        if (!best) return;
        score += best;
      }
      rows.push({ b: b, s: score, i: idx });
    });
    rows.sort(function (x, y) { return y.s - x.s || x.i - y.i; });
    return rows.map(function (r) { return r.b; });
  }
  search.contains = contains;
  search.chosung = function (s) { return Array.from(String(s || "")).map(choOf).join(""); };
  return search;
});
