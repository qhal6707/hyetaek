"""출시 도우미. 앱 폴더의 '출시하기.cmd' 를 두 번 누르면 이 파일이 돈다. 처음 올리기와 고친 앱 다시 올리기가 같다.

하는 일: 점검 → 깃허브 로그인 확인 → 공개 저장소 만들기(처음만) → 인증키를 저장소 비밀 칸에 넣기 → 올리기 → 주소 열기
        → 깃허브 서버에서 공공데이터 접속이 되는지 시험 → 안 되면 이 PC가 매일 대신 올리는 방식으로 바꿀지 묻기.
- 올리기 전에 무엇이 공개되는지 보여 주고 '올리기'라고 직접 적어야 진행한다.
- 인증키·내 폴더 이름·이메일이 올릴 파일에 들어 있으면 멈춘다. 커밋에는 깃허브가 주는 비공개용 메일 주소를 쓴다.
- python tools/launch.py --export 폴더 : 올릴 파일만 만들어 보기(인터넷 안 씀)"""
from __future__ import annotations

import datetime as _dt
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

import daily_update
import hk_common as H
import release_check

APP = H.APP
CONF = APP / "tools" / "push.json"          # {repo, mode: server|pc}. 이 PC에만 둔다
SITE = APP / "ui" / "site.json"
SKIP_DIRS = {"__pycache__", "raw", "cache", "logs", "shots", "data", "dist", "node_modules", ".git", ".github"}
SKIP_FILES = {"push.json", "report.json", "이어서하기.md", "SPEC.md", "SPEC_v2.md", "README.md", "API_V2.md"}   # 내부 메모와 설명서는 올리지 않는다
README = """# 혜택챙김

내 조건으로 추려 보는 혜택·청약 일정. 민간이 만든 참고용 무료 도구이고, 정부나 공공기관이 만들거나 보증하지 않습니다.

- 입력한 내용은 쓰는 사람의 브라우저에만 저장됩니다(서버로 보내지 않음).
- 자료는 공공데이터포털에서 매일 자동으로 받습니다. 최종 판단은 소관 기관이 합니다.
- 자동 실행: `.github/workflows/app.yml`
"""


# ---------------------------------------------------------------- 올릴 파일 만들기
def export(dst: Path) -> list[Path]:
    """저장소에 올릴 것만 dst 에 복사한다. 앱이 폴더 밖에서 쓰는 청약가점/logic.js 도 같은 자리 관계로 넣는다."""
    def copy(src: Path, rel: Path) -> None:
        (dst / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst / rel)
        out.append(dst / rel)
    out: list[Path] = []
    for top in ("build.py", "core", "ui", "tools", "fixtures-dev"):
        p = APP / top
        for f in [p] if p.is_file() else sorted(x for x in p.rglob("*") if x.is_file()):
            rel = f.relative_to(APP)
            if f.name in SKIP_FILES or f.suffix in (".pyc", ".tmp", ".log") or SKIP_DIRS & set(rel.parts[:-1]):
                continue
            copy(f, Path("혜택앱") / rel)
    copy(APP.parent / "청약가점" / "logic.js", Path("청약가점/logic.js"))
    for f in sorted((APP / "tools" / ".github" / "workflows").glob("*.yml")):
        copy(f, Path(".github/workflows") / f.name)
    (dst / "README.md").write_text(README, encoding="utf-8")
    (dst / ".gitignore").write_text("혜택앱/data/\n혜택앱/dist/\n__pycache__/\nlogs/\ncache/\nraw/\n*.tmp\n", encoding="utf-8")
    return out + [dst / "README.md", dst / ".gitignore"]


MAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")


