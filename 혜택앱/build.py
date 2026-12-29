"""혜택앱 빌드: python build.py [--with-demo] [--toss] [--out DIR]
- --toss: 앱인토스(토스 앱 안 미니앱)용 → toss/dist. 청약 탭·공고·가점과 대출 성격 혜택을 뺀다(앱인토스 출시 정책: 부동산 분양 온보딩 제한·금융상품 등록 불가).
  자료는 웹판 주소(ui/site.json url)/data/ 에서 받는다. 주소가 없으면 자료를 묶음 안에 넣고 '출시용 아님' 경고. 서비스 워커·설치 안내 없음.
  먼저 toss 폴더에서 npm run bridge 로 toss/build/bridge.js(토스 SDK 연결)를 만들어 둔다.
- benefits.json 은 사는 곳별로 나눠 data/b/N.json 에도 넣고 meta.json 의 split 에 적는다(앱은 '전국' + 내 시도만 받는다).
- dist/index.html 한 장(앱 셸: CSS·JS 모두 인라인, 외부 요청·외부 폰트 없음)
- core/MANIFEST.txt 의 파일을 순서대로 먼저 넣고(없으면 ui/core_stub.js — STUB), 그 뒤에 화면 스크립트
- data/*.json 이 있으면 dist/data/ 로 복사(_TEST_ONLY 표시가 있으면 복사하지 않음)
- --with-demo 일 때만 fixtures-dev/ 와 ui/demo.js 포함(주소에 ?demo=1 → 시험용 배너 + 시험용 데이터)
- PWA: manifest.webmanifest, icon-192/512(+maskable), sw.js(앱 셸 캐시 + data/*.json 은 네트워크 우선)
- 프로덕션 빌드는 금지 문자열 검사 후 걸리면 실패(종료 코드 1)."""
import datetime, hashlib, html as _html, json, os, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
UI = ROOT / "ui"
args = sys.argv[1:]
WITH_DEMO = "--with-demo" in args
REDRAW = "--redraw" in args
TOSS = "--toss" in args
OUT = Path(args[args.index("--out") + 1]) if "--out" in args else ROOT / ("toss/dist" if TOSS else "dist")
BRIDGE = ROOT / "toss" / "build" / "bridge.js"
ASSETS = UI / "assets"   # 미리 그려 둔 아이콘·공유 그림. 글꼴과 Pillow 가 없는 서버에서도 같은 그림을 쓴다
DATA_FILES = ["meta.json", "benefits.json", "announcements.json", "winscores.json"]
GAJUM = (ROOT / ".." / "청약가점" / "logic.js").resolve()
warnings = []

UI_SCRIPTS = ["util.js", "regions.js", "state.js", "sheet.js", "screens/common.js", "parts.js", "screens/guide.js", "screens/onboarding.js",
              "screens/today.js", "screens/benefits.js", "screens/apply.js", "screens/mylist.js", "screens/me.js", "screens/about.js", "app.js"]

# SPEC_v2 §B·§C 에서 화면이 쓰는 Core 함수. 실제 Core에 하나라도 없으면 ui/core_stub.js 의 v2 STUB 이 빈 곳만 채운다.
V2_PATHS = ["profiles.list", "profiles.active", "profiles.switchTo", "profiles.add", "profiles.rename", "profiles.remove", "profiles.saveActive", "profiles.clearAll",
            "ui.load", "ui.save", "track.set", "track.get", "track.clear", "track.summary", "track.LABELS", "home.digest", "match.hints", "whatIf",
            "text.highlight", "text.docs", "glossary.TERMS", "glossary.find", "share.summaryText", "share.listText", "calendar.month", "calendar.eventsFor",
            "search", "data.validateWinscores", "guide.items", "guide.schedule", "income.estimate"]


