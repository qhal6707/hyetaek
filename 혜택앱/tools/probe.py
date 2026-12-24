"""첫 실제 호출에서 원본 응답의 필드명 목록과 값 예시(최대 3건)를 보여 준다 — 매핑(tools/mapping/*.json) 확인용.
인증키 값은 절대 출력하지 않는다.
사용:
  python tools/probe.py gov24-list            (실제 호출 1회, 3건만 요청)
  python tools/probe.py applyhome --save      (원본을 tools/raw/probe-applyhome.json 으로 저장)
  python tools/probe.py any --file 응답.json  (저장해 둔 응답 파일을 분석, 호출 없음)
서비스: gov24-list, gov24-detail, gov24-cond, welfare-central, welfare-central-detail, welfare-local, welfare-local-detail,
        applyhome, applyhome-mdl, winscore, scholar(--file 로 CSV)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import hk_common as H

SERVICES = {
    "gov24-list": ("gov24", "list"), "gov24-detail": ("gov24", "detail"), "gov24-cond": ("gov24", "conditions"),
    "welfare-central": ("welfare_central", "list"), "welfare-central-detail": ("welfare_central", "detail"),
    "welfare-local": ("welfare_local", "list"), "welfare-local-detail": ("welfare_local", "detail"),
    "applyhome": ("applyhome", "detail"), "applyhome-mdl": ("applyhome", "models"),
    "winscore": ("winscore", "score"),
}


def summarize(items: list[dict], samples: int = 3, width: int = 60) -> list[str]:
    """필드명(처음 나온 순서)과 값 예시. 긴 값은 자른다."""
    order: list[str] = []
    for it in items:
        for k in it:
            if k not in order:
                order.append(k)
    lines = [f"필드 {len(order)}개 · 항목 {len(items)}건"]
    for k in order:
        vals = []
        for it in items[:samples]:
            v = H.text_of(it.get(k)).replace("\n", " ")
            vals.append((v[:width] + "…") if len(v) > width else v)
        lines.append(f"  {k}: " + " | ".join(repr(v) for v in vals))
    return lines


def items_from_file(path: Path, item_keys: list[str]) -> list[dict]:
    data = path.read_bytes()
    if path.suffix.lower() == ".csv":
        import fetch_scholar
        return fetch_scholar.fetch(path)
    payload = H.parse_payload(data)
    items, _ = H.extract_items(payload, item_keys + ["data", "item", "servList", "wantedDtl"])
    if not items and isinstance(payload, dict):
        items = [payload]
    if not items and not isinstance(payload, (dict, list)):
        items = [H._el_dict(payload)]
    return items


def main(argv: list[str] | None = None, client: H.Client | None = None, out=sys.stdout) -> int:
    ap = argparse.ArgumentParser(description="API 응답 필드 확인")
    ap.add_argument("service", help=", ".join(list(SERVICES) + ["scholar", "any"]))
    ap.add_argument("--file", help="저장해 둔 응답(JSON/XML/CSV)을 분석")
    ap.add_argument("--id", help="상세 API 에 넣을 servId / 주택관리번호")
    ap.add_argument("--save", action="store_true", help="원본 응답을 tools/raw/probe-<서비스>.json 으로 저장")
    a = ap.parse_args(argv)
    try:
        if a.file:
            keys = []
            if a.service in SERVICES:
                sid, epk = SERVICES[a.service]
                keys = H.load_mapping(sid)["endpoints"][epk].get("item_keys", [])
            items = items_from_file(Path(a.file), keys)
        elif a.service in SERVICES:
            sid, epk = SERVICES[a.service]
            ep = H.load_mapping(sid)["endpoints"][epk]
            c = client or H.Client()
            params = dict(ep.get("params") or {})
            if ep.get("page_param"):
                params[ep["page_param"]] = 1
                params[ep.get("size_param", "perPage")] = 3
            if ep.get("id_param"):
                if not a.id:
                    print("이 서비스는 --id 가 필요해요(목록 probe 로 id 를 먼저 보세요).", file=out)
                    return 1
                params[ep["id_param"]] = a.id
            body = c.get(ep["url"], params, sid)
            payload = H.parse_payload(body, ep.get("format", "auto"))
            H.check_api_error(payload)
            items, total = H.extract_items(payload, ep.get("item_keys", ["data", "item"]))
            if not items and not isinstance(payload, (dict, list)):
                items = [H._el_dict(payload)]
            if a.save:
                p = H.TOOLS / "raw" / f"probe-{a.service}.{'json' if body.lstrip()[:1] in (b'{', b'[') else 'xml'}"
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(body)
                print(f"원본 저장: {p}", file=out)
            print(f"전체 건수(응답 기준): {total}", file=out)
        else:
            print("알 수 없는 서비스예요: " + a.service, file=out)
            return 1
    except (H.FetchError, H.SkipSource, ValueError, OSError) as e:
        print("실패: " + H.mask(e), file=out)
        return 1
    for line in summarize(items):
        print(H.mask(line), file=out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