def private_hits(files: list[Path], root: Path, key: str | None, allow: str = "") -> list[str]:
    """올리면 안 되는 것: 인증키, 이 PC의 사용자 폴더, 이메일(문의처로 직접 적은 것과 깃허브 로봇 주소는 괜찮음)."""
    home, out = Path.home(), []
    needles = [(str(home), "내 폴더 이름"), (home.as_posix(), "내 폴더 이름")] + ([(key, "인증키")] if key else [])
    for f in files:
        if f.suffix in (".png", ".ico"):
            continue
        t = f.read_text(encoding="utf-8", errors="ignore")
        out += [f"{f.relative_to(root)}: {why}" for s, why in needles if s and s in t]
        out += [f"{f.relative_to(root)}: 이메일" for m in set(MAIL.findall(t)) if m != allow and not m.endswith(("users.noreply.github.com", "example.com", "example.invalid", ".local"))]
    return sorted(set(out))


# ---------------------------------------------------------------- 깃허브
class Hub:
    """gh·git 부르기. 시험에서는 run 을 바꿔 끼운다."""

    def __init__(self, exe: str = "gh", run=subprocess.run, remote=None):
        self.exe, self._run = exe, run
        self.remote = remote or (lambda repo: f"https://github.com/{repo}.git")

    def gh(self, *args: str, stdin: str | None = None, ok: bool = True) -> tuple[int, str]:
        r = self._run([self.exe, *args], capture_output=True, text=True, encoding="utf-8", errors="replace", input=stdin)
        if ok and r.returncode:
            raise RuntimeError(f"gh {args[0]} {args[1] if len(args) > 1 else ''}: {H.mask((r.stderr or r.stdout).strip())[:300]}")
        return r.returncode, (r.stdout or "").strip()

    def git(self, cwd: Path, *args: str, ok: bool = True) -> tuple[int, str]:
        auth = ["-c", "credential.helper=", "-c", f"credential.helper=!'{Path(self.exe).as_posix()}' auth git-credential"]   # 내 git 설정은 바꾸지 않는다
        r = self._run(["git", *auth, "-c", "core.autocrlf=false", "-c", "core.quotepath=false", *args], cwd=str(cwd), capture_output=True, text=True, encoding="utf-8", errors="replace")
        if ok and r.returncode:
            raise RuntimeError(f"git {args[0]}: {H.mask((r.stderr or r.stdout).strip())[:300]}")
        return r.returncode, (r.stdout or "").strip()

    def me(self) -> tuple[str, str]:
        u = json.loads(self.gh("api", "user")[1])
        return u["login"], f"{u['id']}+{u['login']}@users.noreply.github.com"


def rmtree(p: Path) -> None:
    shutil.rmtree(p, onexc=lambda f, x, e: (os.chmod(x, stat.S_IWRITE), f(x))) if sys.version_info >= (3, 12) else shutil.rmtree(p, ignore_errors=True)


def push_tree(hub: Hub, tree: Path, repo: str, branch: str, who: tuple[str, str], msg: str, fresh: bool = False) -> bool:
    """tree 의 내용을 branch 에 올린다. fresh=True 면 이력 없이 덮어쓴다(자료용). 바뀐 게 없으면 False."""
    hub.git(tree, "init", "-q", "-b", branch)
    hub.git(tree, "remote", "add", "origin", hub.remote(repo))
    if not fresh and hub.git(tree, "fetch", "-q", "--depth=1", "origin", branch, ok=False)[0] == 0:
        hub.git(tree, "reset", "-q", "FETCH_HEAD")   # 지난번에 올린 것 위에 이번 내용만 얹는다
    hub.git(tree, "add", "-A")
    if hub.git(tree, "diff", "--cached", "--quiet", ok=False)[0] == 0:
        return False
    hub.git(tree, "-c", f"user.name={who[0]}", "-c", f"user.email={who[1]}", "commit", "-q", "-m", msg)
    hub.git(tree, "push", "-q", *(["-f"] if fresh else []), "origin", f"HEAD:{branch}")
    return True


