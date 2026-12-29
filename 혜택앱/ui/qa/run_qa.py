"""혜택앱 UI 시험 v2 (Playwright, python). 사용: python ui/qa/run_qa.py [--prod DIST_PROD_DIR] [--quick] [--dist DIR] [--out DIR] [--part 320-1|320-flow|misc]
- 먼저 `python build.py --with-demo` 로 dist/ 를 만든다. 이 스크립트가 localhost 서버를 직접 띄우고 끝나면 끈다(PID 기록).
- 매트릭스: 폭 320/390/430 × 글자 크기 1/2/3 × {보통, 고대비, 간편, 고대비+간편} 에서 모든 화면·시트마다
  가로 넘침, 콘솔 오류, 터치 영역(48px), 글자 대비(보통 4.5:1 / 고대비 7:1, 큰 글씨는 3:1 / 4.5:1)를 자동 점검.
- 스크린샷은 대표 조합만 ui/qa/shots/<폭>/<조합>/ 에 저장(눈으로 보기용).
- 따로: 온보딩 흐름·가족 추가, 빈/오래됨/오류/불러오는 중 상태, 키보드만으로 시트 열고 닫기(포커스 복귀), 오프라인 재방문, 프로덕션 빌드."""
import json, shutil, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent
APP = HERE.parent.parent
args = sys.argv[1:]
DIST = Path(args[args.index("--dist") + 1]) if "--dist" in args else APP / "dist"
OUT = Path(args[args.index("--out") + 1]) if "--out" in args else HERE   # 그림·결과를 둘 곳
SHOTS = OUT / "shots"
PART = args[args.index("--part") + 1] if "--part" in args else None      # 나눠 돌리기: 320-1(폭-글자크기) · 320-flow · misc
PROD = Path(args[args.index("--prod") + 1]) if "--prod" in args else None
QUICK = "--quick" in args
if PART:
    QUICK = False
WIDTHS = [390] if QUICK else [320, 390, 430]
SCALES = [1, 3] if QUICK else [1, 2, 3]
MODES = {"normal": ("normal", False), "hc": ("high", False), "simple": ("normal", True), "hc-simple": ("high", True)}
SHOT_COMBOS = {("1", "normal"), ("3", "normal"), ("1", "hc"), ("2", "simple"), ("3", "hc-simple")}
report = {"server_pids": [], "overflow": [], "console": [], "contrast": [], "targets": [], "small_text": [], "keyboard": [], "checks": [], "visited": 0}


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def serve(directory):
    port = free_port()
    proc = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "--directory", str(directory)],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    report["server_pids"].append({"pid": proc.pid, "port": port})
    for _ in range(50):
        try:
            socket.create_connection(("127.0.0.1", port), timeout=0.2).close(); break
        except OSError:
            time.sleep(0.1)
    return proc, f"http://127.0.0.1:{port}/", port


