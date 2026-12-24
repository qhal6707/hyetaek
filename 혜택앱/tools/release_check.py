"""출시 전 점검: python tools/release_check.py
dist/ 가 정식 빌드인지, 시험도 모두 통과하는지, 자료·문의처·안내 확인일이 채워졌는지 한 번에 본다. 인터넷에 올리지는 않는다.
종료 코드: 0 = 올려도 됨, 1 = 막는 문제가 있음. '권장'은 막지 않는다."""
from __future__ import annotations

import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
BAD = ("fixtures", "[시험용]", "(시험용", "?demo", "pagead", "STUB")   # 맨 낱말 '시험용'은 실제 정부 자료에도 있다(연구시험용 등)
FILES = ["index.html", "sw.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "404.html", "robots.txt", "vercel.json"]


def check_dist(dist: Path, today: dt.date) -> list[tuple[str, str, str]]:
    """[(통과|막음|권장, 이름, 설명)]"""
    out = []

    def add(ok: bool, name: str, msg: str, hard: bool = True) -> None:
        out.append(("통과" if ok else "막음" if hard else "권장", name, "" if ok else msg))

    miss = [f for f in FILES if not (dist / f).is_file()]
    add(not miss, "필요한 파일", "없는 파일: " + ", ".join(miss) + " → python build.py")
    texts = {p.name: p.read_text(encoding="utf-8", errors="ignore") for p in dist.rglob("*") if p.is_file() and p.suffix in (".html", ".js", ".json", ".webmanifest")}
    hits = [f"{n}:{b}" for n, t in texts.items() for b in BAD if b in t]
    add(not hits, "시험용 자료 없음", "정식 빌드가 아니에요(" + ", ".join(hits[:4]) + ") → python build.py")
    html = texts.get("index.html", "")
    ext = sorted(set(re.findall(r'<(?:script|link|img)[^>]+(?:src|href)="(https?://[^"]+)"', html)) - set(re.findall(r'<link rel="canonical" href="([^"]+)"', html)))
    add(not ext, "바깥에서 불러오는 파일 없음", "바깥 주소: " + ", ".join(ext[:3]))
    m = re.search(r"window\.HK_SITE=(\{.*?\});</script>", html)
    site = json.loads(m.group(1)) if m else {}
    add(bool(site.get("contact")), "문의처", "ui/site.json 의 contact 가 비어 있어요(이용 안내 화면에 '준비 중'으로 나와요)", hard=False)
    add(bool(site.get("url")), "배포 주소", "ui/site.json 의 url 이 비어 있어요(링크를 공유할 때 미리보기 그림이 안 나와요)", hard=False)
    g = re.search(r'CHECKED = "(\d{4}-\d{2}-\d{2})"', html)
    age = (today - dt.date.fromisoformat(g.group(1))).days if g else None
    add(age is not None and age <= 180, "상황별 안내 확인일", f"확인한 지 {age}일 지났어요. core/guide_data.js 를 다시 확인하세요", hard=False)
    meta = dist / "data" / "meta.json"
    if not meta.is_file():
        add(False, "공공데이터 자료", "아직 없어요. 맞춤 혜택과 청약 공고가 '준비 중'으로 나와요 → 자료연결.cmd", hard=False)
    else:
        d = json.loads(meta.read_text(encoding="utf-8"))
        day = str(d.get("fetchedAt") or "")[:10]
        old = (today - dt.date.fromisoformat(day)).days if re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) else 999
        add(old <= 3, "자료 날짜", f"받은 지 {old}일 됐어요 → python tools/daily_update.py", hard=False)
        failed = [s.get("name", s.get("id")) for s in d.get("sources", []) if s.get("status") == "failed"]
        add(not failed, "자료 출처", "못 받은 출처: " + ", ".join(map(str, failed)), hard=False)
    return out


def run_tests() -> list[tuple[str, str, str]]:
    out = []
    for name, cmd in (("계산 시험", ["node", "core/run_all_tests.js"]), ("자료 시험", [sys.executable, "-m", "unittest", "discover", "-s", "tools", "-p", "test_*.py"])):
        try:
            r = subprocess.run(cmd, cwd=str(APP), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
            out.append(("통과", name, "") if r.returncode == 0 else ("막음", name, (r.stdout + r.stderr).strip().splitlines()[-1][:160]))
        except (OSError, subprocess.TimeoutExpired) as e:
            out.append(("막음", name, type(e).__name__))
    return out


def main() -> int:
    rows = check_dist(APP / "dist", dt.date.today()) + run_tests()
    for st, name, msg in rows:
        print(f"[{st}] {name}" + (f": {msg}" if msg else ""))
    hard = sum(1 for r in rows if r[0] == "막음")
    print("\n" + ("올려도 돼요." if not hard else f"먼저 고칠 것 {hard}개가 있어요.") + f" (권장 {sum(1 for r in rows if r[0] == '권장')}개)")
    return 1 if hard else 0


if __name__ == "__main__":
    sys.exit(main())
