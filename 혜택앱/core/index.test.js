"use strict";
/* Core 조립 시험: node(require)와 브라우저(MANIFEST 순서대로 <script> 로드한 것과 같게 vm 으로)에서 같은 API 가 나오는지 */
var T = require("./_t.js"), fs = require("fs"), path = require("path"), vm = require("vm");
var test = T.test, eq = T.eq;
var Core = require("./index.js");

var API = {
  "region": ["SIDO", "normalizeSido", "sidoOfAgency"],
  "profile": ["defaultProfile", "load", "save", "clear", "exportJson", "importJson", "ageOn"],
  "apply": ["filter", "rankChecklist", "dates"],
  "ics": ["build"],
  "reminders": ["plan"],
  "data": ["validateBenefits", "validateAnnouncements", "staleness", "validateWinscores"],
  // v2 (SPEC_v2 C)
  "profiles": ["list", "active", "switchTo", "add", "rename", "remove", "saveActive", "clearAll"],
  "ui": ["load", "save"],
  "track": ["set", "get", "clear", "summary", "LABELS", "NEXT"],
  "home": ["digest"],
  "text": ["highlight", "docs"],
  "glossary": ["TERMS", "find"],
  "share": ["summaryText", "listText"],
  "calendar": ["month", "eventsFor"]
};
var FUNCS = ["whatIf", "search"];   // Core 바로 아래 함수
var MATCH_EXTRA = ["hints", "whatIf", "NEEDS"];

function browserCore() {
  var sandbox = { console: console };
  sandbox.self = sandbox; sandbox.window = sandbox;
  vm.createContext(sandbox);
  var list = fs.readFileSync(path.join(__dirname, "MANIFEST.txt"), "utf8").split(/\r?\n/).filter(Boolean);
  list.forEach(function (rel) { vm.runInContext(fs.readFileSync(path.join(__dirname, rel), "utf8"), sandbox, { filename: rel }); });
  return sandbox;
}

test("SPEC 3 의 공개 함수가 모두 있음(node)", function () {
  eq(typeof Core.match, "function"); eq(typeof Core.dedupe, "function");
  Object.keys(API).forEach(function (m) { API[m].forEach(function (f) { T.ok(Core[m] && Core[m][f] !== undefined, m + "." + f); }); });
  eq(Core.region.SIDO.length, 17);
  FUNCS.forEach(function (f) { eq(typeof Core[f], "function", f); });
  MATCH_EXTRA.forEach(function (f) { T.ok(Core.match[f] !== undefined, "match." + f); });
  eq(Core.version, "3.0.0");
});
test("MANIFEST: 첫 줄은 청약가점 logic.js, 모든 파일이 있음, 마지막은 index.js", function () {
  var list = fs.readFileSync(path.join(__dirname, "MANIFEST.txt"), "utf8").split(/\r?\n/).filter(Boolean);
  eq(list[0], "../../청약가점/logic.js"); eq(list[list.length - 1], "index.js");
  list.forEach(function (rel) { T.ok(fs.existsSync(path.join(__dirname, rel)), rel); });
  T.ok(list.every(function (f) { return !/\.test\.js$|^_t\.js$|run_all_tests/.test(f); }));
});
test("브라우저처럼 불러오면 window.Core 와 window.Gajum 이 생김", function () {
  var w = browserCore();
  T.ok(w.Gajum && typeof w.Gajum.total === "function");
  T.ok(w.Core && typeof w.Core.match === "function");
  Object.keys(API).forEach(function (m) { API[m].forEach(function (f) { T.ok(w.Core[m][f] !== undefined, "browser " + m + "." + f); }); });
  FUNCS.forEach(function (f) { eq(typeof w.Core[f], "function", "browser " + f); });
  MATCH_EXTRA.forEach(function (f) { T.ok(w.Core.match[f] !== undefined, "browser match." + f); });
});
test("브라우저 Core 와 node Core 의 v2 결과가 같음(digest·highlight·search·calendar)", function () {
  var w = browserCore();
  var p = Core.profile.defaultProfile(); p.birth = "1990-05-05"; p.saved = ["gov24:1"];
  var b = [{ id: "gov24:1", source: "gov24", name: "청년 가", agency: "경기도", deadline: { type: "date", end: "2026-12-10" }, region: {}, tags: { ageMin: 19 } }];
  eq(JSON.stringify(w.Core.home.digest(p, b, [], "2026-12-09")), JSON.stringify(Core.home.digest(p, b, [], "2026-12-09")));
  eq(JSON.stringify(w.Core.text.highlight("만 19세 이상 거주")), JSON.stringify(Core.text.highlight("만 19세 이상 거주")));
  eq(w.Core.search(b, "ㅊㄴ").length, 1);
  eq(JSON.stringify(w.Core.calendar.month([], 2026, 12, "2026-12-09")), JSON.stringify(Core.calendar.month([], 2026, 12, "2026-12-09")));
});
test("브라우저 Core 와 node Core 의 결과가 같음", function () {
  var w = browserCore();
  var p = Core.profile.defaultProfile(); p.birth = "1990-05-05"; p.sido = "경기";
  var b = [{ id: "gov24:1", source: "gov24", name: "가", agency: "경기도", deadline: { type: "date", end: "2026-12-31" }, region: { sido: "경기도" }, tags: { ageMin: 19 } }];
  eq(JSON.stringify(w.Core.match(p, b, "2026-12-09")), JSON.stringify(Core.match(p, b, "2026-12-09")));
  eq(w.Core.ics.build([{ uid: "a", date: "2026-12-10", title: "가" }], { stamp: "2026-12-09T00:00:00Z" }),
    Core.ics.build([{ uid: "a", date: "2026-12-10", title: "가" }], { stamp: "2026-12-09T00:00:00Z" }));
});
test("Gajum 없이 apply.js 를 브라우저에서 부르면 알아듣는 오류", function () {
  var sandbox = { console: console }; sandbox.self = sandbox; vm.createContext(sandbox);
  ["date.js", "region.js"].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(__dirname, f), "utf8"), sandbox); });
  T.throws(function () { vm.runInContext(fs.readFileSync(path.join(__dirname, "apply.js"), "utf8"), sandbox); }, /Gajum/);
});
test("로직 파일에 Date.now()/new Date() 직접 호출이 UI 전용 함수 밖에 없음", function () {
  ["region.js", "vocab.js", "profile.js", "match.js", "apply.js", "reminders.js", "data.js", "index.js",
    "ui.js", "track.js", "text.js", "glossary.js", "search.js", "calendar.js", "share.js", "home.js"].forEach(function (f) {
    var src = fs.readFileSync(path.join(__dirname, f), "utf8");
    T.ok(!/Date\.now\(\)|new Date\(\)/.test(src), f);
  });
});
T.run("index.test.js");
