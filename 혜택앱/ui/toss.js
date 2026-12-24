/* 토스판(앱인토스 미니앱) 전용. build.py --toss 일 때만 app.js 바로 앞에 들어간다.
   - 앱인토스 출시 정책에 맞춰 빼는 것: 청약(부동산 분양 온보딩 제한), 전세보증(부동산 제한 목록), 대출 성격 혜택(state.js S.isLoan)
   - 토스 웹뷰에서 안 되는 것 대신: 외부 링크·전화 → Device.openURL, 공유 → Share.sendMessage, 파일 받기 → File.saveBase64
   - 뒤로가기: 시트가 열려 있으면 닫고, 첫 화면이 아니면 앞 화면으로, 첫 화면이면 미니앱을 닫는다.
   window.AIT 는 toss/src/bridge.js(토스 SDK를 묶은 것). 토스 밖(일반 브라우저 시험)에서는 없으므로 원래 동작으로 둔다. */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, S = HK.S, AIT = root.AIT || null;
  document.documentElement.classList.add("toss");   // styles.css: 앱 안 뒤로가기 버튼(.back) 숨김

  /* ---- 안내 자료에서 빼기 ---- */
  var G = (root.HkCore && root.HkCore.guideData) || (root.Core && root.Core.guideData);
  if (G) {
    (G.SITUATIONS || []).forEach(function (s) {
      if (Array.isArray(s.tasks)) for (var i = s.tasks.length - 1; i >= 0; i--) {
        var t = s.tasks[i];
        if ((t.go && t.go.route === "apply") || t.id === "guarantee") s.tasks.splice(i, 1);
      }
      if (s.sub) s.sub = s.sub.replace(/·?청약/g, "").replace(/^·/, "");
    });
    if (Array.isArray(G.PHONES)) for (var j = G.PHONES.length - 1; j >= 0; j--) if (/청약/.test(G.PHONES[j].t)) G.PHONES.splice(j, 1);
  }

  if (!AIT || !AIT.inToss()) return;   // 토스 밖(일반 브라우저 시험): 아래 연결은 하지 않는다

  /* ---- 바깥 링크·전화 ---- */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (!a) return;
    var href = a.getAttribute("href") || "";
    var outside = /^tel:|^mailto:/i.test(href) || (/^https?:\/\//i.test(href) && href.indexOf(location.origin + "/") !== 0);
    if (!outside) return;
    e.preventDefault();
    AIT.openURL(href).catch(function () { u.toast("링크를 열지 못했어요. 잠시 뒤 다시 눌러 주세요."); });
  }, true);

  /* ---- 공유 ---- */
  var share0 = HK.p.share;
  HK.p.share = function (title, text) {
    AIT.share((title ? title + "\n\n" : "") + text).catch(function () { share0(title, text); });
  };

  /* ---- 파일 받기(캘린더 .ics·백업 .json) ---- */
  var download0 = u.download;
  u.download = function (name, text, type) {
    if (!AIT.canSave()) { download0(name, text, type); return; }
    var b64; try { b64 = root.btoa(unescape(encodeURIComponent(text))); } catch (e) { u.toast("파일을 만들지 못했어요."); return; }
    AIT.saveFile(name, b64, (type || "application/octet-stream").split(";")[0])
      .then(function () { u.toast("휴대폰에 저장했어요."); }, function () { u.toast("저장하지 못했어요. 토스 앱을 최신으로 바꿔 주세요."); });
  };

  /* ---- 뒤로가기 ---- */
  try {
    AIT.onBack(function () {
      if (HK.sheet.isOpen()) { HK.sheet.closeTop(); return; }
      var r = /^#\/([a-z]+)/.exec(location.hash || ""), name = r ? r[1] : "";
      if (name && name !== "today" && name !== "start" && root.history.length > 1) { root.history.back(); return; }
      AIT.close().catch(function () { /* 닫기 실패: 그대로 둔다 */ });
    });
  } catch (e) { root.console && console.info("뒤로가기 연결 실패:", e && e.message); }
})(window);
