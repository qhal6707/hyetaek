"""한국사회보장정보원 복지서비스(중앙부처 15090532 · 지자체 15108347) 공통 수집·정규화.
목록은 페이지로 받고, 상세(지원대상·선정기준 원문)는 항목마다 1회 호출이라 하루 호출 한도를 아끼려고
- 수정일이 같으면 tools/cache/<출처>_detail.json 에 저장해 둔 상세를 다시 쓰고
- 새로 부르는 상세는 detail_limit(기본 200)건까지만 부른다. 못 받은 항목은 '자세한 조건은 원문에서 확인'으로 표시된다.
"""
from __future__ import annotations

import re
from pathlib import Path

import hk_common as H


def fetch(source_id: str, client: H.Client, max_pages: int, mapping: dict | None = None,
          detail_limit: int | None = None, cache_dir: Path | None = None, previous: list[dict] | None = None,
          incremental: bool = False) -> dict:
    m = mapping or H.load_mapping(source_id)
    f, ep = m["fields"], m["endpoints"]
    rows = client.paged(ep["list"], source_id, max_pages)
    limit = m.get("detail_limit", 200) if detail_limit is None else detail_limit
    cache_path = (cache_dir or H.TOOLS / "cache") / f"{source_id}_detail.json"
    cache = H.read_json(cache_path, {}) or {}
    details: dict = {}
    reuse: list[str] = []
    prev = {str(b.get("id", "")).split(":", 1)[-1]: b for b in (previous or []) if isinstance(b, dict) and b.get("source") == source_id} if incremental else {}
    called = 0
    errors = 0
    for r in rows:
        sid = str(H.pick(r, f["id"]) or "")
        if not sid:
            continue
        mod = str(H.pick(r, f.get("modified")) or "")
        hit = cache.get(sid)
        if hit and hit.get("modified") == mod and isinstance(hit.get("detail"), dict):
            details[sid] = hit["detail"]
            continue
        old = prev.get(sid)   # --incremental: 캐시 파일이 없어도(새 실행 환경) 이전 스냅샷의 수정일이 같으면 상세를 다시 부르지 않는다
        if old and H.parse_date(mod) and old.get("modified") == H.parse_date(mod) and "원문" not in (old.get("textRestrictions") or []):
            reuse.append(sid)
            continue
        if called >= limit:
            continue
        called += 1
        try:
            params = dict(ep["detail"].get("params") or {})
            params[ep["detail"].get("id_param", "servId")] = sid
            payload = client.get_payload(ep["detail"]["url"], params, source_id, ep["detail"].get("format", "auto"))
            items, _ = H.extract_items(payload, ep["detail"].get("item_keys", ["item"]))
            det = items[0] if items else (H._el_dict(payload) if not isinstance(payload, (dict, list)) else payload)
            if isinstance(det, dict):
                details[sid] = det
                cache[sid] = {"modified": mod, "detail": det}
        except H.FetchError:
            errors += 1   # 상세 하나 실패는 그 항목만 '원문 확인'으로 남긴다
            if errors >= 5:
                break     # 계속 실패하면 한도·장애로 보고 그만 부른다
    try:
        H.write_json_atomic(cache_path, cache)
    except OSError:
        pass
    return {"list": rows, "detail": details, "detailCalls": called, "detailErrors": errors, "reuse": reuse}


PHONE_RE = re.compile(r"(?<![\d-])(?:0\d{1,2}[-) ]?\d{3,4}-\d{4}|1\d{3}-\d{4}|1\d{2}(?!\d))(?![\d-])")


def phone_of(v) -> str | None:
    """문의처 묶음(이름·전화가 섞인 목록)에서 전화번호만 최대 2개. 전화 모양이 없으면 None(조회수 같은 숫자를 전화로 보이지 않게)."""
    found: list[str] = []
    for x in PHONE_RE.findall(H.text_of(v)):
        if x not in found:
            found.append(x)
    return ", ".join(found[:2]) or None


def names_of(v) -> str:
    """서식 목록에서 이름만. 주소(http)와 코드는 뺀다."""
    rows = v if isinstance(v, list) else [v] if v else []
    out: list[str] = []
    for r in rows:
        vals = [H.text_of(x) for x in r.values()] if isinstance(r, dict) else [H.text_of(r)]
        for x in vals:
            if x and not x.lower().startswith("http") and re.search(r"[가-힣]{2}", x) and x not in out:
                out.append(x)
    return "\n".join(out)


def _cat_tags(row: dict, m: dict) -> dict:
    t = {"household": [], "status": []}
    if not m.get("hard_tags_from_categories"):
        return t
    cats = H.text_of(H.pick(row, m["fields"].get("categories")))
    names = [c.strip() for c in cats.replace("|", ",").split(",") if c.strip()]
    for key in ("household", "status"):
        for nm in names:
            for tag in m.get("categories", {}).get(key, {}).get(nm, []):
                if tag not in t[key]:
                    t[key].append(tag)
    return t


def normalize(source_id: str, raw: dict, mapping: dict | None = None, restrictions: dict | None = None) -> list[dict]:
    m = mapping or H.load_mapping(source_id)
    rt = (restrictions or H.load_mapping("restrictions"))["keywords"]
    f = m["fields"]
    out = []
    for row in raw.get("list") or []:
        sid = str(H.pick(row, f["id"]) or "")
        if not sid:
            continue
        d = (raw.get("detail") or {}).get(sid) or {}
        both = {**row, **{k: v for k, v in d.items() if v not in (None, "", [], {})}}
        how_name = H.text_of(H.pick(both, f.get("howName")))
        how = H.text_of(H.pick(both, f.get("how"))) or how_name
        if source_id == "welfare_local":
            sido = H.normalize_sido(H.pick(both, f.get("sido")))
            sgg = H.text_of(H.pick(both, f.get("sigungu"))) or None
            agency = " ".join(x for x in (sido or H.text_of(H.pick(both, f.get("sido"))), sgg, H.text_of(H.pick(both, f.get("dept")))) if x)
            online = any(w in (how_name + " " + how) for w in m.get("online_words", ["온라인"]))
        else:
            sido, sgg = None, None
            agency = H.text_of(H.pick(both, f.get("agency")))
            online = H.yn(H.pick(both, f.get("online"))) is True
        b = H.make_benefit(
            source_id, sid, H.pick(both, f["name"]), agency,
            summary=H.text_of(H.pick(both, f.get("summary"))), target=H.text_of(H.pick(both, f.get("target"))),
            criteria=H.text_of(H.pick(both, f.get("criteria"))), content=H.text_of(H.pick(both, f.get("content"))), how=how,
            apply_url=None, detail_url=H.pick(both, f.get("detailUrl")), phone=phone_of(H.pick(both, f.get("phone"))), online=online,
            deadline=H.parse_deadline(None, H.pick(both, f.get("start")), H.pick(both, f.get("end"))),
            sido=sido, sigungu=sgg, tags=_cat_tags(both, m), restrictions_table=rt,
            modified=H.pick(both, f.get("modified")), detail_missing=not d, docs=names_of(H.pick(both, f.get("docs"))))
        if b:
            out.append(b)
    return out
