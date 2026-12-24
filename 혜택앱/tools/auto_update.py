"""자동 갱신 한 번: 자료 받기(문지기 포함) → 법령 대조 → 상태 기록 → 알릴 일 정리. 사람 손이 필요 없을 때는 아무것도 묻지 않는다.

깃허브(.github/workflows/app.yml)와 이 PC(daily_update.py)가 똑같이 부른다. 결과는 전부 --out(기본 data/)에 남는다.
  benefits·announcements·winscores·meta.json = 앱이 읽는 자료 / lawwatch.json = 법령 대조 결과(빌드가 화면에 넣음)
  _state.json = 연속 실패 일수와 알릴 일 / _fetch.json·_laws.json = 이어서 셀 기록 (밑줄로 시작하는 것은 앱에 넣지 않는다)
종료 코드: 0 = 정상(받지 않기로 한 때 포함) · 2 = 이번에 자료를 하나도 못 받음(이전 자료는 그대로)
사용: python tools/auto_update.py [--out data] [--no-fetch] [--min-hours 12]"""
from __future__ import annotations

import argparse
import datetime as _dt
import os
import sys
import time
from pathlib import Path

import build_data
import hk_common as H
import law_watch

FAIL_DAYS = 3                    # 이만큼 연속으로 못 받아야 알린다(하루 이틀 장애로는 부르지 않는다)
OPTIONAL_DAYS = 7
NAMES = {"gov24": "정부 혜택 목록", "welfare_local": "지자체 복지", "welfare_central": "중앙부처 복지", "applyhome": "청약 공고", "winscore": "청약 당첨 가점"}
MAIN = ["gov24", "welfare_local", "welfare_central", "applyhome"]


def hours_since(iso: str | None, now: _dt.datetime) -> float:
    try:
        return (now - _dt.datetime.fromisoformat(str(iso))).total_seconds() / 3600
    except (ValueError, TypeError):
        return 1e9


def count_fails(state: dict, fetched: dict, today: str) -> dict:
    """출처별 연속 실패 일수. 하루에 여러 번 돌아도 하루로 센다. 성공하면 0."""
    out = {}
    for sid, s in (fetched.get("sources") or {}).items():
        old = (state.get("fails") or {}).get(sid) or {}
        if s.get("status") == "failed":
            same = old.get("at") == today
            out[sid] = {"days": int(old.get("days", 0)) + (0 if same else 1), "at": today, "since": old.get("since") or today, "error": s.get("error")}
        elif s.get("status") == "skipped" and old:
            out[sid] = old
    return out


def hint(errors: str) -> str:
    """오류 글에서 사람이 할 일을 짚어 준다."""
    tips = []
    if "환경변수가 없어요" in errors:
        tips.append("인증키가 연결돼 있지 않아요. 저장소 Settings → Secrets and variables → Actions 에 DATA_GO_KR_KEY 가 있는지 보세요.")
    if any(x in errors for x in ("EXPIRED", "만료", "API 오류 31")):
        tips.append("인증키 사용 기간이 끝났을 수 있어요. data.go.kr 마이페이지에서 활용 기간을 연장하세요.")
    if any(x in errors for x in ("NOT_REGISTERED", "API 오류 30", "code=-4", "code=-401", "HTTP 401", "HTTP 403")):
        tips.append("그 자료의 활용신청이 승인됐는지 data.go.kr 마이페이지에서 보세요.")
    if any(x in errors for x in ("API 오류 29", "UNREGISTERED_IP", "차단")):
        tips.append("깃허브 서버 주소가 막혔을 수 있어요. 이 PC가 대신 올리는 방식으로 바꾸세요(출시하기.cmd 를 다시 누르면 물어봐요).")
    if any(x in errors for x in ("LIMITED_NUMBER", "API 오류 22", "HTTP 429")):
        tips.append("하루 호출 한도를 넘었어요. data.go.kr 에서 트래픽 증설을 신청하거나 그대로 두면 다음 날 이어서 받아요.")
    if any(x in errors for x in ("갑자기 비었어요", "0건이에요")):
        tips.append("응답 모양이 바뀐 것 같아요. python tools/doctor.py 결과를 클로드에게 보여 주세요.")
    return "\n".join("- " + t for t in tips) or "- 잠깐의 장애일 수도 있어요. 계속되면 python tools/doctor.py 결과를 클로드에게 보여 주세요."


