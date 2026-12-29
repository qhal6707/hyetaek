"""모든 출처를 받아 정규화해 앱 입력 파일을 만든다(SPEC 1·4).
  data/benefits.json, data/announcements.json, data/meta.json
- 일부 출처가 실패해도 나머지로 만든다. 실패한 출처는 이전 스냅샷 값을 그대로 두고 meta.sources 에 status=failed 로 표시.
- 모든 출처가 실패하면 파일을 건드리지 않고 종료 코드 2(앱은 meta.fetchedAt 으로 '오래됨'을 정직하게 보여 준다).
- 중복 혜택 정리(Core.dedupe)는 앱에서 한다. 여기서는 출처별 원본을 그대로 둔다.
- 새 자료가 이상하면(0건·급감·빈 칸 급증) 그 출처는 실패로 보고 이전 값을 지킨다(guard.py).
- (v2) 청약 당첨 가점(winscore)은 선택 출처: 있으면 data/winscores.json 을 만들고, 실패해도 전체 빌드는 성공(이전 파일 유지).
- (v2) --incremental: 이전 스냅샷과 수정일이 같은 혜택은 상세를 다시 부르지 않고 이전 값을 쓴다(README '호출 줄이기').
사용:
  python tools/build_data.py [--out 혜택앱/data] [--max-pages N] [--only gov24,applyhome] [--scholar-csv 파일.csv] [--detail-limit N] [--incremental]
"""
from __future__ import annotations

import argparse
import inspect
import re
import sys
from pathlib import Path
from typing import Callable

import apply_link
import audience
import guard
import hk_common as H
import fetch_applyhome
import fetch_gov24
import fetch_scholar
import fetch_welfare_central
import fetch_welfare_local
import fetch_winscore

BENEFIT_SOURCES = ["gov24", "welfare_local", "welfare_central", "scholar"]
ALL_SOURCES = BENEFIT_SOURCES + ["applyhome"]
OPTIONAL_SOURCES = ["winscore"]   # 실패해도 빌드 성공 여부에 영향 없음
MODULES = {"gov24": fetch_gov24, "welfare_local": fetch_welfare_local, "welfare_central": fetch_welfare_central,
           "scholar": fetch_scholar, "applyhome": fetch_applyhome, "winscore": fetch_winscore}
INCREMENTAL_SOURCES = {"gov24", "welfare_local", "welfare_central"}


def source_info(sid: str) -> dict:
    s = H.load_mapping(sid)["source"]
    return {"id": sid, "name": s["name"], "url": s["url"]}


def _latest(items: list[dict], key: str = "modified") -> str | None:
    ds = [x.get(key) for x in items if x.get(key)]
    return max(ds) if ds else None


_SGG: dict[str, set] | None = None


def _sigungu_table() -> dict[str, set]:
    """ui/regions.js(화면의 시군구 고르기 목록)를 시도 표준 이름 → 시군구 이름들로. 통합 시도는 옛 두 시도의 목록을 합친다."""
    global _SGG
    if _SGG is None:
        _SGG = {}
        js = (Path(__file__).resolve().parent.parent / "ui" / "regions.js").read_text(encoding="utf-8")
        for k, v in re.findall(r'"([^"]+)":\s*"([^"]*)"', js):
            s = H.normalize_sido(k)
            if s:
                _SGG.setdefault(s, set()).update(v.split())
        merged = set()
        for s in ("광주광역시", "전라남도"):
            merged |= _SGG.get(s, set())
        _SGG["전남광주통합특별시"] = merged
    return _SGG


def fill_sigungu_from_name(items: list[dict]) -> int:
    """시도만 있고 시군구가 빈 혜택 중, 이름이 그 시도의 시군구 이름으로 시작하면('안성시 무연고 사망자 관리') 시군구를 채운다.
    출처가 도 단위로 올려 둔 시군구 사업을 다른 시군구 사람에게 '해당될 수 있어요'로 보이지 않게 하려고. 채운 개수를 돌려준다."""
    table, n = _sigungu_table(), 0
    for b in items:
        r = b.get("region") or {}
        if not r.get("sido") or r.get("sigungu"):
            continue
        m = re.match(r"^[\[(（]?\s*(\S+?(?:시|군|구))(?=[\s\])）·,]|$)", str(b.get("name") or ""))
        names = table.get(r["sido"], ())
        if m and len(names) > 1 and m.group(1) in names:   # 세종처럼 시도 = 시군구 하나면 채울 뜻이 없다
            r["sigungu"] = m.group(1)
            n += 1
    return n


