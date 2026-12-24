"""중앙부처 복지서비스(15090532) 수집·정규화.
사용: python tools/fetch_welfare_central.py [--max-pages N] [--detail-limit N]   (원본은 tools/raw/welfare_central.json)
"""
from __future__ import annotations

import argparse
import sys

import hk_common as H
import welfare

ID = "welfare_central"


def fetch(client: H.Client, max_pages: int, detail_limit: int | None = None, **kw) -> dict:
    return welfare.fetch(ID, client, max_pages, detail_limit=detail_limit, **kw)


def normalize(raw: dict, mapping: dict | None = None, restrictions: dict | None = None) -> list[dict]:
    return welfare.normalize(ID, raw, mapping, restrictions)


def collect(client: H.Client, max_pages: int, detail_limit: int | None = None, previous: list[dict] | None = None,
            incremental: bool = False, **_: object) -> list[dict]:
    raw = fetch(client, max_pages, detail_limit, previous=previous, incremental=incremental)
    return H.merge_reuse(normalize(raw), previous, raw.get("reuse", []), ID)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="중앙부처 복지서비스 수집")
    ap.add_argument("--max-pages", type=int, default=10)
    ap.add_argument("--detail-limit", type=int, default=None)
    a = ap.parse_args(argv)
    try:
        raw = fetch(H.Client(), a.max_pages, a.detail_limit)
    except H.FetchError as e:
        print("실패:", H.mask(e), file=sys.stderr)
        return 1
    H.write_json_atomic(H.TOOLS / "raw" / f"{ID}.json", raw)
    print(f"{ID}: 목록 {len(raw['list'])} · 상세 {len(raw['detail'])}(새 호출 {raw['detailCalls']}) → 정규화 {len(normalize(raw))}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
