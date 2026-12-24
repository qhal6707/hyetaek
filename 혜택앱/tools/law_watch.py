"""법 개정 감지: 앱이 근거로 드는 조문을 국가법령정보센터의 현행 원문과 대조한다.

- 대상: core/guide_data.js 의 근거("주민등록법 제16조·제40조" 꼴)와 아래 EXTRA(청약 규칙).
- 기준: tools/law_baseline.json = 사람이 내용을 확인한 때의 조문 지문(공백을 뺀 글자의 해시). 원문은 저장하지 않는다.
- 결과: data/lawwatch.json {checkedAt, changed:[{law, articles, ef}], failed:[...]}. 바뀐 조문을 근거로 쓰는 할 일에는 앱이
  '바뀌었을 수 있어요'를 붙인다. 내용은 자동으로 고치지 않는다(기한·금액이 틀리면 쓰는 사람이 손해를 본다).
- 시행일이 기준과 같으면 본문은 받지 않는다. 3일에 한 번, 법마다 1초씩 쉬며 1~2번만 부른다.
사용: python tools/law_watch.py [--force] · 내용을 고친 뒤 기준 새로 잡기: --accept "주민등록법" 또는 --accept-all"""
from __future__ import annotations

import argparse
import datetime as _dt
import hashlib
import html
import json
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Callable

import hk_common as H

BASE = H.TOOLS / "law_baseline.json"
EVERY_DAYS = 3
EXTRA = {"주택공급에 관한 규칙": ["제2조", "제28조", "제54조", "제57조", "제58조"]}
ART = r"제\d+조(?:의\d+)?"
REF_RE = re.compile(rf"^(.*?(?:법률|시행령|시행규칙|규칙|법)) ({ART}(?:·{ART})*)$")
HEAD_RE = re.compile(rf"(?m)^[ \t]*({ART})[ \t]*\(")


def guide_info(app: Path = H.APP) -> dict:
    r = subprocess.run(["node", str(app / "tools" / "guide_info.js")], capture_output=True, text=True, encoding="utf-8", timeout=60)
    if r.returncode:
        raise RuntimeError("guide_info.js 실패: " + (r.stderr.strip().splitlines() or ["?"])[-1][:160])
    return json.loads(r.stdout)


def refs(sources: list[str]) -> dict[str, list[str]]:
    """근거 이름들 → {법 이름: [조문]}. 법이 아닌 근거(기관 안내)는 건너뛴다."""
    out: dict[str, list[str]] = {k: list(v) for k, v in EXTRA.items()}
    for name in sources:
        for part in name.split(" · "):
            m = REF_RE.match(part.strip())
            if m:
                cur = out.setdefault(m.group(1), [])
                cur.extend(a for a in m.group(2).split("·") if a not in cur)
    return out


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; hk-law-watch/1)", "Accept-Language": "ko"})
    with urllib.request.urlopen(req, timeout=40) as r:   # noqa: S310 (고정된 공공 사이트 주소)
        return r.read().decode("utf-8", "replace")


def to_text(t: str) -> str:
    t = re.sub(r"(?is)<(script|style|head).*?</\1>", " ", t)
    t = re.sub(r"(?i)<(br|/p|/tr|/li|/h\d|/div|/dd|/dt)[^>]*>", "\n", t)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t\xa0]+", " ", t))


def current(law: str, fetch: Callable[[str], str] = get) -> tuple[str, str]:
    """(법령일련번호, 시행일 YYYYMMDD). 지금 시행 중인 판."""
    page = fetch("https://www.law.go.kr/" + urllib.parse.quote("법령") + "/" + urllib.parse.quote(law.replace(" ", "")))
    m = re.search(r'(?:name|id)="lsiSeq"[^>]*value="(\d+)"', page)
    d = re.search(r"\[\s*시행\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.", to_text(page))
    if not m or not d:
        raise ValueError("현행 판을 찾지 못했어요")
    return m.group(1), "%04d%02d%02d" % tuple(int(x) for x in d.groups())


def body(seq: str, ef: str, fetch: Callable[[str], str] = get) -> str:
    t = to_text(fetch(f"https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq={seq}&efYd={ef}&ancYnChk=0"))
    if len(t) < 1500 or not HEAD_RE.search(t):
        raise ValueError("본문을 읽지 못했어요")
    return t


def article(text: str, art: str) -> str | None:
    """본문에서 조문 하나(제목 줄부터 다음 조문 앞까지). 부칙보다 본문이 먼저 나오므로 처음 것을 쓴다."""
    heads = list(HEAD_RE.finditer(text))
    for i, m in enumerate(heads):
        if m.group(1) == art:
            return text[m.start():heads[i + 1].start() if i + 1 < len(heads) else len(text)]
    return None


def digest(text: str | None) -> str:
    return "없음" if text is None else hashlib.sha256(re.sub(r"\s+", "", text).encode("utf-8")).hexdigest()[:16]


def snapshot(law: str, arts: list[str], fetch: Callable[[str], str] = get) -> dict:
    seq, ef = current(law, fetch)
    t = body(seq, ef, fetch)
    return {"seq": seq, "ef": ef, "articles": {a: digest(article(t, a)) for a in arts}}


