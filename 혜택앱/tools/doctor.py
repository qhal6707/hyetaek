"""데이터 파이프라인 상태 점검(한 번에): 인증키 유무 → 설정 점검 → 출처별 1페이지만 호출 → 매핑 진단.
- 키 값은 절대 출력하지 않는다(있다/없다만). 모든 출력은 mask() 를 거친다.
- 응답에서 매핑이 못 찾은 앱 필드, 매핑이 쓰지 않는 응답 필드, 값이 비어 있는 비율, 샘플 1건(이름만),
  '매핑 수정 제안'(이름이 비슷한 실제 필드 후보)을 한글로 보여 준다.
사용:
  python tools/doctor.py              (키가 있으면 출처마다 목록 1페이지 + 필요한 상세 1건만 호출)
  python tools/doctor.py --dry        (호출 없이 설정만 점검)
  python tools/doctor.py --only gov24,applyhome
  python tools/doctor.py --scholar-csv 내려받은.csv
시험에서는 analyze()/render() 에 응답을 직접 넣거나 main(client=가짜) 로 네트워크 없이 돌린다.
"""
from __future__ import annotations

import argparse
import difflib
import os
import re
import sys
from pathlib import Path
from typing import Any, Callable

import hk_common as H

SOURCES = ["gov24", "welfare_central", "welfare_local", "applyhome", "winscore", "scholar"]
SAMPLE_SIZE = 10          # 목록 1페이지에서 받을 건수(빈 값 비율을 보려고 3보다 조금 많이)
NAME_FIELD = {"applyhome": "name", "winscore": "name"}


# ---------------------------------------------------------------- 매핑 읽기
def flat_candidates(v: Any) -> list[str]:
    """["a","b"] 또는 [["시작후보"],["끝후보"]] → 평평한 후보 목록"""
    out: list[str] = []
    if isinstance(v, str):
        return [v]
    if isinstance(v, list):
        for x in v:
            out.extend(flat_candidates(x))
    return out


def mapped_fields(mapping: dict) -> dict[str, list[str]]:
    """앱 필드 → 후보 목록. applyhome 처럼 [시작, 끝] 짝이면 '필드.start' / '필드.end' 로 나눈다."""
    out: dict[str, list[str]] = {}
    for k, v in (mapping.get("fields") or {}).items():
        if isinstance(v, list) and len(v) == 2 and all(isinstance(x, list) for x in v):
            out[k + ".start"], out[k + ".end"] = flat_candidates(v[0]), flat_candidates(v[1])
        else:
            out[k] = flat_candidates(v)
    return out


def all_known_names(mapping: dict) -> set[str]:
    names = set()
    for v in mapped_fields(mapping).values():
        names.update(v)
    cond = mapping.get("conditions") or {}
    for k, v in cond.items():
        if k.startswith("_"):
            continue
        if isinstance(v, dict):
            names.update(v.keys())
        else:
            names.update(flat_candidates(v))
    return names


# ---------------------------------------------------------------- 설정 점검(호출 없음)
def config_check(sources: list[str], mapping_dir: Path | None = None) -> tuple[list[str], int]:
    lines, problems = [], 0
    for sid in sources:
        try:
            m = H.load_mapping(sid, mapping_dir)
        except (OSError, ValueError) as e:
            lines.append(f"  [문제] {sid}: 매핑 파일을 읽지 못했어요 ({type(e).__name__})")
            problems += 1
            continue
        eps = m.get("endpoints") or {}
        bad = [k for k, ep in eps.items() if not str((ep or {}).get("url", "")).startswith("https://")]
        nfields = len(mapped_fields(m))
        if sid == "scholar":
            how = "CSV 주소 미설정 → --scholar-csv 로 파일을 넘기세요" if not m.get("csv_url") else "CSV 주소 있음"
            lines.append(f"  [확인] {sid}: 필드 {nfields}개 · {how}")
        elif bad or not eps:
            lines.append(f"  [문제] {sid}: 주소가 https 가 아닌 엔드포인트 {', '.join(bad) or '(없음)'}")
            problems += 1
        else:
            lines.append(f"  [좋음] {sid}: 엔드포인트 {len(eps)}개 · 필드 {nfields}개 ")
    return lines, problems