def missing_v2():
    """node 로 core/index.js 를 불러 v2 함수가 있는지 본다. node 가 없거나 실패하면 전부 없다고 본다(STUB 포함)."""
    import subprocess
    js = ("const C=require(process.argv[1]);const P=JSON.parse(process.argv[2]);"
          "console.log(JSON.stringify(P.filter(p=>{let o=C;for(const k of p.split('.')){if(o==null||o[k]==null)return true;o=o[k];}return false;})))")
    try:
        r = subprocess.run(["node", "-e", js, str(ROOT / "core" / "index.js"), json.dumps(V2_PATHS)], capture_output=True, text=True, encoding="utf-8", timeout=30)
        if r.returncode != 0:
            warnings.append("core/index.js 를 node 로 불러오지 못했어요: " + (r.stderr.strip().splitlines() or ["?"])[-1][:160])
            return list(V2_PATHS)
        return json.loads(r.stdout.strip().splitlines()[-1])
    except Exception as e:
        warnings.append(f"node 로 Core v2 확인 실패({e}) → STUB 포함")
        return list(V2_PATHS)


def core_files():
    man = ROOT / "core" / "MANIFEST.txt"
    if man.exists():
        files = []
        for line in man.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            p = (man.parent / line).resolve()
            if not p.exists():
                sys.exit(f"core/MANIFEST.txt 에 적힌 파일이 없어요: {line}")
            files.append(p)
        if not any(p.name == "logic.js" and p.parent.name == "청약가점" for p in files):
            warnings.append("core/MANIFEST.txt 에 청약가점/logic.js 가 없어 빌드가 직접 넣었어요(window.Gajum 필요)")
            files.insert(0, GAJUM)
        miss = missing_v2()
        if miss:
            warnings.append("실제 Core에 v2 함수가 없어 STUB 으로 채웠어요(정식 배포 금지): " + ", ".join(miss))
            return files + [UI / "core_stub.js"], True
        return files, False
    warnings.append("core/MANIFEST.txt 없음 → ui/core_stub.js(STUB) 로 빌드했어요. 실제 Core가 오면 다시 빌드하세요.")
    return [GAJUM, UI / "core_stub.js"], True


def script_tag(path):
    src = path.read_text(encoding="utf-8").replace("</script", "<\\/script")
    return "<script>\n" + src + "\n</script>"


def toss_guard():
    """토스판은 지우기 전에 먼저 확인한다(멈췄을 때 이전 묶음이 남게)."""
    if not BRIDGE.is_file():
        sys.exit("토스 SDK 연결 파일이 없어요: toss 폴더에서 'npm run bridge' 를 먼저 실행하세요")
    if "--release" in args:   # 토스에 올릴 묶음: 자료를 웹판에서 받아야 하고, 콘솔 앱 이름을 넣었어야 한다
        if not site_url():
            sys.exit("토스판 출시 빌드 중단: 웹판을 먼저 올려 ui/site.json 에 주소가 있어야 해요(출시하기.cmd)")
        if "TODO" in (ROOT / "toss" / "apps-in-toss.config.mjs").read_text(encoding="utf-8"):
            sys.exit("토스판 출시 빌드 중단: toss/apps-in-toss.config.mjs 의 appName 을 콘솔에 등록한 이름으로 바꾸고 TODO 표시를 지워 주세요")