# 보이는 글자마다 실제 배경(반투명은 겹쳐 계산)과의 대비. 시트가 열려 있으면 맨 위 시트 안만 본다.
CONTRAST_JS = """(hc) => {
  function rgba(c){const m=c.match(/[\\d.]+/g); if(!m) return null; return [+m[0],+m[1],+m[2],m.length>3?+m[3]:1];}
  function lum(r){const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(r[0])+0.7152*f(r[1])+0.0722*f(r[2]);}
  function over(top,bot){const a=top[3]; return [top[0]*a+bot[0]*(1-a),top[1]*a+bot[1]*(1-a),top[2]*a+bot[2]*(1-a),1];}
  function bgOf(el){ const layers=[]; while(el){ const b=rgba(getComputedStyle(el).backgroundColor); if(b&&b[3]>0){ layers.push(b); if(b[3]>=0.99) break; } el=el.parentElement; }
    let base=[243,244,246,1]; for(let i=layers.length-1;i>=0;i--) base = layers[i][3]>=0.99?layers[i]:over(layers[i],base); return base; }
  const sheets=document.querySelectorAll('.sheet.on'); const root=sheets.length?sheets[sheets.length-1]:document.getElementById('app');
  const out=[], small=[], seen=new Set();
  root.querySelectorAll('*').forEach(el=>{
    let txt=''; el.childNodes.forEach(n=>{ if(n.nodeType===3) txt+=n.textContent.trim(); }); if(!txt) return;
    const r=el.getBoundingClientRect(); if(!r.width||!r.height) return; const cs=getComputedStyle(el); if(cs.visibility==='hidden'||+cs.opacity<0.5) return;
    if(el.closest('[hidden],.sr-only,.sk,[aria-hidden=true]')) return;
    const size=parseFloat(cs.fontSize); if(size<12.95) small.push({text:txt.slice(0,30),size:size});
    let fg=rgba(cs.color), bg=bgOf(el); if(fg[3]<1) fg=over(fg,bg);
    const L1=lum(fg), L2=lum(bg); const ratio=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);
    const big=(size>=24||(+cs.fontWeight>=700&&size>=18.66)); const need=hc?(big?4.5:7):(big?3:4.5);
    if(ratio<need){ const k=txt.slice(0,30)+'|'+ratio.toFixed(2); if(!seen.has(k)){ seen.add(k); out.push({text:txt.slice(0,40), ratio:+ratio.toFixed(2), need:need, size:size}); } }
  });
  return {low:out, small:small.slice(0,5)};
}"""
TARGET_JS = """() => {
  const sheets=document.querySelectorAll('.sheet.on'); const root=sheets.length?sheets[sheets.length-1]:document.getElementById('app');
  const out=[];
  root.querySelectorAll('button,a[href],input,select,textarea,summary,[role=radio],[role=switch],label.checkrow').forEach(el=>{
    if(el.closest('[hidden]')) return; const r=el.getBoundingClientRect(); if(!r.width||!r.height) return;
    if(el.matches('.sr-only,input[type=checkbox],input[type=file],.term')) return;   // 체크박스는 label.checkrow 로, .term 은 문장 속 버튼(WCAG 2.5.8 예외)
    if(el.tagName==='A' && el.closest('p,.foot-note,.hint,.small,.linklist div')) return;  // 문장 속 링크
    const cal=el.matches('.cal .day');
    if(r.height<47.5 || (!cal && r.width<47.5) || (cal && r.width<40)) out.push({el:(el.tagName+'.'+el.className).slice(0,40), text:(el.getAttribute('aria-label')||el.textContent||'').trim().slice(0,24), h:Math.round(r.height), w:Math.round(r.width)});
  });
  return out;
}"""


def check(page, w, combo, name, hc):
    report["visited"] += 1
    ov = page.evaluate("() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    if ov[0] > ov[1]:
        wide = page.evaluate("""() => { const W=document.documentElement.clientWidth; return Array.from(document.querySelectorAll('body *')).filter(e=>{const r=e.getBoundingClientRect(); return r.right>W+1 && r.width>0}).slice(0,5).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right)); }""")
        report["overflow"].append({"w": w, "combo": combo, "screen": name, "scroll": ov[0], "client": ov[1], "els": wide})
    c = page.evaluate(CONTRAST_JS, hc)
    for x in c["low"]:
        x.update({"w": w, "combo": combo, "screen": name}); report["contrast"].append(x)
    for x in c["small"]:
        x.update({"w": w, "combo": combo, "screen": name}); report["small_text"].append(x)
    for t in page.evaluate(TARGET_JS):
        t.update({"vw": w, "combo": combo, "screen": name}); report["targets"].append(t)


def shot(page, w, combo, name, full=False):
    if (combo.split("/")[0], combo.split("/")[1]) not in SHOT_COMBOS:
        return
    d = SHOTS / str(w) / combo.replace("/", "-"); d.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(d / f"{name}.png"), full_page=full)


def attach_console(page, w, label):
    def on(m):
        if m.type in ("error", "warning") and "blocked by Playwright" not in m.text:
            report["console"].append({"w": w, "at": label, "type": m.type, "text": m.text[:200]})
    page.on("console", on)
    page.on("pageerror", lambda e: report["console"].append({"w": w, "at": label, "type": "pageerror", "text": str(e)[:200]}))


def ui_script(ts, contrast, simple, onboarded=True):
    s = "localStorage.setItem('hk.v1.ui', JSON.stringify({textScale:%d,contrast:'%s',simple:%s}));" % (ts, contrast, "true" if simple else "false")
    return "if(!sessionStorage.getItem('qa')){sessionStorage.setItem('qa','1');" + s + "}"


def settle(page, ms=260):
    page.wait_for_timeout(ms)


