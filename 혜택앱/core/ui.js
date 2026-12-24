/* Core.ui — 화면 설정(앱 공통, 프로필과 따로): hk.v1.ui = { textScale: 1|2|3, contrast: "normal"|"high", simple: boolean }.
   잘못된 값은 기본값으로 바꾼다. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.ui = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var KEY = "hk.v1.ui";
  function defaults() { return { textScale: 1, contrast: "normal", simple: false }; }
  function isStorage(x) { return !!x && typeof x === "object" && typeof x.getItem === "function"; }

  function sanitize(x) {
    var d = defaults();
    if (!x || typeof x !== "object" || Array.isArray(x)) return d;
    return {
      textScale: x.textScale === 1 || x.textScale === 2 || x.textScale === 3 ? x.textScale : d.textScale,
      contrast: x.contrast === "high" || x.contrast === "normal" ? x.contrast : d.contrast,
      simple: typeof x.simple === "boolean" ? x.simple : d.simple
    };
  }
  function load(storage) {
    var raw = null;
    try { raw = storage ? storage.getItem(KEY) : null; } catch (e) { raw = null; }
    if (!raw) return defaults();
    try { return sanitize(JSON.parse(raw)); } catch (e) { return defaults(); }
  }
  /* save(storage, ui) — 순서를 바꿔 save(ui, storage) 로 불러도 받는다(Core.profile.save 와 헷갈리지 않게). 정리된 값을 돌려준다 */
  function save(storage, ui) {
    if (!isStorage(storage) && isStorage(ui)) { var t = storage; storage = ui; ui = t; }
    if (!storage || typeof storage.setItem !== "function") throw new Error("저장 공간을 쓸 수 없어요.");
    var v = sanitize(ui);
    storage.setItem(KEY, JSON.stringify(v));
    return v;
  }
  return { KEY: KEY, defaults: defaults, sanitize: sanitize, load: load, save: save };
});