def alerts(state: dict, fetched: dict, law: dict, info: dict, today: str, meta_at: str | None = None) -> list[dict]:
    """알릴 일 [{id, title, body}]. 풀리면 목록에서 빠지고, 알림도 자동으로 닫힌다(alerts.py)."""
    out, fails = [], state.get("fails") or {}
    bad = [s for s in MAIN if fails.get(s, {}).get("days", 0) >= FAIL_DAYS]
    if bad:
        errs = "\n".join(f"- {NAMES[s]}: {fails[s]['days']}일째, {fails[s].get('error')}" for s in bad)
        everything = len(bad) == len(MAIN)
        out.append({"id": "fetch-" + min(fails[s].get("since") or today for s in bad), "title": "자료를 며칠째 못 받고 있어요" if everything else "일부 자료를 며칠째 못 받고 있어요: " + ", ".join(NAMES[s] for s in bad),
                    "body": f"{errs}\n\n앱은 마지막으로 받은 자료를 그대로 보여 주고 있어요.\n\n**확인할 것**\n{hint(errs)}"})
    stuck = hours_since(meta_at, H.now_kst()) / 24 if meta_at else 0
    if stuck >= 5 and not bad:
        out.append({"id": "old-" + str(meta_at)[:10], "title": f"자료가 {int(stuck)}일째 그대로예요", "body": "새 자료가 올라오지 않았어요. 이 PC가 대신 올리는 방식이면 PC를 한 번 켜 두세요. 계속되면 혜택앱 tools/logs/daily.log 를 클로드에게 보여 주세요."})
    if fails.get("winscore", {}).get("days", 0) >= OPTIONAL_DAYS:
        out.append({"id": "winscore-" + str(fails["winscore"].get("since")), "title": "청약 당첨 가점을 못 받고 있어요(선택 자료)", "body": f"{fails['winscore'].get('error')}\n\n{hint(str(fails['winscore'].get('error')))}\n\n없어도 앱은 동작해요. 쓰지 않을 거면 이 알림을 무시해도 돼요."})
    for sid, v in (fetched.get("truncated") or {}).items():
        out.append({"id": "cut-" + sid, "title": f"{NAMES.get(sid, sid)} 자료가 너무 많아 일부만 받았어요", "body": f"{v[0]}건까지만 받았어요(전체 {v[1] or '알 수 없음'}). build_data.py 의 --max-pages 를 늘려야 해요."})
    for c in law.get("changed") or []:
        out.append({"id": "law-" + c["law"].replace(" ", "") + "-" + c["ef"], "title": f"근거 법이 바뀌었어요: {c['law']} {'·'.join(c['articles'])}",
                    "body": f"시행일 {c['ef']}. 앱은 이 조문을 근거로 쓰는 항목에 '바뀌었을 수 있어요'를 붙여 두었어요.\n\n**할 일**\n- 클로드에게 \"혜택앱 법 개정 알림 반영해\"라고 하세요.\n"
                            f"- 조문을 읽고 core/guide_data.js(청약이면 core/apply.js)를 고친 뒤 `python tools/law_watch.py --accept \"{c['law']}\"`\n\n"
                            f"원문: https://www.law.go.kr/법령/{c['law'].replace(' ', '')}"})
    if int(law.get("misses", 0)) >= 5:
        out.append({"id": "law-miss-" + str(law.get("checkedAt"))[:10], "title": "법령 사이트를 계속 못 열고 있어요", "body": "국가법령정보센터 접속이 5번 연속 안 됐어요. 법이 바뀌어도 앱이 모를 수 있어요. 주소나 화면이 바뀌었는지 tools/law_watch.py 를 확인하세요."})
    last = max(info.get("incomeYears") or [0])
    if today >= f"{last}-08-15":
        out.append({"id": f"income-{last + 1}", "title": f"{last + 1}년 기준 중위소득 표를 넣을 때예요", "body": f"지금 앱에는 {last}년까지 들어 있어요. 보건복지부가 해마다 8월 1일까지 다음 해 금액을 발표해요.\n\n클로드에게 \"혜택앱 {last + 1}년 중위소득 넣어\"라고 하세요(core/income.js)."})
    over = [f for f in info.get("fixed") or [] if f["date"] < today]
    if over:
        out.append({"id": "fixed", "title": "날짜가 지난 안내가 있어요: " + ", ".join(f["t"] for f in over), "body": "해마다 날짜가 새로 정해지는 안내예요. 지난 것은 앱에서 이미 숨겼어요. 새 기간이 발표됐으면 core/guide_data.js 의 FIXED 를 고치세요."})
    age = (_dt.date.fromisoformat(today) - _dt.date.fromisoformat(info["checked"])).days
    if age > 180:
        out.append({"id": "guide-" + info["checked"], "title": "기관 안내를 다시 확인할 때예요", "body": f"상황별 할 일을 확인한 지 {age}일 됐어요. 법 조문은 자동으로 대조하지만 기관 안내(보증보험, 바우처 금액, 전화번호)는 사람이 봐야 해요.\n\n클로드에게 \"혜택앱 안내 내용 다시 확인해\"라고 하세요."})
    return out