def build(out_dir: Path, collectors: dict[str, Callable[..., list[dict]]], now_iso: str) -> tuple[int, dict]:
    """collectors: {출처id: 인자 없는 수집 함수}. 돌려주는 값: (종료 코드, meta).
    'winscore' 수집 함수는 선택이며 announcements(이번 공고 목록) 키워드 인자를 받을 수 있다."""
    prev_b = H.read_json(out_dir / "benefits.json", []) or []
    prev_a = H.read_json(out_dir / "announcements.json", []) or []
    prev_meta = H.read_json(out_dir / "meta.json", {}) or {}
    prev_src = {s.get("id"): s for s in prev_meta.get("sources", []) if isinstance(s, dict)}

    benefits: list[dict] = []
    announcements: list[dict] = []
    sources = []
    ok_count, held_count = 0, 0
    for sid in ALL_SOURCES:
        info = source_info(sid)
        old_items = [x for x in prev_a] if sid == "applyhome" else [x for x in prev_b if x.get("source") == sid]
        entry = dict(info)
        if sid not in collectors:
            items, entry["status"], entry["error"] = old_items, "skipped", "이번 실행에서 고르지 않았어요"
            entry["fetchedAt"] = (prev_src.get(sid) or {}).get("fetchedAt")
        else:
            try:
                items = collectors[sid]()
                good, why, held = guard.check(sid, old_items, items, (prev_src.get(sid) or {}).get("held"), now_iso[:10])
                if good:
                    entry["status"], entry["fetchedAt"] = "ok", now_iso
                    ok_count += 1
                else:
                    items, entry["status"], entry["error"], entry["held"] = old_items, "failed", why, held
                    entry["fetchedAt"] = (prev_src.get(sid) or {}).get("fetchedAt")
                    held_count += 1
            except H.SkipSource as e:
                items, entry["status"], entry["error"] = old_items, "skipped", H.mask(e)
                entry["fetchedAt"] = (prev_src.get(sid) or {}).get("fetchedAt")
            except Exception as e:   # 어떤 실패든 이 출처만 이전 값 유지, 메시지는 마스킹
                items, entry["status"], entry["error"] = old_items, "failed", H.mask(f"{type(e).__name__}: {e}")[:300]
                entry["fetchedAt"] = (prev_src.get(sid) or {}).get("fetchedAt")
        entry["usedPrevious"] = entry["status"] != "ok" and bool(old_items)
        entry["count"] = len(items)
        entry["updatedAt"] = _latest(items, "modified") if sid != "applyhome" else _latest(items, "noticeDate")
        sources.append(entry)
        (announcements if sid == "applyhome" else benefits).extend(items)

    if ok_count == 0:
        meta = {"schema": 1, "fetchedAt": prev_meta.get("fetchedAt"), "sources": sources,
                "counts": {"benefits": len(benefits), "announcements": len(announcements)}}
        if held_count and prev_meta.get("fetchedAt"):   # 보류 일수를 이어서 세려고 기록만 남긴다(받은 날짜와 자료는 그대로)
            H.write_json_atomic(out_dir / "meta.json", meta)
        return 2, meta

    # 같은 id 가 두 번 나오면 처음 것만(출처 안에서의 중복 방지)
    def uniq(xs: list[dict]) -> list[dict]:
        seen, out = set(), []
        for x in xs:
            if x.get("id") not in seen:
                seen.add(x.get("id"))
                out.append(x)
        return sorted(out, key=lambda x: x["id"])

    benefits, announcements = uniq(benefits), uniq(announcements)
    fill_sigungu_from_name(benefits)
    if hasattr(audience, "add_manual"):
        audience.add_manual(benefits)
        benefits = uniq(benefits)
    audience.fill_kind(benefits)   # 사업자용·농어업인용·체험/견학 표시와, 이름에만 적힌 대상 채우기
    apply_link.fill(benefits)      # 신청방법 원문에 적힌 신청처 주소 채우기
    meta = {"schema": 1, "fetchedAt": now_iso, "sources": sources,
            "counts": {"benefits": len(benefits), "announcements": len(announcements)}}
    H.write_json_atomic(out_dir / "benefits.json", benefits)
    H.write_json_atomic(out_dir / "announcements.json", announcements)
    if "winscore" in collectors:
        entry, n = build_winscores(out_dir, collectors["winscore"], announcements, now_iso, prev_src.get("winscore") or {})
        sources.append(entry)
        meta["counts"]["winscores"] = n
    H.write_json_atomic(out_dir / "meta.json", meta)   # meta 는 마지막에(앱이 meta 만 새것을 보는 일이 없게)
    return 0, meta


def _takes_announcements(fn: Callable[..., object]) -> bool:
    try:
        ps = inspect.signature(fn).parameters.values()
    except (TypeError, ValueError):
        return False
    return any(p.kind == p.VAR_KEYWORD or p.name == "announcements" for p in ps)


