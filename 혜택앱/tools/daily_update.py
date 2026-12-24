"""매일 자동 갱신(이 PC): 자료 받기·법령 대조(auto_update.py) → dist/data/ 에 넣기. 윈도우 작업 스케줄러가 부른다.

출시한 뒤에는 tools/push.json 의 mode 를 따른다: server = 깃허브가 받으므로 이 PC는 쉰다 / pc = 이 PC가 받아 깃허브에 올린다.

- 인증키: 환경변수 DATA_GO_KR_KEY. 없으면 사용자 환경변수(레지스트리)에서 읽는다. 파일에는 저장하지 않는다.
- 받기에 실패했거나 결과가 비었거나 시험용(_TEST_ONLY)이면 앱의 자료를 바꾸지 않는다.
- 기록: tools/logs/daily.log (키는 *** 로 가림)
"""
from __future__ import annotations

import datetime as _dt
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
NEEDED = ["meta.json", "benefits.json", "announcements.json"]
OPTIONAL = ["winscores.json"]
KEEP_LINES = 400


def read_key() -> str | None:
    key = os.environ.get("DATA_GO_KR_KEY")
    if key or os.name != "nt":
        return key or None
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
            return winreg.QueryValueEx(h, "DATA_GO_KR_KEY")[0] or None
    except OSError:
        return None


def publish(src: Path, dst: Path) -> tuple[bool, str]:
    """src 의 자료를 dst 로 옮긴다. (성공 여부, 설명)"""
    if not all((src / n).is_file() for n in NEEDED):
        return False, "자료 파일이 다 만들어지지 않았어요"
    # meta.json 은 맨 마지막에(앱이 새 meta 와 옛 자료를 같이 읽는 일이 없게 — build_data.py 와 같은 순서)
    files = [src / n for n in NEEDED[1:] + OPTIONAL + NEEDED[:1] if (src / n).is_file()]
    if any("_TEST_ONLY" in p.read_text(encoding="utf-8", errors="ignore")[:4000] for p in files):
        return False, "시험용 표시가 있어 넣지 않았어요"
    try:
        counts = [len(json.loads((src / n).read_text(encoding="utf-8"))) for n in NEEDED[1:]]
    except (ValueError, TypeError):
        return False, "자료를 읽지 못했어요"
    if not any(counts):
        return False, "혜택과 공고가 0건이라 넣지 않았어요(필드 이름 확인 필요: tools/doctor.py)"
    dst.mkdir(parents=True, exist_ok=True)
    for p in files:
        tmp = dst / (p.name + ".tmp")
        shutil.copy2(p, tmp)
        os.replace(tmp, dst / p.name)
    return True, f"혜택 {counts[0]}건, 공고 {counts[1]}건"


def push_up(conf: dict, app: Path, log) -> int:
    """받은 자료를 깃허브에 올리고 앱을 다시 만들게 한다(mode=pc)."""
    import launch
    exe = launch.find_gh()
    if not exe:
        log("올리지 못함: 깃허브 프로그램(gh)이 없어요")
        return 4
    hub = launch.Hub(exe)
    launch.push_data(hub, conf["repo"], hub.me(), app / "data")
    hub.gh("workflow", "run", "app.yml", "-R", conf["repo"])
    log("깃허브에 올림: " + conf["repo"])
    return 0


def run(key: str | None, app: Path = APP, runner=subprocess.run, log=print, up=push_up) -> int:
    try:
        conf = json.loads((app / "tools" / "push.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        conf = {}
    if conf.get("repo") and conf.get("mode") != "pc":
        log("쉬어 감: 자료는 깃허브가 매일 받고 있어요")
        return 0
    if not key:
        log("건너뜀: 인증키(DATA_GO_KR_KEY)가 없어요")
        return 0
    env = dict(os.environ, DATA_GO_KR_KEY=key, PYTHONUTF8="1")
    r = runner([sys.executable, str(app / "tools" / "auto_update.py")], cwd=str(app), env=env,
               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=3000)
    for line in ((r.stdout or "") + "\n" + (r.stderr or "")).splitlines():
        if line.strip():
            log("  " + line.replace(key, "***"))
    if r.returncode != 0:
        log(f"실패: 자료 받기 종료 코드 {r.returncode}. 앱의 자료는 그대로예요")
        return r.returncode
    ok, msg = publish(app / "data", app / "dist" / "data")
    log(("갱신 완료: " if ok else "넣지 않음: ") + msg)
    if not ok:
        return 3
    return up(conf, app, log) if conf.get("repo") else 0


def main() -> int:
    logfile = APP / "tools" / "logs" / "daily.log"
    logfile.parent.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []

    def log(msg: str) -> None:
        lines.append(f"{_dt.datetime.now():%Y-%m-%d %H:%M} {msg}")

    try:
        code = run(read_key(), log=log)
    except Exception as e:  # 예약 작업은 화면이 없으니 이유를 기록에 남긴다
        log(f"실패: {type(e).__name__}")
        code = 1
    old = logfile.read_text(encoding="utf-8").splitlines() if logfile.exists() else []
    logfile.write_text("\n".join((old + lines)[-KEEP_LINES:]) + "\n", encoding="utf-8")
    return code


if __name__ == "__main__":
    sys.exit(main())