def build():
    if TOSS:
        toss_guard()
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    cores, stub = core_files()
    ui_scripts = [s for s in UI_SCRIPTS if s != "app.js"] + (["toss.js"] if TOSS else []) + ["app.js"]
    scripts = list(cores) + ([UI / "demo.js"] if WITH_DEMO else []) + [UI / s for s in ui_scripts]
    html = (UI / "index.html").read_text(encoding="utf-8")
    css = (UI / "styles.css").read_text(encoding="utf-8")
    tags = "\n".join(script_tag(p) for p in scripts)
    site = site_info()
    og = ""
    if TOSS:
        html = toss_html(html, site)
    elif site.get("url"):
        u = _html.escape(site["url"], quote=True)
        og = f'<link rel="canonical" href="{u}/">\n<meta property="og:url" content="{u}/">\n<meta property="og:image" content="{u}/og.png">\n<meta name="twitter:card" content="summary_large_image">'
    html = html.replace("<!--OG-->\n", og + "\n" if og else "")
    html = html.replace("/*SITE*/{}", json.dumps(dict(site, built=site.get("built") or datetime.date.today().isoformat(), law=law_info()), ensure_ascii=False).replace("<", "\\u003c"))
    html = html.replace("/*CSS*/", css).replace("<script>/*SCRIPTS*/</script>", tags)
    (OUT / "index.html").write_text(html, encoding="utf-8")

    data_files = [] if TOSS and site.get("url") else write_data(ROOT / "data", OUT / "data")
    if TOSS and not site.get("url"):
        warnings.append("토스판: ui/site.json 에 웹판 주소가 없어 자료를 묶음 안에 넣었어요 — 자료가 갱신되지 않으니 출시용이 아니에요(웹판을 먼저 올리세요)")
    if not data_files and not (TOSS and site.get("url")):
        warnings.append("data/*.json 없음 → 앱이 '데이터가 아직 연결되지 않았어요'를 보여 줘요")
    if TOSS:
        finish_check(stub, scripts, html)
        return
    demo_files = []
    if WITH_DEMO:
        (OUT / "fixtures-dev").mkdir()
        for p in sorted((ROOT / "fixtures-dev").glob("*.json")):
            shutil.copy2(p, OUT / "fixtures-dev" / p.name)
            demo_files.append("fixtures-dev/" + p.name)

    manifest = {"name": "혜택챙김", "short_name": "혜택챙김", "description": "희망 지역 청약 일정·내 가점과 정부 혜택(참고용)", "lang": "ko", "id": "./", "categories": ["utilities", "lifestyle"],
                "shortcuts": [{"name": "청약 공고", "url": "./#/apply"}, {"name": "상황별 할 일", "url": "./#/benefits/guide"}, {"name": "숨은 돈 찾기", "url": "./#/benefits/money"}, {"name": "내 목록", "url": "./#/list"}],
                "start_url": "./", "scope": "./", "display": "standalone", "orientation": "portrait",
                "background_color": "#F3F4F6", "theme_color": "#F3F4F6",
                "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
                          {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
                          {"src": "icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
    (OUT / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    icons()
    hosting_files()

    shell = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]
    h = hashlib.sha1()
    for f in shell[1:]:   # 자료는 늘 새것을 먼저 받으므로 버전에 넣지 않는다(날마다 앱 전체를 다시 받지 않게)
        h.update((OUT / f).read_bytes())
    ver = h.hexdigest()[:10]
    pre = [f for f in data_files if f != "data/benefits.json" and not f.startswith("data/b/")]   # 혜택은 받은 것만 그때 캐시(미리 다 받지 않게)
    sw = SW.replace("__VER__", ver).replace("__SHELL__", json.dumps(shell)).replace("__DATA__", json.dumps(pre + demo_files)).replace("__DIRS__", "data|fixtures-dev" if WITH_DEMO else "data")
    (OUT / "sw.js").write_text(sw, encoding="utf-8")
    finish_check(stub, scripts, html, ver)


def finish_check(stub, scripts, html, ver="-"):
    problems = []
    if not WITH_DEMO:
        for p in OUT.rglob("*"):
            if p.is_file() and p.suffix in (".html", ".js", ".json", ".webmanifest"):
                t = p.read_text(encoding="utf-8", errors="ignore")
                # 시험 자료는 '[시험용]'·'(시험용' 으로 표시돼 있다. 맨 낱말 '시험용'은 실제 정부 자료에도 있어(연구시험용 등) 쓰지 않는다.
                for bad in ("fixtures", "[시험용]", "(시험용", "?demo", "pagead", "STUB"):
                    if bad in t:
                        problems.append(f"{p.relative_to(OUT)}: '{bad}'" + (" (실제 Core v2가 아직 없어요)" if bad == "STUB" and stub else ""))
    if TOSS:
        # 화면 코드는 그대로 묶이고 청약 탭 등은 실행할 때 빠진다(ui/toss.js). 여기서는 토스판 표시가 들어갔는지만 본다
        if "HK_PLATFORM=\"toss\"" not in (OUT / "index.html").read_text(encoding="utf-8"):
            problems.append("index.html: 토스판 표시(HK_PLATFORM)가 없어요")
    print(f"빌드 {'토스판 ' if TOSS else ''}{'시험용 포함(--with-demo)' if WITH_DEMO else '프로덕션'} → {OUT}")
    print(f"Core: {'STUB(ui/core_stub.js)' if stub else 'core/MANIFEST.txt'} · 스크립트 {len(scripts)}개 · index.html {len(html):,}자 · 캐시 {ver}")
    for w in warnings:
        print(" - 주의:", w)
    if problems:
        print("금지 문자열 발견:")
        for x in problems:
            print("  ", x)
        sys.exit(1)


def write_data(src, dst):
    """data/*.json → dst(줄바꿈 없이). benefits 는 사는 곳별로도 나눠 dst/b/N.json 에 쓰고 meta.split 에 적는다. 넣은 파일 목록을 돌려준다."""
    if not src.is_dir():
        return []
    jsons = [src / n for n in DATA_FILES if (src / n).is_file()]   # 이어서 셀 기록(_*.json)과 lawwatch.json 은 넣지 않는다
    if any("_TEST_ONLY" in p.read_text(encoding="utf-8", errors="ignore")[:4000] for p in jsons):
        warnings.append("data/ 에 _TEST_ONLY 표시가 있어 복사하지 않았어요(시험용 자료는 배포 금지)")
        return []
    if not jsons:
        return []
    dst.mkdir(parents=True, exist_ok=True)
    out, loaded = [], {p.name: json.loads(p.read_text(encoding="utf-8")) for p in jsons}
    split = split_benefits(loaded.get("benefits.json"), dst)
    if split and isinstance(loaded.get("meta.json"), dict):
        loaded["meta.json"] = dict(loaded["meta.json"], split=split["map"])
        out += split["files"]
    skip = {"meta.json"} | ({"benefits.json", "announcements.json", "winscores.json"} if TOSS and split else set())   # 토스판: 나눈 혜택과 meta 만
    for name in [n for n in DATA_FILES if n in loaded and n not in skip] + (["meta.json"] if "meta.json" in loaded else []):   # meta 는 맨 마지막
        # 휴대폰 데이터를 아끼려고 줄바꿈·들여쓰기를 빼고 넣는다
        (dst / name).write_text(json.dumps(loaded[name], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        out.append("data/" + name)
    return out


def split_benefits(items, dst):
    """혜택을 region.sido 로 나눈다(없으면 '전국'). 파일 이름은 ASCII 번호, 이름표는 meta.split = {시도: 'b/N.json'}."""
    if not isinstance(items, list) or not items:
        return None
    groups = {}
    for b in items:
        r = b.get("region") if isinstance(b, dict) else None
        groups.setdefault((r.get("sido") if isinstance(r, dict) else None) or "전국", []).append(b)
    (dst / "b").mkdir(parents=True, exist_ok=True)
    names = ["전국"] + sorted(k for k in groups if k != "전국")
    m, files = {}, []
    for i, k in enumerate(n for n in names if n in groups):
        f = f"b/{i}.json"
        (dst / f).write_text(json.dumps(groups[k], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        m[k] = f
        files.append("data/" + f)
    return {"map": m, "files": files}


def toss_html(html, site):
    """토스판 index.html: 플랫폼 표시·자료 주소·SDK 연결을 넣고, 설치(PWA) 관련 줄은 뺀다."""
    base = (site["url"] + "/data/") if site.get("url") else "data/"
    origin = re.match(r"^https://[^/]+", site["url"]).group(0) if site.get("url") else ""
    html = html.replace("connect-src 'self'", "connect-src 'self'" + (" " + origin if origin else ""))
    html = re.sub(r'<link rel="(manifest|apple-touch-icon)"[^>]*>\n|<meta name="apple-mobile-web-app-[^>]*>\n|<meta property="og:[^>]*>\n', "", html)
    html = html.replace("청약 접수 일정·내 가점과 정부·지자체 혜택을", "정부·지자체 혜택과 할 일 날짜를")
    boot = "window.HK_PLATFORM=\"toss\";window.HK_DATA_BASE=" + json.dumps(base) + ";"
    bridge = BRIDGE.read_text(encoding="utf-8").replace("</script", "<\\/script")
    return html.replace("<script>window.HK_SITE=", "<script>" + boot + "</script>\n<script>\n" + bridge + "\n</script>\n<script>window.HK_SITE=", 1)


def site_info():
    """ui/site.json: 배포 주소·운영자·문의처. 비어 있으면 화면에 넣지 않는다."""
    p = UI / "site.json"
    d = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    out = {k: str(d.get(k) or "").strip() for k in ("url", "operator", "contact", "built")}   # built: 올린 날(출시하기가 적는다). 비면 오늘
    out["url"] = out["url"].rstrip("/")
    if out["url"] and not re.match(r"^https://[^\s\"'<>]+$", out["url"]):
        sys.exit("ui/site.json 의 url 은 https:// 로 시작해야 해요")
    if not WITH_DEMO:
        miss = [n for k, n in (("url", "배포 주소"), ("contact", "문의처")) if not out[k]]
        if miss:
            warnings.append("ui/site.json 에 비어 있는 칸: " + ", ".join(miss))
    return out


def law_info():
    """자동 법령 대조 결과(tools/law_watch.py). 화면에 넣을 것만: 마지막 대조 시각과 바뀐 조문."""
    try:
        d = json.loads((ROOT / "data" / "lawwatch.json").read_text(encoding="utf-8"))
        return {"checkedAt": d.get("checkedAt"), "changed": d.get("changed") or []}
    except (OSError, ValueError):
        return None


def hosting_files():
    """웹에 올릴 때 쓰는 파일: 보안 헤더(vercel.json), 없는 주소 안내(404), robots.txt, 공유 그림(og.png)."""
    common = [{"key": "X-Content-Type-Options", "value": "nosniff"}, {"key": "X-Frame-Options", "value": "DENY"},
              {"key": "Referrer-Policy", "value": "no-referrer"}, {"key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()"},
              {"key": "Content-Security-Policy", "value": "frame-ancestors 'none'"}]
    fresh = [{"key": "Cache-Control", "value": "public, max-age=0, must-revalidate"}]
    (OUT / "vercel.json").write_text(json.dumps({"headers": [{"source": "/(.*)", "headers": common}] +
        [{"source": s, "headers": fresh} for s in ("/", "/index.html", "/sw.js", "/data/(.*)")]}, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "robots.txt").write_text("User-agent: *\nAllow: /\n", encoding="utf-8")
    url = site_url()
    (OUT / "404.html").write_text(NOT_FOUND.replace('href="/"', f'href="{_html.escape(url, quote=True)}/"'), encoding="utf-8")
    if (ASSETS / "og.png").is_file() and not REDRAW:
        shutil.copy2(ASSETS / "og.png", OUT / "og.png")
        return
    try:
        from PIL import Image, ImageDraw, ImageFont
        bold = r"C:\Windows\Fonts\malgunbd.ttf"
        im = Image.new("RGB", (1200, 630), "#1D47B0")
        d = ImageDraw.Draw(im)
        d.ellipse([860, -220, 1440, 360], fill="#2A53B6")
        ic = Image.open(OUT / "icon-512.png").resize((132, 132), Image.LANCZOS)
        mask = Image.new("L", (132, 132), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, 131, 131], 30, fill=255)
        im.paste(ic, (90, 96), mask)
        d.text((90, 276), "놓치고 있는 지원이", font=ImageFont.truetype(bold, 74), fill="#F7F9FF")
        d.text((90, 368), "있을까요?", font=ImageFont.truetype(bold, 74), fill="#F7F9FF")
        d.text((90, 494), "혜택챙김 · 할 일과 기한을 챙겨 주는 무료 도구", font=ImageFont.truetype(bold, 34), fill="#D9E3FB")
        im.save(OUT / "og.png")
    except Exception as e:  # 공유 그림이 없어도 앱은 동작
        warnings.append(f"공유 그림을 만들지 못했어요: {e}")


NOT_FOUND = """<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>찾는 화면이 없어요 · 혜택챙김</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F3F4F6;color:#1F2328;font:1rem/1.6 -apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all}
main{padding:24px;text-align:center}h1{font-size:1.5rem;letter-spacing:-.02em;margin:0 0 8px}a{display:inline-block;margin-top:20px;padding:14px 22px;border-radius:12px;background:#2559D6;color:#F7F9FF;font-weight:700;text-decoration:none}</style></head>
<body><main><h1>찾는 화면이 없어요</h1><p>주소가 바뀌었거나 잘못 들어왔어요.</p><a href="/">처음 화면으로</a></main></body></html>
"""


def site_url():
    try:
        return str(json.loads((UI / "site.json").read_text(encoding="utf-8")).get("url") or "").strip().rstrip("/")
    except (OSError, ValueError):
        return ""


def icons():
    names = ["icon-192.png", "icon-512.png", "icon-maskable-512.png"]
    if all((ASSETS / n).is_file() for n in names) and not REDRAW:
        for n in names:
            shutil.copy2(ASSETS / n, OUT / n)
        return
    try:
        from PIL import Image, ImageDraw
    except Exception as e:  # 아이콘 없이도 앱은 동작
        warnings.append(f"아이콘 생성 실패: {e}")
        return
    for n, name, pad in ((192, "icon-192.png", 0), (512, "icon-512.png", 0), (512, "icon-maskable-512.png", 0.08)):
        S = n * 4  # 4배로 그려 줄여서 가장자리를 매끄럽게
        im = Image.new("RGB", (S, S), "#2559D6")
        d = ImageDraw.Draw(im)
        k = 1 - 2 * pad
        def P(x, y):
            return (S * (pad + x * k), S * (pad + y * k))
        d.polygon([P(.31, .2), P(.69, .2), P(.69, .8), P(.5, .655), P(.31, .8)], fill="#F7F9FF")
        d.line([P(.395, .43), P(.47, .505), P(.61, .355)], fill="#2559D6", width=int(S * .052 * k), joint="curve")
        for c in (P(.395, .43), P(.61, .355)):
            r = S * .026 * k
            d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill="#2559D6")
        im.resize((n, n), Image.LANCZOS).save(OUT / name)


SW = r"""/* 혜택챙김 서비스 워커: 앱 셸은 캐시 우선, 데이터(json)는 새것 먼저(오프라인·오류면 마지막 스냅샷) */
const V = 'hk-shell-__VER__', D = 'hk-data-v1';
const SHELL = __SHELL__, DATA = __DATA__;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL))
    .then(() => caches.open(D)).then(c => Promise.all(DATA.map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('hk-shell-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
function isData(u) { return /\.json$/.test(u.pathname) && /\/(__DIRS__)\//.test(u.pathname); }
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  if (isData(u)) {
    const key = u.origin + u.pathname;
    e.respondWith(caches.open(D).then(c => fetch(req, { cache: 'no-cache' })
      .then(r => { if (r.ok) { c.put(key, r.clone()); return r; } return c.match(key).then(hit => hit || r); })
      .catch(() => c.match(key).then(hit => hit || Promise.reject(new TypeError('offline'))))));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html', { ignoreSearch: true }).then(r => r || fetch(req)).catch(() => caches.match('./')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
"""

if __name__ == "__main__":
    build()
    if REDRAW:   # --redraw: 그림을 새로 그려 ui/assets 에 저장(색·문구를 바꿨을 때만)
        ASSETS.mkdir(exist_ok=True)
        for n in ("icon-192.png", "icon-512.png", "icon-maskable-512.png", "og.png"):
            shutil.copy2(OUT / n, ASSETS / n)