def data_check(data_dir: Path) -> list[str]:
    meta = H.read_json(data_dir / "meta.json", None)
    if not isinstance(meta, dict):
        return ["  아직 만든 데이터가 없어요(data/meta.json 없음). 매핑 확인 뒤 build_data.py 를 돌리세요."]
    c = meta.get("counts") or {}
    lines = [f"  마지막 생성: {meta.get('fetchedAt')} · 혜택 {c.get('benefits', 0)}건 · 공고 {c.get('announcements', 0)}건"
             + (f" · 가점 {c['winscores']}건" if "winscores" in c else "")]
    for s in meta.get("sources") or []:
        if isinstance(s, dict) and s.get("status") != "ok":
            lines.append(f"    {s.get('id')}: {s.get('status')} {s.get('error') or ''}".rstrip())
    return lines


def calls_today(log_dir: Path, today: str) -> int:
    data = H.read_json(log_dir / f"calls-{today}.json", {}) or {}
    return int(data.get("_total", 0)) if isinstance(data, dict) else 0


# ---------------------------------------------------------------- 응답 분석
def _norm(s: str) -> str:
    return re.sub(r"[\s_\-]+", "", s).lower()


def suggest(cands: list[str], actual: list[str], n: int = 3) -> list[str]:
    """후보 이름과 비슷한 실제 필드(대소문자·밑줄 무시 비교 + 글자 겹침). 없으면 []"""
    if not actual:
        return []
    norm_actual = {_norm(a): a for a in actual}
    scored: dict[str, float] = {}
    for c in cands:
        nc = _norm(c)
        for na, a in norm_actual.items():
            r = difflib.SequenceMatcher(None, nc, na).ratio()
            if nc and (nc in na or na in nc):
                r = max(r, 0.8)
            if r >= 0.5:
                scored[a] = max(scored.get(a, 0), r)
    return [a for a, _ in sorted(scored.items(), key=lambda kv: (-kv[1], kv[0]))[:n]]


def analyze(sid: str, responses: dict[str, list[dict]], mapping: dict) -> dict:
    """responses = {엔드포인트이름: 항목 목록}. 결과 dict 는 render() 가 글로 바꾼다."""
    items = [x for v in responses.values() for x in (v or []) if isinstance(x, dict)]
    actual: list[str] = []
    for it in items:
        for k in it:
            if k not in actual:
                actual.append(k)
    rep: dict = {"source": sid, "endpoints": {k: len(v or []) for k, v in responses.items()}, "items": len(items),
                 "found": [], "missing": [], "unused": [], "sample": None, "conditionsMissing": []}
    if not items:
        return rep
    for field, cands in mapped_fields(mapping).items():
        hit = next((c for c in cands if c in actual), None)
        if hit is None:
            rep["missing"].append({"field": field, "candidates": cands, "suggest": suggest(cands, actual)})
            continue
        # 그 필드가 한 번이라도 나온 엔드포인트의 항목 전부를 분모로(키가 아예 없는 항목도 '빈 값')
        having = [it for v in responses.values() if any(isinstance(x, dict) and hit in x for x in (v or []))
                  for it in (v or []) if isinstance(it, dict)]
        empty = sum(1 for it in having if H.pick(it, [hit]) is None)
        rep["found"].append({"field": field, "name": hit, "emptyPct": round(100 * empty / len(having)) if having else 100})
    known = all_known_names(mapping)
    rep["unused"] = [a for a in actual if a not in known and not a.startswith("_")]
    cond = mapping.get("conditions") or {}
    if sid == "gov24" and responses.get("conditions"):
        ckeys = set(k for it in responses["conditions"] for k in it)
        codes = []
        for k, v in cond.items():
            if not k.startswith("_"):
                codes.extend(v.keys() if isinstance(v, dict) else flat_candidates(v))
        rep["conditionsMissing"] = sorted(c for c in set(codes) if c not in ckeys)
    nf = mapped_fields(mapping).get(NAME_FIELD.get(sid, "name"), [])
    for it in items:
        nm = H.text_of(H.pick(it, nf))
        if nm:
            rep["sample"] = nm[:60]
            break
    return rep


