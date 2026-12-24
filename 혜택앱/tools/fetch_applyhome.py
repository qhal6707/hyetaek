"""한국부동산원 청약홈 분양정보(15098547) 수집·정규화 → Announcement[].
getAPTLttotPblancDetail(공고 목록, 최근 since_days 일 공고부터)을 받고, 접수가 안 끝난 공고만
getAPTLttotPblancMdl(주택형별 세대수·분양최고금액)을 더 받는다.
무순위·잔여세대(getRemndrLttotPblancDetail)와 임의공급(getOPTLttotPblancDetail)도 받는다(둘은 실패해도 나머지는 만든다).
사용: python tools/fetch_applyhome.py [--max-pages N]   (원본은 tools/raw/applyhome.json)
"""
from __future__ import annotations

import argparse
import datetime as _dt
import re
import sys

import hk_common as H

ID = "applyhome"
EXTRA = {"remainder": "remainder", "optional": "optional"}   # 엔드포인트 이름 → 공고 종류(type)
PERIODS = ["general", "special", "rank1Area", "rank1Gg", "rank1Etc", "rank2Area", "rank2Gg", "rank2Etc"]


def fetch(client: H.Client, max_pages: int, mapping: dict | None = None, model_limit: int = 60) -> dict:
    m = mapping or H.load_mapping(ID)
    f, ep = m["fields"], m["endpoints"]

    def since(e: dict) -> dict:
        if not e.get("since_param"):
            return {}
        day = _dt.date.fromisoformat(client.today) - _dt.timedelta(days=int(e.get("since_days", 60)))
        return {e["since_param"]: day.isoformat()}
    rows = client.paged(ep["detail"], ID, max_pages, since(ep["detail"]))
    others: dict = {}
    for name in EXTRA:
        if name in ep:
            try:
                others[name] = client.paged(ep[name], ID, max_pages, since(ep[name]))
            except H.FetchError:
                others[name] = []   # 무순위·임의공급은 덤이라 실패해도 본 공고는 살린다
    models: dict = {}
    for r in rows:
        if len(models) >= model_limit:
            break
        hno = H.pick(r, f["houseNo"])
        if hno and str(hno) not in models and (H.to_int(H.pick(r, f["households"])) is None or _open(r, f, client.today)):
            try:
                models[str(hno)] = client.paged(ep["models"], ID, 2, {ep["models"]["id_param"]: hno})
            except H.FetchError:
                models[str(hno)] = []
    return {"detail": rows, "models": models, **others}


def _open(r: dict, f: dict, today: str) -> bool:
    """아직 접수가 안 끝난 공고(마지막 날짜를 모르면 열린 것으로 본다)"""
    ends = [H.parse_period(H.pick(r, f[p][0]), H.pick(r, f[p][1])) for p in PERIODS if p in f]
    days = [x["end"] or x["start"] for x in ends if x["end"] or x["start"]]
    return not days or max(days) >= today


def _month(v) -> str | None:
    m = re.fullmatch(r"(20\d{2})[-./]?(0[1-9]|1[0-2])", H.text_of(v))
    return f"{m.group(1)}-{m.group(2)}" if m else None


def _types(rows: list[dict], f: dict) -> list[dict]:
    """주택형별 [{ty, general, special, price(만원)|null}]. 이름이 없는 줄은 건너뛴다."""
    out = []
    for x in rows or []:
        ty = H.text_of(H.pick(x, f.get("modelType")))
        if ty:
            out.append({"ty": ty, "general": H.to_int(H.pick(x, f["modelHouseholds"])), "special": H.to_int(H.pick(x, f.get("modelSpecial"))),
                        "price": H.to_int(H.pick(x, f.get("modelPrice")))})
    return out


def _kind(name: str, words: dict) -> str:
    for k in ("private", "public"):
        if any(w in name for w in words.get(k, [])):
            return k
    return "unknown"


def normalize(raw: dict, mapping: dict | None = None) -> list[dict]:
    m = mapping or H.load_mapping(ID)
    f = m["fields"]
    out, seen = [], set()
    rows = [("apt", r) for r in raw.get("detail") or []]
    for name, kind in EXTRA.items():
        rows += [(kind, r) for r in raw.get(name) or []]
    for typ, r in rows:
        hno, pno, name = H.pick(r, f["houseNo"]), H.pick(r, f["pblancNo"]), H.text_of(H.pick(r, f["name"]))
        if not hno or not name:
            continue
        aid = f"applyhome:{hno}:{pno or hno}"
        if aid in seen:
            continue
        seen.add(aid)
        address = H.text_of(H.pick(r, f["address"]))
        sido = H.normalize_sido(H.pick(r, f["sido"])) or H.normalize_sido(address)
        households = H.to_int(H.pick(r, f["households"]))
        if households is None and raw.get("models", {}).get(str(hno)):
            nums = [n for x in raw["models"][str(hno)] for n in (H.to_int(H.pick(x, f["modelHouseholds"])), H.to_int(H.pick(x, f.get("modelSpecial"))))]
            households = sum(n for n in nums if n) or None
        a = {
            "id": aid, "name": name, "sido": sido or H.text_of(H.pick(r, f["sido"])), "address": address,
            "households": households, "noticeDate": H.parse_date(H.pick(r, f["noticeDate"])),
            "winnerDate": H.parse_date(H.pick(r, f["winnerDate"])), "homepage": H.http_url(H.pick(r, f["homepage"])),
            "noticeUrl": H.http_url(H.pick(r, f.get("noticeUrl", []))),
            "type": typ, "moveIn": _month(H.pick(r, f.get("moveIn"))), "phone": H.text_of(H.pick(r, f.get("phone"))) or None,
            "developer": H.text_of(H.pick(r, f.get("developer"))) or None, "builder": H.text_of(H.pick(r, f.get("builder"))) or None,
            "types": _types((raw.get("models") or {}).get(str(hno)) if typ == "apt" else [], f),
        }
        if "contract" in f:
            a["contract"] = H.parse_period(H.pick(r, f["contract"][0]), H.pick(r, f["contract"][1]))
        for p in PERIODS:
            if p not in f:
                continue
            start_keys, end_keys = f[p]
            if p == "general" and typ == "apt":   # 일반 공고는 1·2순위 날짜를 쓴다
                a[p] = {"start": None, "end": None}
                continue
            a[p] = H.parse_period(H.pick(r, start_keys), H.pick(r, end_keys))
        a["flags"] = {k: H.yn(H.pick(r, f[k])) for k in ("speculative", "adjust", "priceCap", "publicLand")}
        a["kind"] = _kind(H.text_of(H.pick(r, f["kindName"])), m.get("kind_words", {}))
        out.append(a)
    return out


def collect(client: H.Client, max_pages: int, **_: object) -> list[dict]:
    return normalize(fetch(client, max_pages))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="청약홈 분양정보 수집")
    ap.add_argument("--max-pages", type=int, default=10)
    a = ap.parse_args(argv)
    try:
        raw = fetch(H.Client(), a.max_pages)
    except H.FetchError as e:
        print("실패:", H.mask(e), file=sys.stderr)
        return 1
    H.write_json_atomic(H.TOOLS / "raw" / f"{ID}.json", raw)
    print(f"{ID}: 공고 {len(raw['detail'])} → 정규화 {len(normalize(raw))}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
