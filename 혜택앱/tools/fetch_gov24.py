"""행정안전부 대한민국 공공서비스(혜택) 정보(15113968) 수집·정규화.
serviceList · serviceDetail · supportConditions 세 목록을 서비스ID로 합친다.
사용: python tools/fetch_gov24.py [--max-pages N]   (원본은 tools/raw/gov24.json 에 저장)
"""
from __future__ import annotations

import argparse
import sys

import hk_common as H

ID = "gov24"


def unchanged_ids(rows: list[dict], previous: list[dict] | None, f: dict) -> set[str]:
    """이전 스냅샷과 수정일이 같은 서비스ID. 수정일을 모르면(둘 중 하나라도 없음) '바뀜'으로 본다(안전한 쪽)."""
    prev = {str(b.get("id", "")).split(":", 1)[-1]: b for b in (previous or []) if isinstance(b, dict) and b.get("source") == ID}
    out = set()
    for r in rows:
        sid = str(H.pick(r, f["id"]) or "")
        mod = H.parse_date(H.pick(r, f["modified"]))
        old = prev.get(sid)
        if sid and mod and old and old.get("modified") == mod and "원문" not in (old.get("textRestrictions") or []):
            out.add(sid)
    return out


def fetch(client: H.Client, max_pages: int, mapping: dict | None = None, previous: list[dict] | None = None,
          incremental: bool = False) -> dict:
    """incremental=True 이고 이전 스냅샷(previous)이 있으면:
    - 바뀐 항목이 없으면 상세·지원조건을 부르지 않는다(목록 페이지만).
    - 바뀐 항목 수 × 2 가 상세·조건 전체 페이지 호출 수보다 적고 매핑에 id_param 이 있으면 바뀐 항목만 하나씩 부른다.
    - 그 밖에는 예전처럼 전체를 페이지로 받는다.
    반환값 reuse = 이전 값을 그대로 쓸 서비스ID 목록, mode = full | skip | per-id"""
    m = mapping or H.load_mapping(ID)
    ep, f = m["endpoints"], m["fields"]
    rows = client.paged(ep["list"], ID, max_pages)
    same = unchanged_ids(rows, previous, f) if incremental else set()
    changed = [str(H.pick(r, f["id"])) for r in rows if H.pick(r, f["id"]) and str(H.pick(r, f["id"])) not in same]
    raw = {"list": rows, "detail": [], "conditions": [], "reuse": sorted(same), "mode": "full"}
    if incremental and not changed:
        raw["mode"] = "skip"
        return raw
    full_calls = 2 * max(1, min(max_pages, -(-len(rows) // max(1, int(ep["detail"].get("size", 500))))))
    if incremental and same and ep["detail"].get("id_param") and ep["conditions"].get("id_param") and 2 * len(changed) < full_calls:
        raw["mode"] = "per-id"
        for sid in changed:
            for k in ("detail", "conditions"):
                try:
                    raw[k].extend(client.paged(ep[k], ID, 1, {ep[k]["id_param"]: sid}))
                except H.FetchError:
                    pass   # 그 항목만 상세 없이(앱은 '원문 확인'으로 표시)
        return raw
    raw["detail"] = client.paged(ep["detail"], ID, max_pages)
    raw["conditions"] = client.paged(ep["conditions"], ID, max_pages)
    raw["reuse"] = []
    return raw


def _tags(cond: dict, cm: dict) -> dict:
    t = {"ageMin": None, "ageMax": None, "gender": None, "incomeBands": [], "household": [], "status": []}
    if not cond:
        return t
    genders = [g for code, g in cm.get("gender", {}).items() if H.yn(cond.get(code))]
    if len(genders) == 1:
        t["gender"] = genders[0]
    amin, amax = H.to_int(H.pick(cond, cm.get("ageMin"))), H.to_int(H.pick(cond, cm.get("ageMax")))
    t["ageMin"] = amin if amin and 0 < amin < 150 else None      # 0·빈값은 '제한 없음'으로 본다(추정)
    t["ageMax"] = amax if amax and 0 < amax < 120 else None      # 120세 이상은 사실상 제한 없음
    t["incomeBands"] = [b for code, b in cm.get("income", {}).items() if H.yn(cond.get(code))]
    if len(t["incomeBands"]) == len(cm.get("income", {})):
        t["incomeBands"] = []   # 모든 구간이 대상이면 소득 제한이 없는 것
    for key in ("household", "status"):
        vals: list[str] = []
        if any(H.yn(cond.get(c)) for c in cm.get("none", {}).get(key, [])):
            t[key] = vals       # '해당사항없음'이 켜져 있으면 그 묶음은 누구나
            continue
        for code, tags in cm.get(key, {}).items():
            if H.yn(cond.get(code)):
                vals.extend(x for x in tags if x not in vals)
        t[key] = vals
    return t


def _soft(cond: dict, cm: dict, t: dict) -> list[str]:
    """앱에 고를 칸이 없는 조건(북한이탈주민 등)만 걸려 있으면 '원문 확인' 안내로 남긴다(아무나 되는 것처럼 보이지 않게)."""
    out = []
    for key, codes in cm.get("soft", {}).items():
        if t.get(key) or any(H.yn(cond.get(c)) for c in cm.get("none", {}).get(key, [])):
            continue
        out.extend(name for code, name in codes.items() if H.yn(cond.get(code)) and name not in out)
    return out


def _audience(row: dict, cond: dict, m: dict) -> str:
    """'person' | 'business'(소상공인만) | 'org'(기업·시설·단체만). 모르면 person(빼지 않는다)."""
    text = H.text_of(H.pick(row, m["fields"].get("userType")))
    has = lambda key: any(w in text for w in m.get(key, []))
    if text:
        if has("personal_words"):
            return "person"
        if has("business_words"):
            return "business"
        return "org" if has("org_words") else "person"
    cm = m.get("conditions", {})
    personal = [c for k in ("gender", "income", "status", "household") for c in cm.get(k, {})] + [c for v in cm.get("none", {}).values() for c in v] \
        + [c for v in cm.get("soft", {}).values() for c in v]
    if cond and any(H.yn(cond.get(c)) for c in cm.get("org", [])) and not any(H.yn(cond.get(c)) for c in personal):
        return "org"
    return "person"


def normalize(raw: dict, mapping: dict | None = None, restrictions: dict | None = None) -> list[dict]:
    m = mapping or H.load_mapping(ID)
    rt = (restrictions or H.load_mapping("restrictions"))["keywords"]
    f = m["fields"]
    by_id = lambda rows: {str(H.pick(r, f["id"])): r for r in (rows or []) if H.pick(r, f["id"])}
    details, conds = by_id(raw.get("detail")), by_id(raw.get("conditions"))
    out, unresolved = [], []
    for row in raw.get("list") or []:
        sid = H.pick(row, f["id"])
        if not sid:
            continue
        cond = conds.get(str(sid), {})
        who = _audience(row, cond, m)
        if who == "org":
            continue
        d = details.get(str(sid), {})
        both = {**row, **{k: v for k, v in d.items() if v not in (None, "")}}   # 상세가 있으면 상세 값 우선
        agency = H.text_of(H.pick(both, f["agency"]))
        atype = H.text_of(H.pick(both, f["agencyType"]))
        is_local = any(w in atype for w in m.get("local_agency_types", [])) or (not atype and H.sido_of_agency(agency))
        sido = H.sido_of_local_agency(agency) if is_local else None
        apply_url = H.pick(both, f["applyUrl"])
        how = H.text_of(H.pick(both, f["how"]))
        tags = _tags(cond, m.get("conditions", {}))
        if who == "business" and not tags["status"]:
            tags["status"] = ["founder"]
        b = H.make_benefit(
            ID, sid, H.pick(both, f["name"]), agency,
            summary=H.text_of(H.pick(both, f["summary"])), target=H.text_of(H.pick(both, f["target"])),
            criteria=H.text_of(H.pick(both, f["criteria"])), content=H.text_of(H.pick(both, f["content"])), how=how,
            apply_url=apply_url, detail_url=H.pick(both, f["detailUrl"]), phone=H.pick(both, f["phone"]),
            online=bool(H.http_url(apply_url)) or "온라인" in how,
            deadline=H.parse_deadline(H.pick(both, f["deadline"])),
            sido=sido, sigungu=H.sigungu_of_agency(agency) if sido else None,
            tags=tags,
            restrictions_table=rt, modified=H.pick(both, f["modified"]),
            detail_missing=not d, docs=H.pick(both, f.get("docs")))
        if b:
            b["textRestrictions"].extend(x for x in _soft(cond, m.get("conditions", {}), tags) if x not in b["textRestrictions"])
            out.append(b)
            if is_local and not sido:
                unresolved.append(b)
    _fill_by_sigungu(out, unresolved)
    return out


def _fill_by_sigungu(out: list[dict], unresolved: list[dict]) -> None:
    """'안성시시설관리공단'·'용산구시설관리공단' 처럼 시군구 이름으로 시작하는 지역 기관의 시도를 채운다.
    같은 자료 안에서 시도가 확인된 시군구 이름 중, 한 시도에만 있는 이름일 때만(중구·북구처럼 여러 곳이면 비워 둔다)."""
    where: dict[str, set] = {}
    for b in out:
        r = b["region"]
        if r.get("sido") and r.get("sigungu"):
            where.setdefault(r["sigungu"].split(" ")[0], set()).add(r["sido"])
    keys: dict[str, str] = {}   # 찾을 앞부분 → 시군구 이름. '시흥도시공사'처럼 시·군·구 글자 없이 붙은 이름도 찾는다
    for k, v in where.items():
        if len(v) != 1:
            continue
        keys[k] = k
        stem = k[:-1]
        if len(stem) >= 2 and stem not in H._ALIAS and stem not in keys:   # '광주'처럼 시도 이름과 겹치면 쓰지 않음
            keys[stem] = k
    stems = [k[:-1] for k, v in where.items() if len(v) > 1]   # 여러 시도에 있는 이름의 줄임은 모호하므로 뺀다
    for s in stems:
        if keys.get(s) and keys[s] != s:
            keys.pop(s, None)
    order = sorted(keys, key=len, reverse=True)
    for b in unresolved:
        name = H._CORP_PREFIX.sub("", (b.get("agency") or "").strip())
        hit = next((k for k in order if name.startswith(k)), None)
        if hit:
            sgg = keys[hit]
            b["region"] = {"sido": next(iter(where[sgg])), "sigungu": sgg}


def collect(client: H.Client, max_pages: int, previous: list[dict] | None = None, incremental: bool = False, **_: object) -> list[dict]:
    raw = fetch(client, max_pages, previous=previous, incremental=incremental)
    return H.merge_reuse(normalize(raw), previous, raw.get("reuse", []), ID)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="공공서비스(혜택) 정보 수집")
    ap.add_argument("--max-pages", type=int, default=30)
    a = ap.parse_args(argv)
    try:
        raw = fetch(H.Client(), a.max_pages)
    except H.FetchError as e:
        print("실패:", H.mask(e), file=sys.stderr)
        return 1
    H.write_json_atomic(H.TOOLS / "raw" / f"{ID}.json", raw)
    print(f"{ID}: 목록 {len(raw['list'])} · 상세 {len(raw['detail'])} · 조건 {len(raw['conditions'])} → 정규화 {len(normalize(raw))}건")
    return 0


if __name__ == "__main__":
    sys.exit(main())