def render(rep: dict) -> list[str]:
    sid = rep["source"]
    lines = [f"■ {sid} — 받은 항목 " + " · ".join(f"{k} {n}건" for k, n in rep["endpoints"].items())]
    if not rep["items"]:
        lines.append("  응답에 항목이 없어요. 키 승인 대기·파라미터 이름·항목 태그(item_keys)를 확인하세요.")
        return lines
    if rep["sample"]:
        lines.append(f"  샘플 1건(이름): {rep['sample']}")
    ok = [f"{x['field']}←{x['name']}" + (f"(빈 값 {x['emptyPct']}%)" if x["emptyPct"] else "") for x in rep["found"]]
    lines.append(f"  찾은 필드 {len(rep['found'])}개: " + (", ".join(ok) if ok else "없음"))
    high = [x for x in rep["found"] if x["emptyPct"] >= 50]
    for x in high:
        lines.append(f"  [주의] {x['field']}({x['name']}) 값이 {x['emptyPct']}% 비어 있어요. 다른 필드에 값이 있는지 보세요.")
    if rep["missing"]:
        lines.append(f"  못 찾은 앱 필드 {len(rep['missing'])}개:")
        for x in rep["missing"]:
            lines.append(f"    - {x['field']}: 후보 {x['candidates']} 가 응답에 없어요")
    if rep["unused"]:
        more = len(rep["unused"]) - 30
        lines.append("  매핑이 쓰지 않는 응답 필드: " + ", ".join(rep["unused"][:30]) + (f" 외 {more}개" if more > 0 else ""))
    if rep["conditionsMissing"]:
        lines.append(f"  응답에 없는 지원조건 코드 {len(rep['conditionsMissing'])}개: " + ", ".join(rep["conditionsMissing"][:20])
                     + " — 코드 뜻은 포털 활용가이드로 확인하세요")
    sugg = [x for x in rep["missing"] if x["suggest"]]
    if sugg:
        lines.append("  매핑 수정 제안:")
        for x in sugg:
            lines.append(f"    - mapping/{sid}.json 의 fields.{x['field'].split('.')[0]} 후보 맨 앞에 "
                         + " 또는 ".join(f'"{s}"' for s in x["suggest"]) + " 를 넣어 보세요(실제 값을 보고 판단).")
    elif rep["missing"]:
        lines.append("  매핑 수정 제안: 이름이 비슷한 응답 필드가 없어요. 위 '쓰지 않는 응답 필드'에서 직접 골라 주세요.")
    return lines


# ---------------------------------------------------------------- 실제 호출(출처별 1페이지)
def _items(client: H.Client, ep: dict, sid: str, extra: dict | None = None, size: int = SAMPLE_SIZE) -> list[dict]:
    params = dict(ep.get("params") or {})
    params.update(extra or {})
    if ep.get("page_param"):
        params[ep["page_param"]] = 1
        params[ep.get("size_param", "perPage")] = size
    payload = client.get_payload(ep["url"], params, sid, ep.get("format", "auto"))
    items, _ = H.extract_items(payload, ep.get("item_keys", ["data", "item"]))
    if not items and not isinstance(payload, (dict, list)):
        items = [H._el_dict(payload)]
    return items


def fetch_sample(sid: str, client: H.Client, mapping: dict, scholar_csv: str | None = None) -> dict[str, list[dict]]:
    """출처마다 목록 1페이지(+상세가 id 를 요구하면 첫 항목으로 1건). 실패는 FetchError 로 올린다."""
    eps, f = mapping.get("endpoints") or {}, mapping.get("fields") or {}
    if sid == "scholar":
        if not scholar_csv:
            raise H.SkipSource("장학 CSV 는 파일 데이터라 --scholar-csv 경로가 있어야 점검해요")
        import fetch_scholar
        return {"csv": fetch_scholar.fetch(Path(scholar_csv))[:SAMPLE_SIZE]}
    out: dict[str, list[dict]] = {}
    if sid == "gov24":
        for k in ("list", "detail", "conditions"):
            out[k] = _items(client, eps[k], sid)
    elif sid in ("welfare_central", "welfare_local"):
        out["list"] = _items(client, eps["list"], sid)
        first = next((H.pick(r, f.get("id")) for r in out["list"] if H.pick(r, f.get("id"))), None)
        if first:
            out["detail"] = _items(client, eps["detail"], sid, {eps["detail"].get("id_param", "servId"): first}, size=1)
    elif sid == "applyhome":
        out["detail"] = _items(client, eps["detail"], sid)
        first = next((H.pick(r, f.get("houseNo")) for r in out["detail"] if H.pick(r, f.get("houseNo"))), None)
        if first and eps.get("models", {}).get("id_param"):
            out["models"] = _items(client, eps["models"], sid, {eps["models"]["id_param"]: first})
    else:
        for k, ep in eps.items():
            out[k] = _items(client, ep, sid)
    return out


