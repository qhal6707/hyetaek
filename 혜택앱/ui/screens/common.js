/* 여러 탭이 같이 쓰는 상태 화면: 불러오는 중(스켈레톤), 데이터 없음, 오류, 오프라인, 오래된 자료 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S;
  function skeleton(n) {
    var w = h("div", { "aria-busy": "true", "aria-label": "불러오는 중" });
    for (var i = 0; i < (n || 3); i++) w.appendChild(h("div", { class: "sk", "aria-hidden": "true" }, h("i"), h("i", { class: "w2" }), h("i", { class: "w3" }), h("i", { class: "w4" })));
    w.appendChild(h("p", { class: "sr-only", role: "status", text: "자료를 불러오는 중이에요." }));
    return w;
  }
  function empty(o) {
    return h("div", { class: "empty " + (o.tone || ""), role: o.role || null },
      h("div", { class: "ic", "aria-hidden": "true" }, u.icon(o.icon || "info")),
      h("h2", { text: o.title }), h("p", { text: o.text }),
      o.actions && o.actions.length ? h("div", { class: "actions" }, o.actions) : null);
  }
  function btn(label, fn, cls, ic) { return h("button", { type: "button", class: "btn " + (cls || "primary"), onclick: fn }, ic ? u.icon(ic, "sm") : null, label); }
  function retry() { return btn("다시 불러오기", function () { S.loadData(true); }, "primary", "refresh"); }
  /* 데이터가 정상이 아니면 상태 화면을 그리고 true */
  function dataGate(el) {
    var st = S.data.status;
    if (st === "loading" || st === "idle") { el.appendChild(skeleton(3)); return true; }
    if (st === "ok") return false;
    if (st === "missing") el.appendChild(empty({ tone: "brand", icon: "database", title: "이 목록은 준비하고 있어요",
      text: "공공데이터 자료를 아직 받지 못했어요. 자료가 들어오면 여기에 바로 나와요. 예시 자료를 대신 보여 드리지 않아요. 그동안 상황별 할 일과 숨은 돈 찾기는 쓸 수 있어요.",
      actions: [btn("상황별 할 일 보기", function () { location.hash = "#/benefits/guide"; }, "primary", "check"), btn("다시 확인", function () { S.loadData(true); }, "ghost", "refresh")] }));
    else if (st === "offline") el.appendChild(empty({ tone: "warn", icon: "offline", title: "인터넷에 연결되어 있지 않아요",
      text: "처음 한 번은 인터넷이 필요해요. 한 번 받은 뒤에는 연결 없이도 마지막 자료를 볼 수 있어요.", actions: [retry()] }));
    else el.appendChild(empty({ tone: "err", icon: "alert", title: "자료를 불러오지 못했어요",
      text: "자료 파일이 손상됐거나 잠시 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.", actions: [retry()] }));
    return true;
  }
  /* 오늘 화면의 작은 안내(자료가 없거나 못 받았을 때). 나머지 기능은 그대로 쓸 수 있다 */
  function dataCard() {
    var st = S.data.status, t = st === "offline" ? ["인터넷이 끊겨 있어요", "맞춤 혜택은 연결된 뒤에 보여 드려요. 나머지는 그대로 쓸 수 있어요."]
      : st === "missing" ? ["맞춤 혜택은 준비하고 있어요", "공공데이터 자료가 들어오면 여기에 나에게 맞을 수 있는 혜택이 나와요. 지금은 정부24에서 바로 확인할 수 있어요."]
        : ["맞춤 혜택 자료를 불러오지 못했어요", "잠시 뒤 다시 확인해 주세요. 나머지는 그대로 쓸 수 있어요."];
    return h("section", { class: "card", "aria-labelledby": "dc-h" }, h("h2", { id: "dc-h", text: t[0] }), h("p", { class: "sub", text: t[1] }),
      h("div", { class: "actions" }, st === "missing" ? u.extLink("https://plus.gov.kr/portal/benefitV2/", "정부24 혜택알리미", "btn soft") : null, btn("다시 확인", function () { S.loadData(true); }, "ghost", "refresh")));
  }
  function staleNotice() {
    if (!S.isStale()) return null;
    var d = S.data.stale.days;
    return h("div", { class: "notice warn", role: "status" }, u.icon("clock"),
      h("div", { class: "grow" }, h("b", { text: "자료가 " + (d != null ? d + "일 전" : "오래전") + " 것이에요." }),
        h("span", { text: " 그 사이 마감되거나 바뀐 혜택이 있을 수 있어요. 신청 전에 공식 안내를 꼭 확인하세요." }),
        h("div", null, btn("새 자료 확인", function () { S.loadData(true); }, "ghost", "refresh"))));
  }
  function disclaimer() { return h("p", { class: "disclaimer", role: "note" }, u.icon("info"), h("span", { text: "참고용이에요. 최종 판단은 소관 기관이 해요." })); }
  HK.v = { skeleton: skeleton, empty: empty, btn: btn, dataGate: dataGate, dataCard: dataCard, staleNotice: staleNotice, disclaimer: disclaimer };
})(window);