def push_data(hub: Hub, repo: str, who: tuple[str, str], data: Path) -> None:
    """이 PC가 받은 자료를 data 브랜치에 올린다(이력 없이 마지막 것만)."""
    tmp = Path(tempfile.mkdtemp(prefix="hk-data-"))
    try:
        for f in data.glob("*.json"):
            if "_TEST_ONLY" in f.read_text(encoding="utf-8", errors="ignore")[:4000]:
                raise RuntimeError("시험용 자료는 올리지 않아요")
            shutil.copy2(f, tmp / f.name)
        push_tree(hub, tmp, repo, "data", who, f"자료 {_dt.date.today().isoformat()}", fresh=True)
    finally:
        rmtree(tmp)


def use_main(hub: Hub, repo: str) -> None:
    """앱 가지(main)를 기본으로 두고 공개를 허용한다.
    자료(data)를 먼저 올리면 깃허브가 data 를 기본으로 잡아 공개·매일 실행이 모두 막힌다(2026-12-24 첫 출시 때 실제로 멈춤)."""
    if hub.gh("api", f"repos/{repo}", "--jq", ".default_branch")[1] != "main":
        hub.gh("repo", "edit", repo, "--default-branch", "main")
    path = f"repos/{repo}/environments/github-pages/deployment-branch-policies"
    code, names = hub.gh("api", path, "--jq", ".branch_policies[].name", ok=False)
    if code == 0 and "main" not in names.split():
        hub.gh("api", "-X", "POST", path, "-f", "name=main", ok=False)


def wait_run(hub: Hub, repo: str, workflow: str, after: str, sleep=time.sleep, tries: int = 180) -> str:
    """after(UTC) 뒤에 시작한 실행이 끝날 때까지 기다린다 → 'success' | 'failure' | … | 'timeout'"""
    for i in range(tries):
        rows = json.loads(hub.gh("run", "list", "-R", repo, "--workflow", workflow, "--limit", "5", "--json", "status,conclusion,createdAt")[1] or "[]")
        rows = [r for r in rows if r["createdAt"] >= after]
        if rows and rows[0]["status"] == "completed":
            return rows[0]["conclusion"]
        if i % 6 == 5:
            print("  아직 도는 중이에요...")
        sleep(10)
    return "timeout"


def utc_now() -> str:
    return _dt.datetime.now(_dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def site_ok(url: str, sleep=time.sleep) -> bool:
    for _ in range(12):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "hk-launch/1"}), timeout=20) as r:   # noqa: S310
                if r.status == 200 and "혜택챙김" in r.read(200000).decode("utf-8", "ignore"):
                    return True
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        sleep(10)
    return False


# ---------------------------------------------------------------- 순서
def find_gh() -> str | None:
    cands = [shutil.which("gh"), r"C:\Program Files\GitHub CLI\gh.exe", str(Path.home() / r"AppData\Local\Programs\GitHub CLI\gh.exe")]
    return next((c for c in cands if c and Path(c).is_file()), None)


def ask(q: str, default: str = "") -> str:
    return input(q).strip() or default


def good_contact(v: str) -> bool:
    return not v or bool(MAIL.fullmatch(v)) or bool(re.fullmatch(r"https://[^\s\"'<>]+", v))


