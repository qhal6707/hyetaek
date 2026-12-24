"""알릴 일(_state.json 의 alerts)을 깃허브 이슈로 만든다. 같은 일은 한 번만 만들고, 풀리면 스스로 닫는다.
이슈가 생기면 깃허브가 저장소 주인에게 메일을 보낸다(알림 설정을 끄지 않았다면). 깃허브 자동 실행 안에서만 쓴다."""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import hk_common as H

MARK = re.compile(r"<!-- hk:(\S+) -->")


def gh(args: list[str]) -> str:
    r = subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise RuntimeError(r.stderr.strip()[:200])
    return r.stdout


def sync(alerts: list[dict], call=gh) -> tuple[int, int]:
    """(새로 만든 수, 닫은 수). 주인이 직접 닫은 알림은 같은 id 로 다시 만들지 않는다."""
    issues = json.loads(call(["issue", "list", "--state", "all", "--limit", "200", "--json", "number,state,body,author"]) or "[]")
    known: dict[str, dict] = {}
    for i in sorted(issues, key=lambda x: x["number"]):
        m, by = MARK.search(i.get("body") or ""), i.get("author") or {}
        if m and (by.get("is_bot") or str(by.get("login", "")).endswith("github-actions")):   # 남이 만든 이슈의 표시는 믿지 않는다
            known[m.group(1)] = i
    made = closed = 0
    want = {a["id"] for a in alerts}
    for a in alerts:
        if a["id"] in known:
            continue   # 이미 알렸다(장애 알림은 시작한 날이 id 에 들어 있어 다음 장애 때 새로 생긴다)
        call(["issue", "create", "--title", "[자동 알림] " + a["title"], "--body", H.mask(a["body"]) + f"\n\n<!-- hk:{a['id']} -->"])
        made += 1
    for key, i in known.items():
        if i["state"] == "OPEN" and key not in want:
            call(["issue", "close", str(i["number"]), "--comment", "풀렸어요. 자동으로 닫을게요."])
            closed += 1
    return made, closed


def main() -> int:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else H.APP / "data"
    made, closed = sync((H.read_json(out / "_state.json", {}) or {}).get("alerts") or [])
    print(f"알림: 새로 {made}개, 닫음 {closed}개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
