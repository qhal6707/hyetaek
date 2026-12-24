"""청약 당첨 가점(15098905 getAptLttotPblancScore) 수집·정규화 → data/winscores.json.
결과 모양: [{houseManageNo, pblancNo, name, sido, rows:[{type, kind, min|null, avg|null, max|null}], raw: null}]
- 필드명은 공식 명세로 확인(mapping/winscore.json). 주택관리번호가 없거나 점수가 하나도 없는 행은 건너뛴다(못 맞추면 건너뜀).
- 앱은 이 파일이 있을 때만 '지난 공고 최저·평균 가점'을 사실로만 보여 준다(가능성 계산 없음).
사용: python tools/fetch_winscore.py [--max-pages N]   (원본은 tools/raw/winscore.json)
"""
from __future__ import annotations

import argparse
import re
import sys
from typing import Any

import hk_common as H

ID = "winscore"


def to_score(v: Any) -> float | int | None:
    """'65', '65.5', 65 → 숫자. '-', '', 음수, 숫자 아님 → None."""
    if v is None or isinstance(v, bool):
        return None
    s = str(v).replace(",", "").strip()
    if not re.fullmatch(r"\d+(\.\d+)?", s):
        return None
    n = float(s)
    return int(n) if n.is_integer() else n


def fetch(client: H.Client, max_pages: int, mapping: dict | None = None) -> dict:
    m = mapping or H.load_mapping(ID)
    return {"score": client.paged(m["endpoints"]["score"], ID, max_pages)}


def normalize(raw: dict, mapping: dict | None = None, announcements: list[dict] | None = None) -> list[dict]:
    """announcements(같은 실행의 청약 공고)를 주면 이름·시도가 비었을 때 주택관리번호로 채운다."""
    m = mapping or H.load_mapping(ID)
    f = m["fields"]
    by_house = {}
    for a in announcements or []:
        parts = str(a.get("id", "")).split(":")
        if len(parts) >= 2 and parts[1]:
            by_house.setdefault(parts[1], a)
    groups: dict[tuple[str, str], dict] = {}
    for r in raw.get("score") or []:
        hno = H.text_of(H.pick(r, f["houseNo"]))
        if not hno:
            continue
        pno = H.text_of(H.pick(r, f["pblancNo"])) or hno
        row = {"type": H.text_of(H.pick(r, f["type"])), "kind": H.text_of(H.pick(r, f["kind"])),
               "min": to_score(H.pick(r, f["min"])), "avg": to_score(H.pick(r, f["avg"])), "max": to_score(H.pick(r, f["max"]))}
        g = groups.setdefault((hno, pno), {"houseManageNo": hno, "pblancNo": pno, "name": "", "sido": "", "rows": [], "raw": None})
        g["name"] = g["name"] or H.text_of(H.pick(r, f["name"]))
        g["sido"] = g["sido"] or (H.normalize_sido(H.pick(r, f["sido"])) or H.text_of(H.pick(r, f["sido"])))
        # 최저·평균·최고가 모두 0 이면 그 구분에 가점 당첨자가 없었다는 뜻(실제 자료 2026-12-18: 6126/14829행, 대부분 기타지역).
        # '최저 0점'으로 보이면 오해라서 점수 없음으로 둔다.
        if row["min"] == 0 and row["avg"] == 0 and row["max"] == 0:
            continue
        if row["type"] and any(row[k] is not None for k in ("min", "avg", "max")) and row not in g["rows"]:
            g["rows"].append(row)
    out = []
    for key in sorted(groups):
        g = groups[key]
        if not g["rows"]:
            continue
        a = by_house.get(g["houseManageNo"])
        if a:
            g["name"] = g["name"] or a.get("name", "")
            g["sido"] = g["sido"] or a.get("sido", "")
        # 공고 목록을 받았는데도 이름을 못 채운 옛 공고는 화면에 쓸 수 없다(응답에 단지명·지역이 없음) → 뺀다.
        if announcements is not None and not g["name"]:
            continue
        out.append(g)
    return out


def collect(client: H.Client, max_pages: int, announcements: list[dict] | None = None, **_: object) -> list[dict]:
    return normalize(fetch(client, max_pages), announcements=announcements)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="청약 당첨 가점 수집")
    ap.add_argument("--max-pages", type=int, default=10)
    a = ap.parse_args(argv)
    try:
        raw = fetch(H.Client(), a.max_pages)
    except H.FetchError as e:
        print("실패:", H.mask(e), file=sys.stderr)
        return 1
    H.write_json_atomic(H.TOOLS / "raw" / f"{ID}.json", raw)
    print(f"{ID}: 행 {len(raw['score'])} → 공고 {len(normalize(raw))}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