def launch() -> int:
    print("혜택챙김 출시하기\n" + "-" * 34)
    key = daily_update.read_key()
    if not key:
        print("아직 인증키가 없어요. 먼저 '자료연결.cmd' 를 두 번 눌러 인증키를 연결하세요.")
        return 1
    meta = H.read_json(APP / "data" / "meta.json", {}) or {}
    if not meta.get("counts", {}).get("benefits"):
        print("받아 둔 혜택 자료가 없어요. 먼저 '자료연결.cmd' 를 끝까지 마쳐 주세요.")
        return 1
    print("[1/6] 앱을 점검할게요.")
    if subprocess.run([sys.executable, "build.py"], cwd=str(APP), stdout=subprocess.DEVNULL).returncode or release_check.main():
        print("막는 문제가 있어 멈췄어요. 위 내용을 클로드에게 보여 주세요.")
        return 1
    if not shutil.which("git"):
        print("git 프로그램이 없어요. https://git-scm.com 에서 설치한 뒤 다시 눌러 주세요.")
        return 1
    exe = find_gh()
    if not exe:
        print("\n[2/6] 깃허브 공식 프로그램(GitHub CLI)이 필요해요. 윈도우의 공식 설치 도구(winget)로 받아요.")
        if ask("지금 설치할까요? (y=예, 엔터=그만) ").lower() != "y":
            return 1
        subprocess.run(["winget", "install", "--id", "GitHub.cli", "-e", "--source", "winget"])
        exe = find_gh()
        if not exe:
            print("설치가 끝나지 않았어요. 창을 닫고 다시 눌러 주세요.")
            return 1
    hub = Hub(exe)
    if hub.gh("auth", "status", "--hostname", "github.com", ok=False)[0]:
        print("\n[2/6] 깃허브에 로그인할게요(계정이 없으면 열리는 화면에서 만들 수 있어요). 화면에 나오는 8자리 코드를 브라우저에 넣으세요.")
        if subprocess.run([exe, "auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--scopes", "workflow"]).returncode:
            return 1
    login, mail = hub.me()
    conf = H.read_json(CONF, {}) or {}
    first = not conf.get("repo")
    site = H.read_json(SITE, {}) or {}
    if first:
        print(f"\n[3/6] 정할 것 두 가지예요. 앱 주소는 https://{login.lower()}.github.io/이름/ 이 돼요(깃허브 아이디가 주소에 보여요).")
        name = ask("이름(영문 소문자·숫자·-, 엔터=hyetaek): ", "hyetaek")
        while not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,38}", name):
            name = ask("영문 소문자·숫자·- 만 쓸 수 있어요: ", "hyetaek")
        contact = ask("문의 받을 이메일이나 https 주소(앱에 그대로 공개돼요. 엔터=비워 두기): ", site.get("contact", ""))
        while not good_contact(contact):
            contact = ask("이메일이나 https:// 로 시작하는 주소여야 해요(엔터=비워 두기): ")
        conf = {"repo": f"{login}/{name}", "mode": "server"}
        site["contact"] = contact
        if hub.gh("repo", "view", conf["repo"], ok=False)[0] == 0 and ask(f"{conf['repo']} 저장소가 이미 있어요. 거기에 올릴까요? (y=예, 엔터=그만) ").lower() != "y":
            return 1
    repo = conf["repo"]
    url = f"https://{repo.split('/')[0].lower()}.github.io/{repo.split('/')[1]}"
    print(f"\n[4/6] 올리기 전 확인\n  앱 주소: {url}/\n  저장소: {repo} (공개. 앱 코드와 받은 공공데이터를 누구나 볼 수 있어요)\n  문의처: {site.get('contact') or '비워 둠'}"
          "\n  공개되지 않는 것: 인증키(깃허브 비밀 칸에만), 내 폴더 이름, 작업 기록\n  비용: 없음. 판매용 사이트로는 쓸 수 없어요(깃허브 규정).")
    if ask("진행하려면 '올리기' 라고 적고 엔터를 누르세요: ") != "올리기":
        print("그만뒀어요. 아무것도 올리지 않았어요.")
        return 1
    site.update(url=url, built=_dt.date.today().isoformat())
    SITE.write_text(json.dumps(site, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    tree = Path(tempfile.mkdtemp(prefix="hk-app-"))
    try:
        hits = private_hits(export(tree), tree, key, site.get("contact", ""))
        if hits:
            print("올리면 안 되는 내용이 들어 있어 멈췄어요:\n  " + "\n  ".join(hits[:10]))
            return 1
        print("\n[5/6] 올릴게요.")
        if hub.gh("repo", "view", repo, ok=False)[0]:
            hub.gh("repo", "create", repo, "--public", "--description", "내 조건으로 추려 보는 혜택·청약 일정(민간이 만든 참고용 무료 도구)")
        hub.gh("secret", "set", "DATA_GO_KR_KEY", "-R", repo, stdin=key)
        CONF.write_text(json.dumps(conf, ensure_ascii=False, indent=1), encoding="utf-8")
        push_data(hub, repo, (login, mail), APP / "data")   # 이미 받은 자료로 바로 시작한다(같은 날 두 번 받아 한도를 넘기지 않게)
        started = utc_now()
        pushed = push_tree(hub, tree, repo, "main", (login, mail), f"혜택챙김 {site['built']}")
    finally:
        rmtree(tree)
    use_main(hub, repo)   # Pages 를 켜기 전에 해야 'main 만 공개 가능' 규칙이 바르게 잡힌다
    if hub.gh("api", "-X", "POST", f"repos/{repo}/pages", "-f", "build_type=workflow", ok=False)[0]:
        hub.gh("api", "-X", "PUT", f"repos/{repo}/pages", "-f", "build_type=workflow", ok=False)
    use_main(hub, repo)   # Pages 를 켤 때 생긴 규칙에도 main 이 들어 있는지 한 번 더
    if not pushed:
        hub.gh("workflow", "run", "app.yml", "-R", repo)
    print("  깃허브가 앱을 만들어 올리는 중이에요. 몇 분 걸려요.")
    res = wait_run(hub, repo, "app.yml", started)
    if res != "success":   # 처음에는 '올리기 허용' 설정보다 실행이 먼저 끝날 수 있어 한 번 더 한다
        started = utc_now()
        hub.gh("workflow", "run", "app.yml", "-R", repo)
        res = wait_run(hub, repo, "app.yml", started)
    if res != "success":
        print(f"올리기가 끝나지 않았어요({res}). https://github.com/{repo}/actions 화면을 클로드에게 보여 주세요.")
        return 1
    print(f"  올라갔어요: {url}/" if site_ok(url + "/") else f"  올렸지만 아직 열리지 않아요. 몇 분 뒤 열어 보세요: {url}/")
    webbrowser.open(url + "/")
    if conf.get("mode") != "pc":
        print("\n[6/6] 깃허브 서버에서 공공데이터에 접속되는지 시험할게요.")
        started = utc_now()
        hub.gh("workflow", "run", "check.yml", "-R", repo)
        if wait_run(hub, repo, "check.yml", started) == "success":
            print("  됩니다. 이제 매일 새벽 깃허브가 알아서 갱신해요. 이 PC는 꺼져 있어도 돼요.")
        else:
            print("  깃허브 서버에서는 접속이 안 되거나 일부가 막혔어요.")
            if ask("  이 PC가 켜질 때마다 자료를 받아 대신 올리게 할까요? (엔터=예, n=아니오) ").lower() != "n":
                conf["mode"] = "pc"
                hub.gh("variable", "set", "HK_FETCH", "-R", repo, "--body", "pc")
                CONF.write_text(json.dumps(conf, ensure_ascii=False, indent=1), encoding="utf-8")
                print("  바꿨어요. PC를 켠 날마다 자동으로 올려요.")
    print("\n끝났어요. 앱을 고친 뒤에는 이 파일을 다시 누르면 새 버전이 올라가요.")
    return 0


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["--export"] and len(argv) == 2:
        dst = Path(argv[1])
        files = export(dst)
        hits = private_hits(files, dst, daily_update.read_key(), (H.read_json(SITE, {}) or {}).get("contact", ""))
        print(f"올릴 파일 {len(files)}개 → {dst}\n" + ("올리면 안 되는 내용:\n  " + "\n  ".join(hits) if hits else "개인 정보·인증키 없음"))
        return 1 if hits else 0
    return launch()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        print("\n그만뒀어요.")
        sys.exit(1)
    except RuntimeError as e:
        print(f"\n멈췄어요: {H.mask(e)}\n이 글을 클로드에게 보여 주세요(인증키는 나오지 않아요).")
        sys.exit(1)