def go(page, route):
    page.evaluate(f"location.hash='#/{route}'"); page.wait_for_selector("#view-title", state="attached"); settle(page)


def close_sheets(page):
    while page.locator(".sheet.on").count():
        page.keyboard.press("Escape"); settle(page, 380)


def matrix(browser, base, w, ts, mode):
    contrast, simple = MODES[mode]; hc = contrast == "high"; combo = f"{ts}/{mode}"
    ctx = browser.new_context(viewport={"width": w, "height": 820}, device_scale_factor=1, service_workers="block", locale="ko-KR")
    ctx.add_init_script(ui_script(ts, contrast, simple))
    page = ctx.new_page(); attach_console(page, w, combo)
    page.goto(base + "?demo=1&seed=1#/today"); page.wait_for_selector(".hero .week, .hero"); settle(page, 500)

    def v(name, full=False):
        check(page, w, combo, name, hc); shot(page, w, combo, name, full)

    v("10-today");
    if (str(ts), mode) == ("1", "normal"):
        shot(page, w, combo, "10-today-full", True)
    page.locator(".week-btn").first.click(); page.wait_for_selector(".sheet.on"); settle(page, 400)
    v("11-today-open-sheet"); close_sheets(page)
    # 조건 바꿔보기
    page.get_by_role("button", name="소득 구간이 한 단계 낮다면?").click(); page.wait_for_selector(".sheet.on .ba"); settle(page, 400)
    v("12-whatif-sheet"); close_sheets(page)
    # 안내(상황별 할 일·1년 일정·숨은 돈 찾기)
    go(page, "benefits/guide"); page.wait_for_selector(".sits"); v("13-guide")
    go(page, "guide/move"); page.wait_for_selector("#gd-base"); v("14-guide-move")
    page.fill("#gd-base", page.evaluate("HK.u.addDays(HK.S.today, 3)")); settle(page, 900)
    page.locator("#tk-move-stamp").check(); settle(page, 400); page.locator(".tasks").scroll_into_view_if_needed(); v("15-guide-move-filled")
    go(page, "guide/year"); page.wait_for_selector(".cal-btn"); v("16-year")
    page.get_by_role("radio", name="전체").click(); settle(page); page.evaluate("window.scrollTo(0, document.body.scrollHeight)"); v("16-year-all")
    page.locator(".cal-btn").first.click(); page.wait_for_selector(".sheet.on"); settle(page, 400); v("17-cal-sheet"); close_sheets(page)
    go(page, "benefits/money"); page.wait_for_selector(".find"); v("18-money")
    page.evaluate("HK.p.openItem('do:move:report')"); page.wait_for_selector(".sheet.on"); settle(page, 400); v("19-task-sheet"); close_sheets(page)
    # 혜택
    go(page, "benefits/match"); page.wait_for_selector(".bcard"); v("20-benefits")
    page.fill("#q", "ㅊㄴ"); settle(page, 500); v("21-benefits-search-chosung")
    page.fill("#q", "없는낱말"); settle(page, 500); v("22-benefits-search-empty")
    page.fill("#q", ""); settle(page, 500)
    if simple:
        page.locator(".bcard").first.get_by_role("button", name="자세히").click(); page.wait_for_selector(".sheet.on")
    else:
        page.locator(".bcard .expander").first.click(); settle(page)
        page.locator(".bcard").first.scroll_into_view_if_needed(); v("23-benefit-expanded")
        page.locator(".bcard .orig").first.scroll_into_view_if_needed(); settle(page); v("24-benefit-expanded-orig")
        page.locator(".bcard .expander").first.click(); settle(page)
        page.get_by_role("button", name="필터 더보기").click(); settle(page); v("25-benefits-filters-more")
        page.get_by_role("button", name="필터 접기").click()
        page.locator(".bcard").first.locator("[data-save]").scroll_into_view_if_needed()
        # 자세히 시트는 오늘 TOP3에서도 열린다 — 여기서는 첫 카드 펼침 대신 시트
        page.evaluate("HK.p.openBenefit(HK.S.matches()[0])"); page.wait_for_selector(".sheet.on")
    settle(page, 400); v("26-benefit-sheet")
    sb = page.locator(".sheet.on .sheet-body"); sb.evaluate("e => e.scrollTop = e.scrollHeight * 0.45"); settle(page); v("27-benefit-sheet-mid")
    chip = page.locator(".sheet.on .term-chip").first
    if chip.count():
        chip.click(); page.wait_for_selector(".sheet.gloss.on"); settle(page, 400); v("28-glossary-sheet")
        page.keyboard.press("Escape"); settle(page, 380)
    tb = page.locator(".sheet.on").get_by_role("button", name="진행: 준비하는 중").or_(page.locator(".sheet.on").get_by_role("button", name="진행 상태 표시")).first
    if tb.count():
        tb.click(); page.wait_for_selector("#tr-memo"); settle(page, 400); v("29-track-sheet")
    close_sheets(page)
    # 청약
    go(page, "apply"); page.wait_for_selector(".acard"); v("30-apply")
    page.locator(".acard").first.get_by_role("button", name="1순위 요건 점검").click(); page.wait_for_selector(".sheet.on"); settle(page, 400)
    v("31-ann-sheet")
    page.locator(".sheet.on .sheet-body").evaluate("e => e.scrollTop = e.scrollHeight"); settle(page); v("32-ann-sheet-bottom")
    close_sheets(page)
    page.get_by_role("radio", name="무순위").click(); settle(page, 400); v("32-apply-rest")
    page.locator(".acard").first.get_by_role("button", name="신청 전 확인할 것").click(); page.wait_for_selector(".sheet.on"); settle(page, 400); v("32-rest-sheet"); close_sheets(page)
    page.get_by_role("radio", name="전체").click(); settle(page)
    page.get_by_role("radio", name="내 가점").click(); settle(page); v("32-apply-score"); page.locator("#dep-h").scroll_into_view_if_needed(); settle(page); v("32-apply-deposit"); page.evaluate("window.scrollTo(0,0)"); page.locator(".hero").get_by_role("button", name="간편 입력으로 고치기").click(); page.wait_for_selector(".sheet.on"); settle(page, 400); v("33-apply-easy-input")
    close_sheets(page)
    # 내 목록
    go(page, "list"); page.wait_for_selector(".track-row"); v("40-list")
    page.get_by_role("radio", name="달력").click(); page.wait_for_selector(".cal"); settle(page); v("41-calendar")
    d = page.locator(".cal button.day").first
    if d.count():
        d.click(); settle(page); v("42-calendar-day")
    page.get_by_role("radio", name="목록").click(); settle(page)
    # 내 정보
    go(page, "me"); page.wait_for_selector(".tsize"); v("50-me")
    page.locator(".plist").scroll_into_view_if_needed(); settle(page); v("51-me-family")
    page.locator(".tels").scroll_into_view_if_needed(); settle(page); v("52-me-phones")
    go(page, "about"); v("53-about"); page.evaluate("window.scrollTo(0, document.body.scrollHeight)"); settle(page); v("54-about-bottom")
    # 온보딩 화면(보기만)
    go(page, "start"); page.wait_for_selector(".intro-hero"); v("60-intro")
    go(page, "edit/1"); page.wait_for_selector("#ob-birth"); v("61-step1")
    go(page, "edit/4"); page.wait_for_selector(".opts"); v("62-step4")
    page.locator("details.why summary").click(); settle(page); v("63-step4-why")
    page.get_by_role("button", name="몇 %인지 모르면").click(); page.wait_for_selector("#inc-won"); page.fill("#inc-won", "430"); settle(page, 400); v("64-income-sheet"); close_sheets(page)
    go(page, "today"); settle(page)
    ctx.close()