def build_winscores(out_dir: Path, collector: Callable[..., list[dict]], announcements: list[dict], now_iso: str,
                    prev_entry: dict) -> tuple[dict, int]:
    """당첨 가점 파일. 어떤 실패도 밖으로 던지지 않는다(전체 빌드는 성공). 새 결과가 0건이면 이전 파일을 그대로 둔다."""
    path = out_dir / "winscores.json"
    prev = H.read_json(path, None)
    prev_n = len(prev) if isinstance(prev, list) else 0
    entry = dict(source_info("winscore"))
    try:
        items = collector(announcements=announcements) if _takes_announcements(collector) else collector()
        items = [x for x in (items or []) if isinstance(x, dict) and x.get("houseManageNo") and x.get("rows")]
        if items:
            H.write_json_atomic(path, items)
            entry.update(status="ok", fetchedAt=now_iso, count=len(items), usedPrevious=False)
            return entry, len(items)
        entry.update(status="ok", fetchedAt=now_iso, count=prev_n, usedPrevious=bool(prev_n), error="새로 받은 가점 행이 없어요(매핑 확인 필요)")
    except H.SkipSource as e:
        entry.update(status="skipped", error=H.mask(e), fetchedAt=prev_entry.get("fetchedAt"), count=prev_n, usedPrevious=bool(prev_n))
    except Exception as e:   # noqa: BLE001 — 선택 출처라 어떤 오류든 기록만 한다
        entry.update(status="failed", error=H.mask(f"{type(e).__name__}: {e}")[:300], fetchedAt=prev_entry.get("fetchedAt"),
                     count=prev_n, usedPrevious=bool(prev_n))
    return entry, prev_n


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="혜택앱 데이터 파일 만들기")
    ap.add_argument("--out", default=str(H.APP / "data"))
    ap.add_argument("--max-pages", type=int, default=200, help="출처별 쪽수 상한. 다 받으면 그 전에 멈춘다")
    ap.add_argument("--only", default="", help="쉼표로 출처 고르기: " + ",".join(ALL_SOURCES))
    ap.add_argument("--scholar-csv", default=None)
    ap.add_argument("--detail-limit", type=int, default=None, help="복지 상세 새 호출 수 상한(출처별)")
    ap.add_argument("--incremental", action="store_true", help="이전 스냅샷과 수정일이 같은 혜택은 상세를 다시 부르지 않음")
    a = ap.parse_args(argv)
    chosen = [s.strip() for s in a.only.split(",") if s.strip()] or (ALL_SOURCES + OPTIONAL_SOURCES)
    bad = [s for s in chosen if s not in ALL_SOURCES + OPTIONAL_SOURCES]
    if bad:
        print("알 수 없는 출처:", ", ".join(bad), file=sys.stderr)
        return 1
    client = H.Client()
    prev_b = (H.read_json(Path(a.out) / "benefits.json", []) or []) if a.incremental else []
    collectors = {}
    for sid in chosen:
        mod = MODULES[sid]
        if sid == "winscore":
            collectors[sid] = (lambda mod=mod, **kw: mod.collect(client, a.max_pages, **kw))
        elif sid in INCREMENTAL_SOURCES and a.incremental:
            collectors[sid] = (lambda mod=mod: mod.collect(client, a.max_pages, csv_path=a.scholar_csv, detail_limit=a.detail_limit,
                                                           previous=prev_b, incremental=True))
        else:
            collectors[sid] = (lambda mod=mod: mod.collect(client, a.max_pages, csv_path=a.scholar_csv, detail_limit=a.detail_limit))
    now_iso = H.now_kst().isoformat()
    code, meta = build(Path(a.out), collectors, now_iso)
    H.write_json_atomic(Path(a.out) / "_fetch.json", {"at": now_iso, "code": code, "calls": client.calls, "truncated": client.truncated,
                                                     "sources": {s["id"]: {"status": s["status"], "error": s.get("error")} for s in meta["sources"]}})
    for sid, (got, total) in client.truncated.items():
        print(f"[주의] {sid}: 쪽수 상한에 걸려 {got}건까지만 받았어요(전체 {total if total is not None else '알 수 없음'}). --max-pages 를 늘리세요")
    for s in meta["sources"]:
        print(f"  {s['id']:<16} {s['status']:<8} {s['count']:>6}건" + (f"  ({s.get('error')})" if s.get("error") else ""))
    print(f"API 호출 {client.calls}회 · 로그: tools/logs/calls-{client.today}.json")
    if code:
        print("모든 출처가 실패해 파일을 바꾸지 않았어요.", file=sys.stderr)
    else:
        print(f"완료: 혜택 {meta['counts']['benefits']}건 · 청약 공고 {meta['counts']['announcements']}건 → {a.out}")
    return code


if __name__ == "__main__":
    sys.exit(main())
