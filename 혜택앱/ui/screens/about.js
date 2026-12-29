/* 이용 안내·개인정보 처리 안내·자료 출처·문의(#/about). 운영자 정보는 ui/site.json → 빌드 때 HK_SITE 로 들어온다 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, SITE = root.HK_SITE || {};
  function sourcesCard() {
    var src = ((S.data.meta && S.data.meta.sources) || []).filter(function (s) { return (s.status !== "skipped" || s.count) && !(S.toss && /^(applyhome|winscore)$/.test(s.id)); });   // 쓰지 않는 출처는 빼고(토스판은 청약 자료를 쓰지 않는다)
    return h("div", { class: "card" }, h("h2", { text: "어디서 온 자료인가요?" }),
      h("p", { class: "sub", text: "공공데이터포털에 공개된 자료를 그대로 옮겨 정리했어요. 기관명을 누르면 자료 안내 페이지가 열려요." }),
      src.length ? h("ul", { class: "linklist" }, src.map(function (s) {
        var bad = s.ok === false || !!s.error;
        return h("li", null, s.url ? u.extLink(s.url, s.name) : h("b", { text: s.name }),
          h("div", { class: "small muted" }, (s.updatedAt ? "원본 수정일 " + s.updatedAt : "원본 수정일 알 수 없음") + (bad ? " · 이번 갱신에서 받지 못했어요" + (S.data.status === "ok" ? "(이전 자료 유지)" : "") : "")));
      })) : h("p", { class: "small muted", text: "아직 받은 자료가 없어 출처 목록이 비어 있어요." }));
  }
  function lines(title, list) { return h("section", { class: "card" }, h("h2", { text: title }), h("ul", { class: "plain" }, list.map(function (t) { return h("li", { text: t }); }))); }
  function guideSources() {
    var G = S.guide; if (!G) return null;
    var st = S.safe(function () { return G.stale(S.today, S.law); }), law = st && st.law;
    return h("div", { class: "card" }, h("h2", { text: "상황별 할 일은 무엇을 보고 만들었나요?" }),
      h("p", { class: "sub", text: "법령 원문(국가법령정보센터)과 각 기관 안내를 " + u.fmtDate(G.CHECKED, true) + "에 확인해 정리했어요. 할 일마다 근거 링크를 붙였어요." + (law ? " 근거로 쓴 법 조문이 바뀌었는지는 자동으로 대조하고 있고, 마지막 대조일은 " + u.fmtDate(law, true) + "이에요." : "") }),
      h("p", { class: "small muted", text: "제도는 해마다 바뀌어요. 신청하기 전에 근거 링크나 상담 전화로 다시 확인하세요. 틀린 곳을 찾으면 알려 주세요." }));
  }
  function render(view) {
    view.appendChild(h("button", { type: "button", class: "btn text back", onclick: function () { location.hash = "#/me"; } }, u.icon("left", "sm"), "내 정보"));
    view.appendChild(h("section", { class: "hero mini", "aria-labelledby": "view-title" }, h("h2", { id: "view-title", tabindex: "-1", text: "이 앱을 믿고 써도 되나요?" }),
      h("p", { text: "혜택챙김은 민간이 만든 참고용 도구예요. 정부나 공공기관이 만들거나 보증하지 않아요." })));
    view.appendChild(lines("이용하기 전에 알아 두세요", [
      "결과는 '해당될 수 있어요'와 '확인이 필요해요' 두 가지뿐이에요. 대상인지 확정하지 않아요.",
      "신청과 심사는 각 소관 기관이 해요. 이 앱에서 신청이 되지는 않고, 공식 사이트로 연결해 드려요.",
      (S.toss ? "날짜 계산은" : "날짜 계산과 가점 계산은") + " 참고용이에요. 중요한 결정 전에는 공식 안내나 상담 전화로 확인하세요.",
      "모두 무료예요. 광고, 대출 소개, 제휴 링크가 없어요."]));
    view.appendChild(lines("개인정보 처리 안내", [
      "모으지 않아요: 회원가입이 없고, 입력한 나이·사는 곳·소득 구간·날짜·메모를 서버로 보내지 않아요.",
      "어디에 있나요: " + (S.toss ? "이 휴대폰의 토스 앱 안" : "지금 쓰는 브라우저의") + " 저장 공간에만 있어요. 다른 기기로 옮겨지지 않아요.",
      "누구에게 주나요: 아무에게도 주지 않아요. 방문 분석 도구와 광고 쿠키를 쓰지 않아요.",
      "접속 기록: 이 앱 파일을 보관하는 호스팅 회사가 보안과 운영을 위해 접속 주소(IP)와 시각 같은 기록을 남길 수 있어요. 입력한 내용은 들어가지 않아요.",
      "바깥 사이트: 신청처를 누르면 그 기관 사이트로 이동하고, 그때부터는 그 기관의 개인정보 처리방침을 따라요.",
      "지우는 방법: 내 정보 맨 아래 '전체 삭제'를 누르" + (S.toss ? "면 바로 사라져요. 토스 앱을 지워도 함께 지워져요." : "거나 브라우저의 사이트 데이터를 지우면 바로 사라져요.")]));
    view.appendChild(sourcesCard());
    var g = guideSources(); if (g) view.appendChild(g);
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "틀린 내용이나 불편한 점은 어디에 알리나요?" }),
      SITE.contact ? h("p", null, "문의: ", /^https:/.test(SITE.contact) ? u.extLink(SITE.contact, "문의하기") : h("a", { href: "mailto:" + SITE.contact, text: SITE.contact }))
        : h("p", { class: "sub", text: "문의처를 준비하고 있어요. 제도에 대한 질문은 내 정보의 상담 전화를 이용해 주세요." }),
      h("p", { class: "hint", text: (SITE.operator ? "운영: " + SITE.operator + " · " : "") + "버전 " + (root.Core.version || "") + (SITE.built ? " · " + SITE.built + " 만듦" : "") })));
  }
  HK.screens.about = { title: "이용 안내", tab: "me", render: render };
})(window);