def keyboard(browser, base):
    """키보드만으로 시트 열기·포커스 가두기·Esc 닫기·포커스 복귀"""
    ctx = browser.new_context(viewport={"width": 390, "height": 820}, service_workers="block")
    page = ctx.new_page(); attach_console(page, 390, "keyboard")
    page.goto(base + "?demo=1&seed=1#/today"); page.wait_for_selector(".week-btn"); settle(page, 500)

    def run(label, focus_sel):
        page.focus(focus_sel)
        opener = page.evaluate("() => document.activeElement.getAttribute('data-fk') || document.activeElement.textContent.trim().slice(0,20)")
        page.keyboard.press("Enter"); page.wait_for_selector(".sheet.on"); settle(page, 420)
        inside = page.evaluate("() => !!document.activeElement.closest('.sheet.on')")
        trapped = True
        for _ in range(40):
            page.keyboard.press("Tab")
            if not page.evaluate("() => !!document.activeElement.closest('.sheet.on')"):
                trapped = False; break
        page.keyboard.press("Escape"); settle(page, 420)
        closed = page.locator(".sheet.on").count() == 0
        back = page.evaluate("() => document.activeElement.getAttribute('data-fk') || document.activeElement.textContent.trim().slice(0,20)")
        report["keyboard"].append({"case": label, "focus_in_sheet": inside, "trapped_40_tabs": trapped, "esc_closed": closed, "opener": opener, "focus_after": back, "focus_returned": back == opener})

    run("오늘-이번주 항목", ".week-btn")
    run("오늘-TOP 자세히", ".bcard .btn.soft")
    page.evaluate("location.hash='#/apply'"); page.wait_for_selector(".acard"); settle(page)
    run("청약-공고 시트", ".acard .btn.soft")
    # 시트 위 용어 풀이 시트: Esc 한 번에 위 시트만 닫히고 용어 버튼으로 복귀
    page.focus(".acard .btn.soft"); page.keyboard.press("Enter"); page.wait_for_selector(".sheet.on"); settle(page, 420)
    page.focus(".sheet.on .term-chip"); chip = page.evaluate("() => document.activeElement.textContent.trim()")
    page.keyboard.press("Enter"); page.wait_for_selector(".sheet.gloss.on"); settle(page, 420)
    page.keyboard.press("Escape"); settle(page, 420)
    report["keyboard"].append({"case": "시트 위 용어 시트", "under_sheet_still_open": page.locator(".sheet.on").count() == 1,
                               "focus_back_to_term": page.evaluate("() => document.activeElement.textContent.trim()") == chip})
    page.keyboard.press("Escape"); settle(page, 420)
    page.evaluate("location.hash='#/me'"); page.wait_for_selector(".plist"); settle(page)
    run("내 정보-전체 삭제 확인", "button.btn.danger.block")
    ctx.close()