def run(out: Path, fetch: bool = True, min_hours: float = 0, fetcher=None, watcher=law_watch.run, info: dict | None = None, log=print, sleep=time.sleep) -> int:
    now = H.now_kst()
    today = now.date().isoformat()
    state = H.read_json(out / "_state.json", {}) or {}
    meta = H.read_json(out / "meta.json", {}) or {}
    fetcher = fetcher or (lambda: build_data.main(["--out", str(out), "--incremental"]))
    code = 0
    if fetch and hours_since(meta.get("fetchedAt"), now) < min_hours:
        log(f"자료: {min_hours:g}시간 안에 받은 것이 있어 다시 받지 않아요")
        fetch = False
    if fetch:
        code = fetcher()
        if code == 2 and hours_since(state.get("retried"), now) > 3:   # 전부 실패면 1분 뒤 한 번만 더
            state["retried"] = now.isoformat()
            log("자료를 하나도 못 받았어요. 1분 뒤 한 번 더 해 볼게요.")
            sleep(60)
            code = fetcher()
        fetched = H.read_json(out / "_fetch.json", {}) or {}
        state["fails"] = count_fails(state, fetched, today)
    fetched = H.read_json(out / "_fetch.json", {}) or {}
    try:
        law = watcher(out, log=log)
    except Exception as e:   # noqa: BLE001 — 법령 대조가 안 돼도 자료 갱신은 살린다
        log(f"법령 대조 실패: {type(e).__name__}: {e}")
        law = H.read_json(out / "lawwatch.json", {}) or {}
    state["alerts"] = alerts(state, fetched, law, info or law_watch.guide_info(), today, (H.read_json(out / "meta.json", {}) or {}).get("fetchedAt"))
    state["ranAt"] = now.isoformat()
    H.write_json_atomic(out / "_state.json", state)
    for a in state["alerts"]:
        log("[알림] " + a["title"])
    summary(out, state, law)
    return code


def summary(out: Path, state: dict, law: dict) -> None:
    """깃허브 실행 화면에 한눈에 보이는 요약(키는 들어가지 않는다)."""
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    meta = H.read_json(out / "meta.json", {}) or {}
    rows = [f"| {s.get('name')} | {s.get('status')} | {s.get('count')} | {H.mask(s.get('error') or '')} |" for s in meta.get("sources", [])]
    text = "## 혜택챙김 자동 갱신\n\n| 자료 | 상태 | 건수 | 메모 |\n|---|---|---|---|\n" + "\n".join(rows) + f"\n\n자료 날짜 {meta.get('fetchedAt')} · 법령 대조 {law.get('checkedAt')} · 알릴 일 {len(state['alerts'])}개\n"
    with open(path, "a", encoding="utf-8") as f:
        f.write(text)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="혜택앱 자동 갱신 한 번")
    ap.add_argument("--out", default=str(H.APP / "data"))
    ap.add_argument("--no-fetch", action="store_true", help="자료는 받지 않고 법령 대조와 알림 정리만")
    ap.add_argument("--min-hours", type=float, default=0, help="이 시간 안에 받은 자료가 있으면 다시 받지 않음")
    a = ap.parse_args(argv)
    return run(Path(a.out), not a.no_fetch, a.min_hours)


if __name__ == "__main__":
    sys.exit(main())
