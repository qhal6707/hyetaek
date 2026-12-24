"""공공데이터 인증키 연결 도우미(한 번만). 앱 폴더의 '자료연결.cmd' 를 두 번 누르면 이 파일이 돈다.

하는 일: 인증키 입력(화면에 안 보임) → 내 윈도우 계정의 환경변수 DATA_GO_KR_KEY 에 저장 → 출처별 점검(doctor.py)
        → 자료 받기(auto_update.py) → 앱 만들기(build.py) → 미리보기 열기. 그다음 인터넷에 올리기는 '출시하기.cmd'.
- 키는 파일·화면·기록에 남기지 않는다. 인터넷에 올리는 일(배포)은 하지 않는다.
- python tools/connect.py --check : 키를 묻지 않고 지금 상태만 본다."""
from __future__ import annotations

import getpass
import os
import re
import socket
import subprocess
import sys
import time
import webbrowser
from pathlib import Path

import daily_update

APP = Path(__file__).resolve().parent.parent
NAME = "DATA_GO_KR_KEY"


def clean_key(raw: str) -> str | None:
    """앞뒤 공백·따옴표를 떼고 모양만 본다(맞는 키인지는 점검에서 확인). 이상하면 None."""
    k = (raw or "").strip().strip("\"'").strip()
    return k if re.fullmatch(r"[A-Za-z0-9+/=%_-]{20,200}", k) else None


def save_key(key: str) -> None:
    """윈도우 사용자 환경변수에 저장. 명령줄에 키를 넘기지 않으려고 레지스트리에 바로 쓴다."""
    if os.name != "nt":
        return
    import ctypes
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment", 0, winreg.KEY_SET_VALUE) as h:
        winreg.SetValueEx(h, NAME, 0, winreg.REG_SZ, key)
    ctypes.windll.user32.SendMessageTimeoutW(0xFFFF, 0x001A, 0, "Environment", 0x0002, 3000, None)


def run(args: list[str], key: str | None) -> int:
    env = dict(os.environ, PYTHONUTF8="1")
    if key:
        env[NAME] = key
    return subprocess.run([sys.executable, *args], cwd=str(APP), env=env).returncode


def preview() -> None:
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    p = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "--directory", str(APP / "dist")],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(0.8)
        webbrowser.open(f"http://127.0.0.1:{port}/")
        input("\n브라우저에 앱이 열렸어요. 다 봤으면 여기서 엔터를 누르세요(미리보기가 꺼져요). ")
    finally:
        p.terminate(); p.wait(5)


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    key = daily_update.read_key()
    if "--check" in argv:
        print("인증키: " + ("저장돼 있어요(값은 보여 주지 않아요)" if key else "아직 없어요"))
        return run(["tools/doctor.py", "--dry"], key)
    print("혜택챙김 자료 연결\n" + "-" * 34)
    if key and input("저장된 인증키가 있어요. 그대로 쓸까요? (엔터=예, n=새로 입력) ").strip().lower() == "n":
        key = None
    if not key:
        print("data.go.kr → 마이페이지 → 인증키를 복사해 여기에 붙여 넣고 엔터를 누르세요.\n붙여 넣어도 화면에는 아무것도 보이지 않아요(정상이에요). 붙여넣기는 마우스 오른쪽 버튼이에요.")
        for _ in range(3):
            key = clean_key(getpass.getpass("인증키: "))
            if key:
                break
            print("인증키 모양이 아니에요. 처음부터 끝까지 복사됐는지 보고 다시 넣어 주세요.")
        if not key:
            return 1
        save_key(key)
        print("내 윈도우 계정에 저장했어요. 다음부터는 묻지 않아요.")
    print("\n[1/3] 출처마다 조금씩 받아 점검할게요.")
    if run(["tools/doctor.py"], key) != 0:
        print("\n점검에서 걸린 곳이 있어요(위에 어디인지 나와요). 활용신청을 막 했다면 실제로 열릴 때까지 시간이 걸릴 수 있어요.")
        print("당첨 가점처럼 선택으로 둔 자료만 걸렸다면 그대로 진행해도 괜찮아요.")
        if input("받을 수 있는 자료만 받아 볼까요? (엔터=예, n=나중에) ").strip().lower() == "n":
            return 1
    print("\n[2/3] 자료를 받을게요. 처음에는 오래 걸릴 수 있어요. 창을 닫지 마세요.")
    if run(["tools/auto_update.py"], key) != 0:
        print("\n자료를 받지 못했어요. 앱은 그대로예요. 위 내용을 클로드에게 보여 주세요(인증키는 나오지 않아요).")
        return 1
    print("\n[3/3] 앱을 만들게요.")
    if run(["build.py"], None) != 0:
        return 1
    preview()
    print("\n자료 연결이 끝났어요. 앱이 마음에 들면 '출시하기.cmd' 를 두 번 눌러 인터넷에 올릴 수 있어요.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        print("\n그만뒀어요.")
        sys.exit(1)