def flows(browser, base, w):
    ctx = browser.new_context(viewport={"width": w, "height": 820}, service_workers="block", locale="ko-KR")
    page = ctx.new_page(); attach_console(page, w, "flow")
    page.goto(base + "?demo=1"); page.wait_for_selector(".intro-hero")
    page.get_by_role("radio", name="글자 크기 크게").click(); settle(page)
    big = page.evaluate("() => getComputedStyle(document.documentElement).fontSize")
    page.screenshot(path=str(SHOTS / str(w) / "70-intro-size2.png"))
    page.get_by_role("radio", name="글자 크기 보통").click()
    page.get_by_role("button", name="1분이면 돼요. 시작하기").click(); page.wait_for_selector("#ob-birth")
    page.fill("#ob-birth", "1992-05-20"); page.get_by_role("radio", name="여성").click()
    page.get_by_role("button", name="다음").click(); page.select_option("#ob-sido", "경기도"); page.select_option("#ob-sgg", "수원시")
    page.get_by_role("button", name="다음").click(); page.wait_for_selector('[aria-label="희망 지역"]')   # 사는 곳은 이미 골라져 있다
    page.get_by_role("button", name="서울특별시", exact=True).click()
    page.screenshot(path=str(SHOTS / str(w) / "71-step5.png"))
    page.get_by_role("button", name="다음").click(); page.wait_for_selector(".chips.big")
    for n in ("청년", "직장인·근로자", "무주택"):
        page.get_by_role("button", name=n, exact=True).click()
    page.get_by_role("button", name="다음").click(); page.get_by_role("radio", name="76~100%").click()
    page.get_by_role("button", name="다 됐어요. 청약·혜택 보기").click(); page.wait_for_selector(".hero"); settle(page, 500)
    page.screenshot(path=str(SHOTS / str(w) / "72-today-after-onboarding.png"))
    # 상황 날짜 → 내 목록·달력·캘린더 파일 반영, 지우기
    go(page, "guide/move"); page.fill("#gd-base", page.evaluate("HK.u.addDays(HK.S.today, 2)")); settle(page, 900)
    ev = page.evaluate("() => HK.S.events().map(e => e.id + '|' + e.label + '|' + HK.u.diffDays(HK.S.today, e.date))"); ics = page.evaluate("() => HK.S.ics().text.indexOf('전입신고') > 0")
    go(page, "list"); in_list = page.get_by_text("전입신고 하기").count()
    go(page, "guide/move"); page.get_by_role("button", name="이 상황 지우기").click(); page.locator(".sheet.on .btn.danger").click(); settle(page, 500)
    report["checks"].append({"w": w, "guide_events": ev, "guide_in_ics": ics, "guide_in_list": in_list, "guide_cleared": page.evaluate("() => HK.S.events().length")})
    # 저장 → 내 목록 반영
    go(page, "benefits/match"); page.wait_for_selector(".bcard"); page.locator(".bcard [data-save]").first.click()
    # 가족 추가 흐름
    go(page, "me"); page.get_by_role("button", name="가족 추가").click(); page.wait_for_selector("#fam-label")
    page.fill("#fam-label", "어머니"); page.get_by_role("button", name="추가하고 정보 넣기").click(); page.wait_for_selector(".ob-who")
    who = page.locator(".ob-who").inner_text()
    page.screenshot(path=str(SHOTS / str(w) / "73-family-step1.png"))
    page.fill("#ob-birth", "1958-03-02"); page.get_by_role("button", name="건너뛰기").click(); page.wait_for_selector(".who-chips"); settle(page, 400)
    page.screenshot(path=str(SHOTS / str(w) / "74-today-family.png"))
    keys = page.evaluate("() => Object.keys(localStorage).sort()")
    prof = page.evaluate("() => JSON.parse(localStorage.getItem('hk.v1.profiles'))")
    report["checks"].append({"w": w, "flow_root_font_after_size2": big, "family_eyebrow": who, "localStorage_keys": keys,
                             "profiles": [prof["items"][k].get("label") for k in prof["order"]], "active": prof["active"]})
    # 전체 삭제
    go(page, "me"); page.locator("button.btn.danger.block").click(); page.click("#wipe-1"); page.click("#wipe-2"); page.wait_for_selector(".intro-hero")
    report["checks"].append({"w": w, "after_wipe_keys": [k for k in page.evaluate("() => Object.keys(localStorage)") if k.startswith("hk.")]})
    ctx.close()


