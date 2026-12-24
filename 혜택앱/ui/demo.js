/* 시험용 데이터 모드 — build.py --with-demo 일 때만 번들에 들어간다(프로덕션에는 없음).
   주소에 ?demo=1 이 있을 때만 fixtures-dev/ 에서 읽고, 화면 맨 위에 큰 배너를 띄운다.
   날짜: 시험용 자료는 2026-12-09 기준으로 쓰여 있다. 열 때마다 '오늘'과의 차이만큼 모든 날짜를 옮겨서
   언제 열어도 "오늘 마감·내일 마감·이번 주"가 똑같이 보이게 한다(시험용 모드에서만).
   &seed=1 을 붙이면 저장·진행 상태가 있는 '나'와 두 번째 가족 프로필 '어머니'를 미리 만들어 둔다(저장된 프로필이 없을 때만). */
(function (root) {
  "use strict";
  var q = root.location.search.replace(/^\?/, "");
  if (!/(^|&)demo=1(&|$)/.test(q)) return;
  var ANCHOR = "2026-12-09";
  function pd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? [+m[1], +m[2], +m[3]] : null; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function diff(a, b) { var x = pd(a), y = pd(b); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 864e5); }
  function shift(s, n) { var p = pd(s), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + s.slice(10); }
  function walk(x, n) {
    if (typeof x === "string") return /^\d{4}-\d{2}-\d{2}/.test(x) ? shift(x, n) : x;
    if (Array.isArray(x)) return x.map(function (v) { return walk(v, n); });
    if (x && typeof x === "object") { var o = {}; for (var k in x) o[k] = walk(x[k], n); return o; }
    return x;
  }
  var T = today(), OFF = diff(ANCHOR, T);
  root.HK_DEMO = {
    base: "fixtures-dev/", banner: "시험용 데이터예요",
    sub: "실제 혜택·공고가 아니에요. 날짜는 오늘(" + T + ") 기준으로 옮겨 보여 드려요.",
    offset: OFF,
    transform: function (all) { return OFF ? walk(all, OFF) : all; }
  };

  if (!/(^|&)seed=1(&|$)/.test(q)) return;
  var C = root.Core, st = root.localStorage;
  try {
    if (!C || !C.profiles || st.getItem("hk.v1.profiles")) return;
    var me = C.profiles.active(st).profile;
    me.label = "나"; me.birth = "1992-05-20"; me.gender = "F"; me.sido = "경기도"; me.sigungu = "수원시"; me.incomeBand = "b100";
    me.household = ["no_house"]; me.status = ["youth", "worker"];
    me.apply.wantSido = ["경기도", "서울특별시"]; me.apply.hasBank = true; me.apply.bankJoin = "2014-03-02"; me.apply.householder = true;
    me.saved = ["gov24:TEST001", "welfare_local:TEST012", "applyhome:TEST0001:TEST000101"];
    me = C.track.set(me, "gov24:TEST001", "preparing", "등본은 동사무소에서 떼기", T);
    me = C.track.set(me, "youth:TEST028", "applied", "", T);
    me = C.track.set(me, "gov24:TEST024", "waiting", "", T);
    me = C.track.set(me, "welfare_local:TEST032", "interested", "", T);
    C.profiles.saveActive(st, me);
    var mid = C.profiles.add(st, "어머니"); C.profiles.switchTo(st, mid);
    var mom = C.profiles.active(st).profile;
    mom.label = "어머니"; mom.birth = "1958-03-02"; mom.gender = "F"; mom.sido = "경기도"; mom.sigungu = "수원시"; mom.status = ["senior"];
    mom.saved = ["welfare_central:TEST014"];
    C.profiles.saveActive(st, mom);
    C.profiles.switchTo(st, C.profiles.list(st)[0].id);
    st.setItem("hk.v1.onboarded", "1");
  } catch (e) { root.console && console.info("시험용 프로필을 만들지 못했어요:", e && e.message); }
})(window);
