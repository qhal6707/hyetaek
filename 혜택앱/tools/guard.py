"""자료 문지기: 새로 받은 자료가 이상하면(갑자기 비거나, 크게 줄거나, 빈 칸투성이) 넣지 않고 이전 자료를 지킨다.

build_data.build() 가 출처마다 부른다. 판단 기준은 아래 상수뿐이고, 건수가 준 것은 닷새 연속 같은 수준이면 진짜 변화로 보고 받아들인다.
0건과 '빈 칸이 갑자기 늘어남'(응답 모양이 바뀐 신호)은 저절로 받아들이지 않는다. 사람이 봐야 하므로 알림으로 넘어간다."""
from __future__ import annotations

MIN_OLD = 20                       # 이전 자료가 이보다 적으면 비율로 판단하지 않는다
KEEP_RATIO = {"applyhome": 0.2}    # 공고는 철마다 들쭉날쭉해서 느슨하게
DEFAULT_RATIO = 0.5
ACCEPT_DAYS = 5
FILLED = {"benefit": (("name",), ("agency",), ("summary", "targetText", "criteriaText"), ("applyUrl", "detailUrl")),
          "announcement": (("name",), ("sido",), ("noticeUrl", "homepage"), ("special", "rank1Area", "rank1Gg", "rank1Etc", "general", "winnerDate"))}


def filled(items: list[dict], keys: tuple[str, ...]) -> float:
    return sum(1 for x in items if any(x.get(k) for k in keys)) / len(items) if items else 0.0


def check(source: str, old: list[dict], new: list[dict], held: dict | None, today: str) -> tuple[bool, str, dict | None]:
    """(받아들일지, 이유, 다음에 이어서 셀 보류 기록). held = 지난번 보류 기록 {count, days, at}."""
    n, o = len(new), len(old)
    if n == 0 and o > 0:
        return False, f"새 자료가 0건이에요(이전 {o}건). 이전 자료를 지켰어요", _hold(held, 0, today)
    if o < MIN_OLD:
        return True, "", None
    kind = "announcement" if source == "applyhome" else "benefit"
    for keys in FILLED[kind]:
        a, b = filled(old, keys), filled(new, keys)
        if a >= 0.6 and b < a * 0.5:
            return False, f"'{keys[0]}' 칸이 갑자기 비었어요({a:.0%} → {b:.0%}). 응답 모양이 바뀌었을 수 있어 이전 자료를 지켰어요", _hold(None, n, today)
    if n < o * KEEP_RATIO.get(source, DEFAULT_RATIO):
        h = _hold(held, n, today)
        if h["days"] >= ACCEPT_DAYS:
            return True, "", None
        return False, f"건수가 크게 줄었어요({o} → {n}건). 이전 자료를 지켰어요({h['days']}/{ACCEPT_DAYS}일째)", h
    return True, "", None


def _hold(held: dict | None, count: int, today: str) -> dict:
    """같은 수준(±20%)으로 이어지면 날짜를 세고, 아니면 1일째부터 다시 센다. 하루에 여러 번 돌아도 하루로 센다."""
    if held and abs(held.get("count", -1) - count) <= max(2, count * 0.2):
        return {"count": count, "days": int(held.get("days", 1)) + (0 if held.get("at") == today else 1), "at": today}
    return {"count": count, "days": 1, "at": today}