def states(browser, base, w):
    meta = json.loads((DIST / "fixtures-dev" / "meta.json").read_text(encoding="utf-8"))

    def fresh(route_fn=None, label="state", seed=False):
        ctx = browser.new_context(viewport={"width": w, "height": 820}, service_workers="block")
        if not seed:
            ctx.add_init_script("localStorage.setItem('hk.v1.onboarded','1')")
        page = ctx.new_page(); attach_console(page, w, label)
        if route_fn:
            route_fn(page)
        return ctx, page
    d = SHOTS / str(w); d.mkdir(parents=True, exist_ok=True)
    old = dict(meta); old["fetchedAt"] = "2026-11-20T03:10:00+09:00"
    ctx, page = fresh(lambda p: p.route("**/fixtures-dev/meta.json", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(old))), "stale")
    page.goto(base + "?demo=1#/today"); page.wait_for_selector(".notice.warn"); settle(page)
    check(page, w, "1/normal", "80-stale", False); page.screenshot(path=str(d / "80-stale.png")); ctx.close()
    ctx, page = fresh(lambda p: p.route("**/fixtures-dev/meta.json", lambda r: r.fulfill(status=404, body="")), "missing")
    page.goto(base + "?demo=1#/today"); page.wait_for_selector(".hero .week-btn"); settle(page)   # 자료가 없어도 안내 일정은 보인다
    check(page, w, "1/normal", "81-missing", False); page.screenshot(path=str(d / "81-missing.png"), full_page=True)
    for r, sel, n in (("benefits", ".sits", "81-missing-benefits"), ("benefits/match", ".empty", "81-missing-match"), ("apply", ".empty", "81-missing-apply"), ("list", ".empty", "81-missing-list")):
        go(page, r); page.wait_for_selector(sel); check(page, w, "1/normal", n, False); page.screenshot(path=str(d / f"{n}.png"))
    ctx.close()
    ctx, page = fresh(lambda p: p.route("**/fixtures-dev/benefits.json", lambda r: r.fulfill(status=200, content_type="application/json", body="{oops")), "error")
    page.goto(base + "?demo=1#/benefits"); page.wait_for_selector(".empty.err"); settle(page)
    check(page, w, "1/normal", "82-error", False); page.screenshot(path=str(d / "82-error.png")); ctx.close()
    ctx, page = fresh(lambda p: p.route("**/fixtures-dev/benefits.json", lambda r: (time.sleep(1.5), r.continue_())), "loading")
    page.goto(base + "?demo=1#/today"); page.wait_for_selector(".sk"); settle(page, 300)
    page.screenshot(path=str(d / "83-loading.png")); check(page, w, "1/normal", "83-loading", False)
    page.wait_for_selector(".hero"); ctx.close()
    ctx, page = fresh(label="empty")
    page.goto(base + "?demo=1#/list"); page.wait_for_selector(".empty"); settle(page)
    check(page, w, "1/normal", "84-list-empty", False); page.screenshot(path=str(d / "84-list-empty.png"))
    go(page, "today"); page.wait_for_selector(".hero"); check(page, w, "1/normal", "85-today-noprofile", False); page.screenshot(path=str(d / "85-today-noprofile.png"))
    go(page, "apply"); page.wait_for_selector(".acard"); check(page, w, "1/normal", "86-apply-noregion", False); page.screenshot(path=str(d / "86-apply-noregion.png"))
    ctx.close()


