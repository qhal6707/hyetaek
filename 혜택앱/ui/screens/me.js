/* 내 정보 탭: 프로필 요약·수정, 데이터 상태, 출처, 개인정보, 백업/복원, 전체 삭제(두 번 확인), 앱 정보 */
(function (root) {
  "use strict";
  var HK = root.HK, u = HK.u, h = u.h, S = HK.S, V = function () { return HK.v; }, Core = root.Core;
  var installEvt = null;
  root.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installEvt = e; });

  function row(k, v, step) {
    return [h("dt", { text: k }), h("dd", null, v || h("span", { class: "muted", text: "입력 안 함" }))];
  }
  /* ---------- 화면 설정(맨 위) ---------- */
  function displayCard() {
    var P = HK.p;
    return h("section", { class: "card", "aria-labelledby": "view-title" },
      h("h2", { id: "view-title", tabindex: "-1", text: "글씨와 화면, 보기 편하게 바꿀까요?" }),
      h("p", { class: "sub", text: "누르면 바로 바뀌어요. 이 기기의 모든 가족 프로필에 같이 적용돼요." }),
      h("p", { class: "lbl", id: "ts-l", text: "글자 크기" }), P.textSize(),
      h("p", { class: "preview", text: "미리 보기: 청년 월세 지원 · 마감 D-3 · 해당될 수 있어요" }),
      h("div", { style: "margin-top:10px" },
        P.switchRow("고대비", "글자와 테두리를 더 진하게 보여 줘요", S.ui.contrast === "high", function (v) { S.setUi({ contrast: v ? "high" : "normal" }); u.toast(v ? "고대비를 켰어요." : "고대비를 껐어요."); }),
        (function () { var b = P.switchRow("간편 보기", "카드에 이름·마감·큰 버튼만 보여 줘요", !!S.ui.simple, function (v) { S.setUi({ simple: v }); u.toast(v ? "간편 보기를 켰어요." : "간편 보기를 껐어요."); }); b.setAttribute("data-fk", "sw-simple"); return b; })()));
  }
  /* ---------- 가족 프로필 ---------- */
  function familyCard() {
    var list = S.profiles();
    function rename(x) {
      var inp = h("input", { class: "input", id: "rn-label", maxlength: "10", value: x.label, autocomplete: "off" }), err = h("p", { class: "err-msg", role: "alert" });
      var sh = HK.sheet.open({ title: "이름 바꾸기", body: h("form", { id: "rn-form", onsubmit: function (e) { e.preventDefault(); go(); } }, h("div", { class: "field" }, h("label", { for: "rn-label", text: "부를 이름 (10자까지)" }), inp, err)),
        foot: [h("button", { type: "submit", form: "rn-form", class: "btn primary" }, "바꾸기")] });
      function go() { var v = inp.value.trim(); if (!v) { err.textContent = "이름을 넣어 주세요."; inp.focus(); return; } S.renameProfile(x.id, v); sh.close(true); HK.rerender(); HK.refocus("rn-" + x.id); u.toast("이름을 바꿨어요."); }
    }
    function del(x) {
      if (list.length <= 1) { u.toast("마지막 한 명은 지울 수 없어요. 모두 지우려면 아래 '전체 삭제'를 쓰세요."); return; }
      var sh = HK.sheet.open({ title: x.label + " 정보를 지울까요?", body: h("p", { text: x.label + "의 조건·저장한 항목·진행 상태가 이 기기에서 지워져요." }),
        foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "취소"),
          h("button", { type: "button", class: "btn danger", id: "pdel-1", onclick: function () {
            sh.setBody(h("div", { class: "notice err" }, u.icon("alert"), h("span", { class: "grow", text: "한 번 더 확인할게요. 지우면 되돌릴 수 없어요." })),
              [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "그만두기"),
                h("button", { type: "button", class: "btn danger", id: "pdel-2", onclick: function () {
                  try { S.removeProfile(x.id); } catch (e) { u.toast((e && e.message) || "지우지 못했어요."); sh.close(true); return; }
                  sh.close(true); HK.rerender(); u.toast(x.label + " 정보를 지웠어요.");
                } }, "정말 지우기")]);
            var b = document.getElementById("pdel-2"); if (b) b.focus();
          } }, "지우기")] });
    }
    return h("section", { class: "card", "aria-labelledby": "fam-h" },
      h("h2", { id: "fam-h", text: "가족 정보도 대신 찾아볼까요?" }),
      h("p", { class: "sub", text: "부모님·배우자 정보를 따로 넣어 두고 바꿔 가며 볼 수 있어요. 최대 5명, 모두 이 기기에만 저장돼요." }),
      h("ul", { class: "plist" }, list.map(function (x) {
        var on = x.id === S.pid;
        return h("li", null,
          h("span", { class: "name" }, x.label, on ? h("span", { class: "tstate", style: "margin-left:8px;vertical-align:middle" }, "지금 보는 중") : null,
            h("small", { text: [x.age != null ? "만 " + x.age + "세" : null, x.sido].filter(Boolean).join(" · ") || "조건 입력 안 함" })),
          on ? null : h("button", { type: "button", class: "btn soft", onclick: function () { S.switchProfile(x.id); } }, "이 정보로 보기"),
          h("button", { type: "button", class: "btn ghost", "data-fk": "rn-" + x.id, "aria-label": x.label + " 이름 바꾸기", onclick: function () { rename(x); } }, "이름"),
          h("button", { type: "button", class: "btn ghost", "aria-label": x.label + " 지우기" + (list.length <= 1 ? " (마지막 한 명은 지울 수 없어요)" : ""), "aria-disabled": list.length <= 1 ? "true" : null, onclick: function () { del(x); } }, u.icon("trash", "sm"), "지우기"));
      })),
      list.length <= 1 ? h("p", { class: "hint", text: "마지막 한 명은 지울 수 없어요." }) : null,
      list.length < 5 ? h("div", { class: "actions" }, h("button", { type: "button", class: "btn ghost", onclick: HK.p.addFamily }, u.icon("plus", "sm"), "가족 추가")) : h("p", { class: "hint", text: "5명까지 만들 수 있어요." }));
  }
  function profileCard() {
    var p = S.profile, a = S.age(), L = S.LABEL;
    var tags = p.status.map(function (x) { return L.status[x]; }).concat(p.household.map(function (x) { return L.household[x]; })).filter(Boolean);
    return h("section", { class: "hero", "aria-labelledby": "pf-h" },
      h("h2", { id: "pf-h", text: (S.isFamily() ? S.whoLabel() + "의 " : "내 ") + "조건이 맞게 들어가 있나요?" }),
      h("p", { text: (S.toss ? "혜택" : "혜택과 청약 결과") + "는 아래 정보로만 계산해요. 이 기기 안에만 있어요." }),
      h("dl", { class: "kv", style: "margin-top:14px;color:var(--brand-ink)" },
        row("나이", a != null ? "만 " + a + "세 (" + p.birth + ")" : null),
        row("성별", L.gender[p.gender]),
        row("사는 곳", p.sido ? p.sido + (p.sigungu ? " " + p.sigungu : "") : null),
        row("가구·상황", tags.length ? tags.join(", ") : null),
        row("소득 구간", p.incomeBand && p.incomeBand !== "unknown" ? L.income[p.incomeBand] : "모르겠어요"),
        S.toss ? null : row("청약 희망 지역", p.apply.wantSido.length ? p.apply.wantSido.join(", ") : null)),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn on-brand solid", onclick: function () { HK.resetDraft(); S.editFrom = "me"; location.hash = "#/edit/1"; } }, u.icon("edit", "sm"), "정보 고치기")));
  }
  function dataCard() {
    var d = S.data, st = d.status, meta = d.meta, sl = d.stale;
    var badge, text;
    if (st === "loading" || st === "idle") { badge = ["check", "불러오는 중"]; text = "자료를 확인하고 있어요."; }
    else if (st === "missing") { badge = ["check", "준비 중"]; text = (S.toss ? "맞춤 혜택 자료를" : "맞춤 혜택과 청약 공고 자료를") + " 아직 받지 못했어요. 상황별 할 일과 1년 일정은 지금도 쓸 수 있어요."; }
    else if (st === "offline") { badge = ["no", "오프라인"]; text = "인터넷에 연결되어 있지 않고 저장된 자료도 없어요."; }
    else if (st !== "ok") { badge = ["no", "오류"]; text = "자료 파일을 읽지 못했어요."; }
    else if (sl && sl.state === "stale") { badge = ["check", "오래됨"]; text = "자료가 " + sl.days + "일 전 것이에요. 마감·내용이 바뀌었을 수 있어요."; }
    else { badge = ["ok", "최신"]; text = "3일 안에 받은 자료예요."; }
    var dl = h("dl", { class: "kv", style: "margin-top:12px" });
    if (meta) {
      var f = meta.fetchedAt ? meta.fetchedAt.replace("T", " ").slice(0, 16) : "알 수 없음";
      [["갱신", f], ["혜택", (d.benefits.length).toLocaleString("ko-KR") + "개" + (meta.counts && meta.counts.benefits != null && meta.counts.benefits !== d.benefits.length ? " (원본 " + meta.counts.benefits + "개, 중복·불량 제외)" : "")],
        S.toss ? null : ["청약 공고", d.anns.length + "개"]].filter(Boolean).forEach(function (x) { dl.appendChild(h("dt", { text: x[0] })); dl.appendChild(h("dd", { text: x[1] })); });
      if (d.skipped) { dl.appendChild(h("dt", { text: "건너뜀" })); dl.appendChild(h("dd", { text: "형식이 맞지 않는 항목 " + d.skipped + "개" })); }
    }
    return h("div", { class: "card" },
      h("div", { style: "display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap" }, h("h2", { style: "margin:0", text: "자료는 언제 받은 건가요?" }), h("span", { class: "stat-word " + badge[0], text: badge[1] })),
      h("p", { class: "sub", style: "margin:6px 0 0", text: text }), meta ? dl : null,
      h("div", { class: "actions" }, V().btn("새 자료 확인", function () { S.loadData(true); u.toast("자료를 다시 확인할게요."); }, "ghost", "refresh")));
  }
  function privacyCard() {
    return h("div", { class: "card" }, h("h2", { text: "내 정보는 어디에 저장되나요?" }),
      h("ul", { class: "rows", style: "margin-top:10px" },
        h("li", null, h("span", { class: "stat-ic ok", "aria-hidden": "true" }, u.icon("lock")), h("div", { class: "grow" }, h("div", { class: "t", text: "서버로 전송하지 않아요" }), h("div", { class: "d", text: "입력한 정보는 " + (S.toss ? "이 휴대폰(토스 앱 안)" : "이 브라우저(기기)") + "의 저장 공간에만 있어요. 회원가입·분석 도구·광고가 없어요." }))),
        h("li", null, h("span", { class: "stat-ic check", "aria-hidden": "true" }, u.icon("user")), h("div", { class: "grow" }, h("div", { class: "t", text: "공용 기기에서는 사용 후 전체 삭제" }), h("div", { class: "d", text: "다른 사람이 쓰는 기기라면 아래 '전체 삭제'로 지워 주세요." }))),
        h("li", null, h("span", { class: "stat-ic ok", "aria-hidden": "true" }, u.icon("building")), h("div", { class: "grow" }, h("div", { class: "t", text: "민간이 만든 도구예요" }), h("div", { class: "d", text: "정부·공공기관의 공식 서비스가 아니에요. 결과는 참고용이고, 신청과 선정은 각 소관 기관이 해요." })))),
      S.persistent ? null : h("div", { class: "notice warn", style: "margin:10px 0 0" }, u.icon("alert"), h("span", { class: "grow", text: "이 브라우저는 저장을 막고 있어요. 창을 닫으면 입력이 사라져요." })));
  }
  function backupCard() {
    var file = h("input", { type: "file", accept: "application/json,.json", class: "sr-only", id: "restore-file", tabindex: "-1", onchange: function () {
      var f = file.files && file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var p; try { p = Core.profile.importJson(String(r.result)); } catch (e) { msg.textContent = (e && e.message) || "복원하지 못했어요."; msg.className = "err-msg"; return; }
        confirmSheet("백업으로 바꿀까요?", "지금 이 기기의 정보가 백업 파일 내용으로 바뀌어요.", "복원하기", "primary", function () {
          S.saveProfile(p); S.setOnboarded(); u.toast("백업을 복원했어요."); HK.rerender();
        });
      };
      r.onerror = function () { msg.textContent = "파일을 읽지 못했어요."; msg.className = "err-msg"; };
      r.readAsText(f); file.value = "";
    } });
    var msg = h("p", { class: "hint", role: "status" });
    return h("div", { class: "card" }, h("h2", { text: "기기를 바꿔도 이어 쓰려면?" }),
      h("p", { class: "sub", text: "백업 파일에는 지금 보는 프로필(" + S.whoLabel() + ")의 정보·저장 항목·진행 상태가 들어가요. 복원하면 지금 보는 프로필이 바뀌어요. 안전한 곳에 보관하고 다른 사람에게 보내지 마세요." }),
      h("div", { class: "actions", style: "margin-top:0" },
        V().btn("백업 내려받기", function () {
          var t; try { t = Core.profile.exportJson(S.profile); } catch (e) { u.toast("백업 파일을 만들지 못했어요."); return; }
          u.download("혜택챙김_백업_" + S.today + ".json", t, "application/json"); msg.textContent = "백업 파일을 받았어요."; msg.className = "hint";
        }, "ghost", "download"),
        V().btn("복원", function () { file.click(); }, "ghost", "upload")), file, msg);
  }
  function confirmSheet(title, text, ok, cls, fn) {
    var sh = HK.sheet.open({ title: title, body: h("p", { text: text }),
      foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "취소"), h("button", { type: "button", class: "btn " + cls, onclick: function () { sh.close(true); fn(); } }, ok)] });
    return sh;
  }
  function wipe() {
    var sh = HK.sheet.open({ title: "모든 정보를 지울까요?",
      body: h("div", null, h("p", { text: "모든 가족 프로필, " + (S.toss ? "" : "청약 정보, ") + "저장한 항목, 진행 상태·메모, 서류 체크, 화면 설정이 이 기기에서 모두 지워져요." })),
      foot: [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "취소"),
        h("button", { type: "button", class: "btn danger", id: "wipe-1", onclick: function () {
          sh.setBody(h("div", null, h("div", { class: "notice err" }, u.icon("alert"), h("span", { class: "grow", text: "한 번 더 확인할게요. 지우면 되돌릴 수 없어요. 필요하면 먼저 백업을 내려받으세요." }))),
            [h("button", { type: "button", class: "btn ghost", onclick: function () { sh.close(); } }, "그만두기"),
              h("button", { type: "button", class: "btn danger", id: "wipe-2", onclick: function () {
                sh.close(true); S.clearAll(); HK.resetDraft(); u.toast("모두 지웠어요."); location.hash = "#/start";
              } }, "정말 모두 지우기")]);
          var b = document.getElementById("wipe-2"); if (b) b.focus();
        } }, "지우기")] });
  }
  function appCard() {
    var standalone = root.matchMedia && matchMedia("(display-mode: standalone)").matches;
    return h("div", { class: "card" }, h("h2", { text: "홈 화면에 두고 앱처럼 쓰려면?" }),
      standalone ? h("p", { class: "sub", text: "이미 앱으로 설치해 쓰고 있어요." })
        : installEvt ? h("div", { class: "actions", style: "margin-top:6px" }, V().btn("홈 화면에 추가", function () { var e = installEvt; installEvt = null; e.prompt(); e.userChoice.then(function () { HK.rerender(); }); }, "primary", "plus"))
          : h("p", { class: "sub", text: "안드로이드 크롬: 메뉴(⋮) → '홈 화면에 추가'. 아이폰 사파리: 공유 버튼 → '홈 화면에 추가'. 한 번 연 뒤에는 인터넷 없이도 마지막 자료를 볼 수 있어요." }),
      h("p", { class: "hint", text: "한 번 설치하면 주소를 다시 찾지 않아도 돼요." }));
  }
  function aboutCard() {
    return h("div", { class: "card" }, h("h2", { text: "이 앱을 믿고 써도 되나요?" }),
      h("p", { class: "sub", text: "누가 만들었는지, 내 정보를 어떻게 다루는지, 자료가 어디서 왔는지 적어 두었어요." }),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn soft", onclick: function () { location.hash = "#/about"; } }, "이용 안내·개인정보·출처", u.icon("right", "sm"))));
  }
  function render(view) {
    view.appendChild(displayCard());
    view.appendChild(profileCard());
    view.appendChild(familyCard());
    view.appendChild(HK.p.phonesCard());
    if (!S.toss) view.appendChild(appCard());   // 토스판: 설치 안내 없음(앱 설치 유도 금지)
    view.appendChild(dataCard());
    view.appendChild(privacyCard());
    view.appendChild(backupCard());
    view.appendChild(aboutCard());
    view.appendChild(h("div", { class: "card" }, h("h2", { text: "이 기기에서 모두 지우려면?" }),
      h("p", { class: "sub", text: "프로필·저장 항목·설정을 지우고 처음 화면으로 돌아가요. 두 번 확인해요." }),
      h("button", { type: "button", class: "btn danger block", onclick: wipe }, u.icon("trash", "sm"), "전체 삭제")));
  }
  HK.screens.me = { title: "내 정보", tab: "me", render: render };
})(window);