def hint_for_error(msg: str) -> str:
    if re.search(r"code=-4|SERVICE_KEY|30\b|등록되지 않은|NOT_REGISTERED|401|403", msg):
        return " → 그 데이터에 활용신청을 했는지, 승인 뒤 1~2시간이 지났는지 확인하세요(정확한 대기 시간은 확실하지 않음)."
    if re.search(r"HTTP 404", msg):
        return " → 엔드포인트 주소(mapping 의 url)가 추정이라 틀렸을 수 있어요. 포털의 활용가이드로 확인하세요."
    if re.search(r"HTTP 429|LIMITED", msg):
        return " → 오늘 호출 한도를 넘었을 수 있어요. 내일 다시 하세요."
    return ""


# ---------------------------------------------------------------- 진입점
def main(argv: list[str] | None = None, client: H.Client | None = None, out=sys.stdout,
         data_dir: Path | None = None, mapping_dir: Path | None = None,
         sampler: Callable[..., dict[str, list[dict]]] | None = None) -> int:
    ap = argparse.ArgumentParser(description="혜택앱 데이터 파이프라인 점검")
    ap.add_argument("--dry", action="store_true", help="호출 없이 설정만 점검")
    ap.add_argument("--only", default="", help="쉼표로 출처 고르기: " + ",".join(SOURCES))
    ap.add_argument("--scholar-csv", default=None)
    a = ap.parse_args(argv)
    chosen = [s.strip() for s in a.only.split(",") if s.strip()] or SOURCES
    bad = [s for s in chosen if s not in SOURCES]

    def say(line: str = "") -> None:
        print(H.mask(line), file=out)

    if bad:
        say("알 수 없는 출처: " + ", ".join(bad))
        return 1
    has_key = bool(os.environ.get(H.KEY_ENV, "").strip()) or client is not None
    say("혜택앱 데이터 점검")
    say(f"1) 인증키({H.KEY_ENV}): " + ("있어요(값은 표시하지 않아요)" if has_key else "없어요 → tools/README.md 1단계를 보세요"))
    say("2) 설정 점검(호출 없음)")
    lines, problems = config_check(chosen, mapping_dir)
    for ln in lines:
        say(ln)
    say("3) 지금 가진 데이터")
    for ln in data_check(data_dir or (H.APP / "data")):
        say(ln)
    today = (client.today if client else H.now_kst().date().isoformat())
    say(f"   오늘 호출 수(로그): {calls_today(client.log_dir if client else H.TOOLS / 'logs', today)}회")
    if a.dry:
        say("4) --dry: 실제 호출은 하지 않았어요. 키를 넣고 python tools/doctor.py 로 다시 돌리세요.")
        return 1 if problems else 0
    if not has_key:
        say("4) 키가 없어 실제 호출을 건너뛰었어요.")
        return 1
    say(f"4) 실제 응답 점검(출처마다 목록 1페이지 {SAMPLE_SIZE}건 + 필요하면 상세 1건)")
    c = client or H.Client()
    take = sampler or fetch_sample
    failed = 0
    for sid in chosen:
        try:
            m = H.load_mapping(sid, mapping_dir)
            resp = take(sid, c, m, a.scholar_csv)
        except H.SkipSource as e:
            say(f"■ {sid} — 건너뜀: {e}")
            continue
        except (H.FetchError, ValueError, OSError, KeyError) as e:
            msg = H.mask(f"{type(e).__name__}: {e}")
            say(f"■ {sid} — 호출 실패: {msg}{hint_for_error(msg)}")
            failed += 1
            continue
        for ln in render(analyze(sid, resp, m)):
            say(ln)
    say(f"끝. 이번 점검 호출 {c.calls}회. 매핑을 고친 뒤 python -m unittest discover -s tools -p \"test_*.py\" 로 시험을 돌리세요.")
    return 1 if (failed or problems) else 0


if __name__ == "__main__":
    sys.exit(main())