def offline(browser, base):
    ctx = browser.new_context(viewport={"width": 390, "height": 820}, service_workers="allow")
    page = ctx.new_page(); attach_console(page, 390, "offline")
    page.goto(base + "?demo=1&seed=1#/today"); page.wait_for_selector(".week-btn")
    page.evaluate("() => navigator.serviceWorker.ready"); settle(page, 800)
    page.reload(); page.wait_for_selector(".week-btn")
    controlled = page.evaluate("() => !!navigator.serviceWorker.controller")
    ctx.set_offline(True)
    page.reload(); ok = True
    try:
        page.wait_for_selector(".week-btn", timeout=6000)
    except Exception:
        ok = False
    page.screenshot(path=str(SHOTS / "390" / "90-offline-reload.png"))
    n = page.locator(".week-btn").count()
    go(page, "benefits"); cards = page.locator(".bcard").count()
    report["checks"].append({"offline_controlled": controlled, "offline_today_items": n, "offline_benefit_cards": cards, "offline_ok": ok})
    ctx.close()


def prod(browser):
    bad = []
    for p in PROD.rglob("*"):
        if p.is_file() and p.suffix in (".html", ".js", ".json", ".webmanifest"):
            t = p.read_text(encoding="utf-8", errors="ignore")
            for s in ("fixtures", "시험용", "?demo", "pagead", "STUB"):
                if s in t:
                    bad.append(f"{p.name}:{s}")
    proc, base, _ = serve(PROD)
    try:
        ctx = browser.new_context(viewport={"width": 390, "height": 820}, service_workers="block"); page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text[:120]) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append("pageerror " + str(e)[:120]))
        page.goto(base + "?demo=1"); page.wait_for_selector(".intro-hero")
        banner = page.locator(".demo-banner").count()
        page.get_by_role("button", name="입력 없이 둘러볼게요").click(); page.wait_for_selector(".hero .week-btn")
        txt = page.locator("#dc-h").first.inner_text() if page.locator("#dc-h").count() else ""
        page.screenshot(path=str(SHOTS / "390" / "95-prod-missing.png"))
        report["checks"].append({"prod_forbidden_strings": bad, "prod_demo_banner": banner, "prod_missing_card": txt, "prod_console_errors": errs})
        ctx.close()
    finally:
        proc.terminate(); proc.wait(5)


def main():
    if SHOTS.exists():
        shutil.rmtree(SHOTS)
    OUT.mkdir(parents=True, exist_ok=True)
    proc, base, port = serve(DIST)
    t0 = time.time()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                for w in WIDTHS:
                    for ts in SCALES:
                        if PART and PART != f"{w}-{ts}":
                            continue
                        for mode in MODES:
                            matrix(browser, base, w, ts, mode)
                    if PART and PART != f"{w}-flow":
                        continue
                    flows(browser, base, w)
                    states(browser, base, w)
                if not PART or PART == "misc":
                    keyboard(browser, base)
                    offline(browser, base)
                if PROD:
                    prod(browser)
            finally:
                browser.close()
    finally:
        proc.terminate(); proc.wait(5)
        report["seconds"] = round(time.time() - t0)
        (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in report.items()}, ensure_ascii=False))


if __name__ == "__main__":
    main()
