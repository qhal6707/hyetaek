/* Core — 모듈을 모아 window.Core(브라우저) / module.exports(node)로 내놓는다.
   브라우저에서는 MANIFEST.txt 순서대로 불러온 뒤 마지막에 이 파일을 불러온다. v2 공개 API 는 API_V2.md 참고. */
(function (root, factory) {
  var NAMES = ["date", "region", "vocab", "profile", "match", "apply", "ics", "reminders", "data",
    "ui", "track", "text", "glossary", "search", "calendar", "share", "home", "worth", "income", "guideData", "guide"];
  var FILE = { guideData: "guide_data" };
  if (typeof module === "object" && module.exports) {
    var mods = {};
    NAMES.forEach(function (k) { mods[k] = require("./" + (FILE[k] || k) + ".js"); });
    module.exports = factory(mods);
  } else {
    var P = root.HkCore || {};
    NAMES.forEach(function (k) {
      if (!P[k]) throw new Error("core/" + k + ".js 가 index.js 보다 먼저 불러와져야 해요.");
    });
    root.Core = factory(P);
  }
})(typeof self !== "undefined" ? self : this, function (P) {
  "use strict";
  var M = P.match, H = P.home;
  var Core = {
    version: "3.0.0",
    date: P.date, region: P.region, vocab: P.vocab, profile: P.profile, profiles: P.profile.profiles,
    match: function (profile, benefits, todayISO) { return M.match(profile, benefits, todayISO); },
    dedupe: M.dedupe,
    apply: P.apply, ics: P.ics, reminders: P.reminders, data: P.data,
    ui: P.ui, track: P.track, text: P.text, glossary: P.glossary, search: P.search, calendar: P.calendar, share: P.share,
    home: { digest: H.digest, incomeStep: H.incomeStep, applyPatch: H.applyPatch, FIELDS: H.FIELDS },
    whatIf: H.whatIf, income: P.income, worth: P.worth, guide: P.guide
  };
  Core.match.NEEDS = M.NEEDS;
  Core.match.hints = H.hints;
  Core.match.whatIf = H.whatIf;
  return Core;
});
