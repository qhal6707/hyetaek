/* 첫 실행 안내 + 5단계 입력(건너뛸 수 있음). #/start, #/step/1~5, 수정은 #/edit/1~5
   가족 프로필을 새로 만들 때도 같은 흐름(제목 위에 "어머니 정보"처럼 표시). */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, Core = root.Core, P = HK.p;
  var draft = null;
  HK.screens = HK.screens || {};

  function chip(label, pressed, onclick) {
    return h("button", { type: "button", class: "chip", "aria-pressed": pressed ? "true" : "false", onclick: function (e) {
      var on = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", on ? "true" : "false"); onclick(on);
    } }, pressed ? u.icon("check") : null, label);
  }
  function refreshChip(btn) { var on = btn.getAttribute("aria-pressed") === "true"; var ic = btn.querySelector("svg"); if (on && !ic) btn.insertBefore(u.icon("check"), btn.firstChild); if (!on && ic) ic.remove(); }
  function toggleIn(arr, v, on) { var i = arr.indexOf(v); if (on && i < 0) arr.push(v); if (!on && i >= 0) arr.splice(i, 1); }

  var STEPS = [
    { q: "언제 태어나셨어요?", help: "만 나이로 나이 조건을 맞춰 봐요. 비워 두고 넘어가도 돼요.",
      why: "청년(만 19~34세)·어르신(만 65세 이상)처럼 나이로 대상을 정하는 혜택이 많아요. 성별은 일부 혜택에만 쓰여요.", body: function () {
      var inp = h("input", { class: "input", type: "date", id: "ob-birth", min: "1900-01-01", max: S.today, value: draft.birth || "",
        onchange: function () { draft.birth = inp.value || null; } });
      var g = P.radioGroup("성별", [["F", "여성"], ["M", "남성"], ["", "선택 안 함"]], draft.gender || "", function (v) { draft.gender = v || null; });
      return [h("div", { class: "field" }, h("label", { for: "ob-birth", text: "생년월일" }), inp),
        h("div", { class: "field" }, h("span", { class: "lbl", id: "ob-g", text: "성별" }), g)];
    } },
    { q: "어디에 살고 계세요?", help: "주민등록상 주소 기준이에요. 지자체 혜택을 고르는 데만 써요.",
      why: "시·도와 시·군·구가 주는 혜택은 그 지역에 사는 사람만 받을 수 있어서 물어요.", body: function () {
      var sido = h("select", { class: "input", id: "ob-sido" }, h("option", { value: "", text: "선택 안 함" }));
      Core.region.SIDO.forEach(function (s) { sido.appendChild(h("option", { value: s, text: s, selected: s === draft.sido })); });
      var sg = h("select", { class: "input", id: "ob-sgg" });
      function fill() {
        sg.innerHTML = ""; sg.appendChild(h("option", { value: "", text: draft.sido ? "선택 안 함" : "시도를 먼저 골라 주세요" }));
        var list = regionList(draft.sido); list.forEach(function (x) { sg.appendChild(h("option", { value: x, text: x, selected: x === draft.sigungu })); });
        sg.disabled = !draft.sido || !list.length;
      }
      sido.addEventListener("change", function () { draft.sido = sido.value || null; draft.sigungu = null; fill(); });
      sg.addEventListener("change", function () { draft.sigungu = sg.value || null; });
      fill();
      return [h("div", { class: "field" }, h("label", { for: "ob-sido", text: "시도" }), sido), h("div", { class: "field" }, h("label", { for: "ob-sgg", text: "시군구" }), sg)];
    } },
    { q: "해당하는 걸 모두 골라 주세요", help: "해당하는 것만 누르고, 없으면 그냥 다음으로 넘어가세요. 안 누른 상황의 혜택은 보여 드리지 않아요.",
      why: "한부모 가족·다자녀·구직 중처럼 상황을 대상으로 하는 혜택이 많아요. 사장님·농어업인 전용 지원도 많아서, 해당하지 않으면 목록에서 빼 드려요.", body: function () {
      var WORK = { founder: "사업·장사를 해요 (준비 중 포함)", farmer: "농사·어업을 해요" }, mine = {};
      Object.keys(S.LABEL.status).forEach(function (k) { if (!WORK[k]) mine[k] = S.LABEL.status[k]; });
      function group(title, key, labels) {
        var c = h("div", { class: "chips big", role: "group", "aria-label": title });
        Object.keys(labels).forEach(function (k) { var b = chip(labels[k], draft[key].indexOf(k) >= 0, function (on) { toggleIn(draft[key], k, on); refreshChip(b); }); c.appendChild(b); });
        return [h("p", { class: "group-label", text: title }), c];
      }
      var all = Object.keys(S.LABEL.household).map(function (k) { return S.LABEL.household[k]; }).join(" ");
      return [group("사업이나 농사를 하고 계세요?", "status", WORK), h("p", { class: "hint", style: "margin:8px 2px 0", text: "누르지 않으면 사장님·농어업인용 지원은 안 보여요." }), group("지금 상황", "status", mine), group("가구", "household", S.LABEL.household), P.termChips(all)];
    } },
    { q: "가구 소득은 어느 구간인가요?", help: "기준 중위소득 대비 구간이에요. 건강보험료로 환산하지 않으니 대략 고르셔도 되고, 모르면 '모르겠어요'를 골라 주세요.",
      why: "많은 혜택이 '기준 중위소득 몇 % 이하'를 조건으로 써요. 여기서 고른 구간은 후보를 추리는 데만 쓰고, 실제 소득·재산 조사는 소관 기관이 해요.", body: function () {
      var o = [["b50", "50% 이하", "기초생활·차상위 관련 혜택과 겹치는 구간"], ["b75", "51~75%"], ["b100", "76~100%"], ["b200", "101~200%"], ["b200p", "200% 초과"], ["unknown", "모르겠어요", "소득 조건은 '확인이 필요해요'로 보여 드려요"]];
      return [h("button", { type: "button", class: "btn soft block", style: "margin-bottom:14px", "data-fk": "inc-calc", onclick: incomeSheet }, u.icon("help", "sm"), "몇 %인지 모르면 계산해 볼까요?"),
        P.radioGroup("소득 구간", o, draft.incomeBand || "unknown", function (v) { draft.incomeBand = v; }, "opts")];
    } },
    { q: "어느 지역 청약을 볼까요?", help: "여러 곳을 고를 수 있어요. 접수 일정·분양가와 1순위 점검표를 보여 드려요.",
      why: "고른 지역의 분양 공고 접수일을 모아 오늘 화면과 청약 탭에서 알려 드리려고 물어요. 사는 곳이 아니어도 넣을 수 있는 공고가 있어요.", body: function () {
      var want = draft.apply.wantSido;
      if (!want.length && draft.sido && !draft.__preset) want.push(draft.sido);   // 사는 곳을 먼저 골라 둔다(한 번만)
      draft.__preset = true;
      var info = h("p", { class: "hint", role: "status", style: "margin:0 2px 12px;font-weight:700" });
      function paint() { info.textContent = want.length ? want.join(", ") + " — " + want.length + "곳을 골랐어요. 다시 누르면 빠져요." : "고르지 않으면 전국 공고를 보여 드려요."; }
      var c = h("div", { class: "chips big", role: "group", "aria-label": "희망 지역" });
      Core.region.SIDO.forEach(function (s) { var b = chip(s, want.indexOf(s) >= 0, function (on) { toggleIn(want, s, on); refreshChip(b); paint(); }); c.appendChild(b); });
      paint();
      return h("div", null, info, c);
    } }
  ];
  /* 보여 주는 순서(번호는 #/step/N·#/edit/N 그대로). 웹판은 청약 지역을 사는 곳 바로 다음에, 토스판은 청약 단계 없음 */
  var ORDER = S.toss ? [1, 2, 3, 4] : [1, 2, 5, 3, 4];
  /* 가구원 수 + 월 소득 → 중위소득 몇 %쯤인지. 입력한 금액은 저장하지 않는다 */
  function incomeSheet() {
    var I = Core.income, yr = I.yearFor(S.today), est = null, NAME = S.LABEL.income;
    var n = h("select", { class: "input", id: "inc-n" }); for (var i = 1; i <= I.MAX; i++) n.appendChild(h("option", { value: String(i), text: i + "명" + (i === 1 ? " (혼자 살아요)" : "") }));
    var won = h("input", { class: "input", id: "inc-won", type: "text", inputmode: "numeric", autocomplete: "off", placeholder: "예: 320", maxlength: "6" });
    var out = h("div", { class: "inc-out", role: "status" });
    var ok = h("button", { type: "button", class: "btn primary", onclick: function () { if (!est) { won.focus(); u.toast("월 소득을 넣어 주세요."); return; } draft.incomeBand = est.band; sh.close(true); HK.rerender(); HK.refocus("inc-calc"); u.toast("'" + NAME[est.band] + "' 구간을 골랐어요."); } }, "이 구간으로 고르기");
    function calc() {
      var v = won.value.replace(/[^0-9]/g, ""); if (v !== won.value) won.value = v;
      est = v === "" ? null : I.estimate(+v * 10000, +n.value, yr.year);
      out.innerHTML = "";
      var md = I.median(+n.value, yr.year);
      if (!est) out.appendChild(h("p", { class: "muted", text: yr.year + "년 " + n.value + "명 가구의 기준 중위소득(100%)은 한 달 " + md.toLocaleString("ko-KR") + "원이에요." }));
      else { out.appendChild(h("p", null, "기준 중위소득의 약 ", h("b", { text: est.pct.toLocaleString("ko-KR") + "%" }))); out.appendChild(h("p", { class: "band", text: NAME[est.band] })); out.appendChild(h("p", { class: "muted", text: yr.year + "년 " + n.value + "명 가구 100% = 한 달 " + md.toLocaleString("ko-KR") + "원" })); }
    }
    n.addEventListener("change", calc); won.addEventListener("input", calc); calc();
    var sh = HK.sheet.open({ title: "우리 집은 몇 퍼센트쯤일까요?", body: h("div", null,
      h("div", { class: "field" }, h("label", { for: "inc-n", text: "함께 사는 가족 수 (나 포함)" }), n),
      h("div", { class: "field" }, h("label", { for: "inc-won", text: "가족 모두의 한 달 소득 (만원)" }), won, h("p", { class: "hint", text: "세금을 떼기 전 금액을 모두 더해 주세요. 이 금액은 저장하지 않아요." })), out,
      h("div", { class: "notice info", style: "margin-top:12px" }, u.icon("info"), h("span", { class: "grow", text: "실제 심사는 집·예금·자동차 같은 재산까지 소득으로 바꿔 더해요(소득인정액). 그래서 여기 나온 %와 다를 수 있어요." })),
      h("p", { class: "src-line" }, "근거: ", u.extLink(I.SRC.url, I.SRC.name))), foot: [ok] });
  }
  function regionList(sido) {
    if (!sido) return []; var T = root.HK_REGIONS || {};
    for (var k in T) { var n = null; try { n = Core.region.normalizeSido(k); } catch (e) { n = null; } if (n === sido) return T[k].split(" "); }
    return [];
  }

  function backTo() { var f = S.editFrom; S.editFrom = null; return "#/" + (f || "me"); }
  function finish(edit) {
    delete draft.__preset;
    S.saveProfile(draft); S.setOnboarded(); draft = null;
    u.toast(edit ? "정보를 고쳤어요." : S.toss ? "준비됐어요. 이번 주 챙길 것부터 보여 드릴게요." : "준비됐어요. 가까운 청약 일정부터 보여 드릴게요.");
    location.hash = edit ? backTo() : "#/today";
  }
  function sizeSheet() {
    HK.sheet.open({ title: "글씨 크기를 골라 주세요", body: h("div", null, h("p", { class: "sub muted", style: "margin-bottom:12px", text: "누르면 바로 바뀌어요. 내 정보 탭에서 언제든 다시 바꿀 수 있어요." }), P.textSize(),
      h("p", { class: "preview", text: "이 정도 크기로 보여요. 마감 3일 전에 알려 드려요." })),
      foot: [h("button", { type: "button", class: "btn primary", onclick: function () { HK.sheet.closeTop(); } }, "이 크기로 할게요")] });
  }

  function intro(view) {
    view.className = "ob";
    view.appendChild(h("div", { class: "ob-body" },
      h("div", { class: "intro-hero" },
        h("div", { class: "mark", "aria-hidden": "true" }, u.icon("bookmarkOn")),
        h("h1", { tabindex: "-1", id: "view-title", text: S.toss ? "혹시 놓치고 있는 지원이 있을까요?" : "이번 주에 넣어 볼 청약이 있을까요?" }),
        h("p", { text: S.toss ? "나이·사는 곳·상황 몇 가지만 알려 주시면, 공공데이터에서 해당될 수 있는 혜택과 신청 기한을 추려 드려요." : "희망 지역의 접수 일정과 분양가, 내 가점을 한곳에서 봐요. 해당될 수 있는 정부 지원도 함께 찾아 드려요." })),
      h("ul", { class: "feat" }, (S.toss ? [
        feat("sun", "이번 주 챙길 것을 한눈에", "마감이 가까운 혜택·세금 날짜를 먼저 보여 드려요."),
        feat("check", "이사·퇴사·출산 때 할 일 순서대로", "날짜만 넣으면 언제까지 해야 하는지 세어 드려요."),
        feat("users", "가족 대신 찾아보기", "부모님 정보도 따로 넣어 대신 확인할 수 있어요.")] : [
        feat("home", "우리 지역 청약 일정", "특별공급·1순위 접수일과 분양가를 공고별로 모았어요."),
        feat("check", "내 가점과 1순위 점검", "몇 점인지, 점수가 언제 오르는지 알려 드려요."),
        feat("gift", "정부·지자체 지원 찾기", "월세 지원·교통비처럼 많이 찾는 것부터 보여 드려요.")]).concat([
        feat("lock", "서버 없이 이 기기에만 저장", "입력한 정보는 어디에도 보내지 않아요.")])),
      h("section", { class: "intro-size", "aria-labelledby": "is-h" },
        h("h2", { id: "is-h", text: "글씨 크기는 이 정도면 괜찮으세요?" }),
        h("p", { text: "편하게 읽히는 크기를 누르세요. 나중에 바꿀 수 있어요." }),
        P.textSize())));
    view.appendChild(h("div", { class: "ob-foot" },
        h("button", { type: "button", class: "btn primary", onclick: function () { location.hash = "#/step/1"; } }, "1분이면 돼요. 시작하기"),
        h("button", { type: "button", class: "btn text block", style: "margin-top:6px", onclick: function () { S.setOnboarded(); S.saveProfile(); location.hash = "#/today"; } }, "입력 없이 둘러볼게요")));
  }
  function feat(ic, t, d) { return h("li", null, h("span", { class: "ic", "aria-hidden": "true" }, u.icon(ic)), h("span", null, h("b", { text: t }), h("span", { text: d }))); }

  var ASK = 3;   // 상황·가구를 묻는 단계. 여기를 지나가면 안 고른 것은 해당 없음으로 본다
  function step(view, n, edit) {
    if (!draft) { draft = S.draft(); }
    var N = ORDER.length, at = Math.max(0, ORDER.indexOf(n | 0));   // at: 몇 번째로 보이는 단계인지(0부터)
    n = ORDER[at];
    var st = STEPS[n - 1], fam = S.isFamily() || (draft.label && draft.label !== "나");
    view.className = "ob";
    var bar = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "1", "aria-valuemax": String(N), "aria-valuenow": String(at + 1), "aria-label": N + "단계 중 " + (at + 1) + "단계" });
    for (var i = 1; i <= N; i++) bar.appendChild(h("i", { class: i <= at + 1 ? "on" : "" }));
    var top = h("div", { class: "ob-top" },
      at > 0 ? h("button", { type: "button", class: "iconbtn back", "aria-label": "이전 단계", onclick: function () { location.hash = (edit ? "#/edit/" : "#/step/") + ORDER[at - 1]; } }, u.icon("left"), h("span", { text: "이전" }))
        : edit ? h("button", { type: "button", class: "iconbtn", onclick: function () { draft = null; location.hash = backTo(); } }, u.icon("close"), h("span", { text: "취소" }))
          : h("button", { type: "button", class: "iconbtn back", "aria-label": "처음 화면으로", onclick: function () { location.hash = S.onboarded() ? "#/today" : "#/start"; } }, u.icon("left"), h("span", { text: "이전" })),
      h("span", { class: "grow" }),
      edit ? h("button", { type: "button", class: "iconbtn", onclick: function () { if (n === ASK) draft.tagsDone = true; finish(true); } }, "저장")
        : h("button", { type: "button", class: "iconbtn", onclick: function () { finish(false); } }, "건너뛰기"));
    var last = at === N - 1;
    view.appendChild(top); view.appendChild(bar);
    view.appendChild(h("p", { class: "ob-step", text: (at + 1) + " / " + N + "단계" }));
    var help = h("p", { class: "ob-help" }); help.appendChild(P.inlineTerms(st.help));
    view.appendChild(h("div", { class: "ob-body" },
      fam ? h("span", { class: "ob-who", text: (draft.label || "나") + " 정보" }) : null,
      h("h1", { class: "ob-q", tabindex: "-1", id: "view-title", text: st.q }),
      help,
      h("details", { class: "why" }, h("summary", null, "왜 묻나요?", u.icon("down")), h("p", { text: st.why })),
      st.body()));
    view.appendChild(h("div", { class: "ob-foot" },
      last ? h("p", { class: "privacy" }, u.icon("lock"), h("span", { text: "이 정보는 이 기기에만 저장돼요. 서버로 보내지 않고, 내 정보 탭에서 언제든 지울 수 있어요." })) : null,
      last && !edit ? h("button", { type: "button", class: "btn ghost", style: "margin-bottom:8px", onclick: sizeSheet }, u.icon("text", "sm"), "글씨가 작으면 여기서 키울 수 있어요") : null,
      h("button", { type: "button", class: "btn primary", onclick: function () { if (n === ASK) draft.tagsDone = true; if (last) finish(edit); else location.hash = (edit ? "#/edit/" : "#/step/") + ORDER[at + 1]; } },
        last ? (edit ? "저장하기" : S.toss ? "다 됐어요. 오늘 할 일 보기" : "다 됐어요. 청약·혜택 보기") : "다음")));
  }

  HK.screens.start = { full: true, render: function (view) { draft = null; intro(view); } };
  HK.screens.step = { full: true, render: function (view, arg) { step(view, +arg || 1, false); } };
  HK.screens.edit = { full: true, render: function (view, arg) { step(view, +arg || 1, true); } };
  HK.resetDraft = function () { draft = null; };
})(window);
