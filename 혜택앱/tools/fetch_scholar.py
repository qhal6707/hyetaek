"""한국장학재단 학자금 지원 정보(15028252, 파일데이터 CSV) 정규화.
다운로드 주소를 포털 페이지에서 확인하지 못했으므로 기본은 --csv <경로>(직접 내려받은 파일)를 읽는다.
mapping/scholar.json 의 csv_url 을 채우면 그 주소에서 내려받는다(인증키 불필요한 파일데이터로 가정 — 미확인).
사용: python tools/fetch_scholar.py --csv 내려받은파일.csv
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import io
import sys
from pathlib import Path
from typing import Callable

import hk_common as H

ID = "scholar"


def decode(data: bytes, encodings: list[str]) -> str:
    for enc in encodings:
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    raise H.FetchError("장학 CSV 글자 인코딩을 알 수 없어요(utf-8/cp949 아님).")


def fetch(csv_path: str | Path | None = None, mapping: dict | None = None,
          opener: Callable[[str], bytes] | None = None) -> list[dict]:
    m = mapping or H.load_mapping(ID)
    if csv_path:
        data = Path(csv_path).read_bytes()
    elif m.get("csv_url"):
        if opener is None:
            import urllib.request
            opener = lambda u: urllib.request.urlopen(u, timeout=60).read()   # noqa: E731,S310
        try:
            data = opener(m["csv_url"])
        except Exception as e:   # 네트워크 오류 전부 → 마스킹된 FetchError
            raise H.FetchError(H.mask(f"장학 CSV 내려받기 실패: {type(e).__name__}"))
    else:
        raise H.SkipSource("장학 CSV 경로(--csv)나 mapping/scholar.json 의 csv_url 이 없어 건너뛰었어요.")
    text = decode(data, m.get("encodings", ["utf-8-sig", "cp949"]))
    if text.startswith("#"):   # 시험용 픽스처 첫 줄 표시(# "_TEST_ONLY": true) 는 건너뛴다
        text = text.split("\n", 1)[1] if "\n" in text else ""
    rows = []
    for r in csv.DictReader(io.StringIO(text)):
        row = {k.strip(): (v or "").strip() for k, v in r.items() if isinstance(k, str) and isinstance(v, (str, type(None)))}
        if any(row.values()):
            rows.append(row)
    return rows


def stable_id(agency: str, name: str) -> str:
    """CSV 의 '번호'는 판마다 바뀔 수 있어 기관명+상품명으로 고정 id 를 만든다."""
    return hashlib.sha1(f"{agency}|{name}".encode("utf-8")).hexdigest()[:12]


def normalize(rows: list[dict], mapping: dict | None = None, restrictions: dict | None = None) -> list[dict]:
    m = mapping or H.load_mapping(ID)
    rt = (restrictions or H.load_mapping("restrictions"))["keywords"]
    f = m["fields"]
    out = []
    for r in rows:
        name, agency = H.text_of(H.pick(r, f["name"])), H.text_of(H.pick(r, f["agency"]))
        if not name:
            continue
        criteria = "\n".join(H.text_of(r.get(c)) for c in f["criteria"] if H.text_of(r.get(c)) not in ("", "해당없음", "-"))
        region_txt = H.text_of(H.pick(r, m.get("region_field")))
        b = H.make_benefit(
            ID, stable_id(agency, name), name, agency,
            target=H.text_of(H.pick(r, f["target"])), criteria=criteria, content=H.text_of(H.pick(r, f["content"])),
            how="\n".join(H.text_of(r.get(c)) for c in f["how"] if H.text_of(r.get(c))),
            apply_url=H.pick(r, f["homepage"]), detail_url=H.pick(r, f["homepage"]), online=False,
            deadline=H.parse_deadline(None, H.pick(r, f["start"]), H.pick(r, f["end"])),
            restrictions_table=rt)
        if not b:
            continue
        if region_txt and region_txt not in ("해당없음", "-", "없음") and "지역" not in b["textRestrictions"]:
            b["textRestrictions"].append("지역")   # 거주 지역 조건은 글로만 있어 구조화하지 않는다
        out.append(b)
    return out


def collect(client: H.Client | None, max_pages: int, csv_path: str | None = None, **_: object) -> list[dict]:
    return normalize(fetch(csv_path))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="학자금 지원 정보 CSV 정규화")
    ap.add_argument("--csv", help="포털에서 내려받은 CSV 경로")
    a = ap.parse_args(argv)
    try:
        rows = fetch(a.csv)
    except (H.FetchError, H.SkipSource) as e:
        print("건너뜀/실패:", H.mask(e), file=sys.stderr)
        return 1
    print(f"{ID}: CSV {len(rows)}행 → 정규화 {len(normalize(rows))}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