def watch(targets: dict[str, list[str]], base: dict, now_iso: str, fetch: Callable[[str], str] = get,
          sleep: Callable[[float], None] = time.sleep, seen: dict | None = None) -> tuple[dict, dict]:
    """(결과, 법마다 마지막으로 본 판). seen 에 같은 판이 있으면 본문을 다시 받지 않는다."""
    changed, failed, nxt = [], [], {}
    for law, arts in targets.items():
        ref = (base.get("laws") or {}).get(law)
        try:
            if not ref or any(a not in ref["articles"] for a in arts):
                raise ValueError("기준이 없어요(--accept 로 잡으세요)")
            seq, ef = current(law, fetch)
            if (seq, ef) == (ref["seq"], ref["ef"]):
                now = ref
            elif (seen or {}).get(law, {}).get("seq") == seq and seen[law].get("ef") == ef and all(a in seen[law]["articles"] for a in arts):
                now = seen[law]
            else:
                sleep(1)
                t = body(seq, ef, fetch)
                now = {"seq": seq, "ef": ef, "articles": {a: digest(article(t, a)) for a in arts}}
            nxt[law] = now
            diff = [a for a in arts if now["articles"][a] != ref["articles"][a]]
            if diff:
                changed.append({"law": law, "articles": diff, "ef": f"{ef[:4]}-{ef[4:6]}-{ef[6:]}"})
        except Exception as e:   # noqa: BLE001 — 하나가 안 열려도 나머지는 본다
            failed.append({"law": law, "error": f"{type(e).__name__}: {e}"[:160]})
            if (seen or {}).get(law):
                nxt[law] = seen[law]
                old = [a for a in arts if a in seen[law]["articles"] and ref and seen[law]["articles"][a] != ref["articles"].get(a)]
                if old:   # 지난번에 바뀐 것을 이미 알았다면 잠깐 안 열린다고 표시를 지우지 않는다
                    s = seen[law]["ef"]
                    changed.append({"law": law, "articles": old, "ef": f"{s[:4]}-{s[4:6]}-{s[6:]}"})
        sleep(1)
    return {"schema": 1, "checkedAt": now_iso, "total": len(targets), "changed": changed, "failed": failed}, nxt


def due(prev: dict | None, today: str) -> bool:
    day = str((prev or {}).get("checkedAt") or "")[:10]
    try:
        return (_dt.date.fromisoformat(today) - _dt.date.fromisoformat(day)).days >= EVERY_DAYS
    except ValueError:
        return True


def run(out: Path, force: bool = False, fetch: Callable[[str], str] = get, sleep: Callable[[float], None] = time.sleep, log=print) -> dict:
    """필요할 때만 대조하고 결과를 out/lawwatch.json 에 쓴다. 절반 넘게 안 열리면 대조한 것으로 치지 않는다(확인일을 바꾸지 않음)."""
    prev = H.read_json(out / "lawwatch.json", {}) or {}
    now = H.now_kst().isoformat()
    if not force and not due(prev, now[:10]):
        log(f"법령 대조: {prev['checkedAt'][:10]}에 했어요. 다음 차례에 해요")
        return prev
    seen = H.read_json(out / "_laws.json", {}) or {}
    res, nxt = watch(refs(guide_info()["sources"]), H.read_json(BASE, {}) or {}, now, fetch, sleep, seen)
    if len(res["failed"]) * 2 > res["total"]:
        res["checkedAt"], res["misses"] = prev.get("checkedAt"), int(prev.get("misses", 0)) + 1
        res["changed"] = res["changed"] or prev.get("changed", [])
    H.write_json_atomic(out / "lawwatch.json", res)
    H.write_json_atomic(out / "_laws.json", nxt)
    log(f"법령 대조: {res['total']}개 중 바뀐 법 {len(res['changed'])}개, 못 연 법 {len(res['failed'])}개")
    for c in res["changed"]:
        log(f"  바뀜: {c['law']} {'·'.join(c['articles'])} (시행 {c['ef']})")
    for f in res["failed"]:
        log(f"  못 봄: {f['law']} ({f['error']})")
    return res


def accept(names: list[str] | None, fetch: Callable[[str], str] = get) -> int:
    """사람이 내용을 확인하고 고친 뒤, 지금 조문을 새 기준으로 저장한다."""
    targets = refs(guide_info()["sources"])
    base = H.read_json(BASE, {}) or {"laws": {}}
    bad = 0
    for law, arts in targets.items():
        if names is not None and law not in names:
            continue
        try:
            s = snapshot(law, arts, fetch)
            miss = [a for a, d in s["articles"].items() if d == "없음"]
            print(f"{'[확인] 조문 없음 ' + '·'.join(miss) if miss else '기준 저장'}: {law} {'·'.join(arts)} (시행 {s['ef']})")
            bad += bool(miss)
            if not miss:
                base["laws"][law] = s
        except Exception as e:   # noqa: BLE001
            print(f"[실패] {law}: {type(e).__name__}: {e}")
            bad += 1
        time.sleep(1)
    base["laws"] = {k: v for k, v in sorted(base["laws"].items()) if k in targets}
    base["checked"] = H.now_kst().date().isoformat()
    H.write_json_atomic(BASE, base)
    return 1 if bad else 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="앱이 근거로 드는 법 조문이 바뀌었는지 본다")
    ap.add_argument("--out", default=str(H.APP / "data"))
    ap.add_argument("--force", action="store_true", help="3일이 안 됐어도 지금 대조")
    ap.add_argument("--accept", action="append", help="이 법의 지금 조문을 새 기준으로 저장")
    ap.add_argument("--accept-all", action="store_true")
    a = ap.parse_args(argv)
    if a.accept or a.accept_all:
        return accept(None if a.accept_all else a.accept)
    run(Path(a.out), a.force)
    return 0


if __name__ == "__main__":
    sys.exit(main())
