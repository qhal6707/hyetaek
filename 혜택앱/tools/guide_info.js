/* core/guide_data.js 에서 자동 점검이 쓰는 정보만 뽑아 JSON 으로 내보낸다(law_watch.py·auto_update.py 가 node 로 부른다) */
const G = require("../core/guide_data.js"), I = require("../core/income.js"), src = new Set();
(function walk(x) { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") { if (x.src && x.src.name) src.add(x.src.name); Object.keys(x).forEach(k => walk(x[k])); } })(G);
console.log(JSON.stringify({ checked: G.CHECKED, sources: [...src], fixed: G.FIXED.map(f => ({ id: f.id, t: f.t, date: f.date })), incomeYears: I.YEARS }));
