"""자동 갱신 시험(네트워크 없음): 문지기, 실패 일수, 알림, 법령 대조, 역할 나누기, 출시 도우미(가짜 깃허브 + 진짜 git)."""
from __future__ import annotations

import io
import json
import shutil
import subprocess
import tempfile
import types
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

import alerts as A
import auto_update as U
import build_data as B
import daily_update as D
import guard
import hk_common as H
import launch as L
import law_watch as W

INFO = {"checked": "2026-12-17", "sources": ["주민등록법 제16조·제40조", "복지로", "정부24 행복출산 · 아동수당법 제10조"], "fixed": [], "incomeYears": [2026, 2027]}


def ben(n, start=0, **kw):
    return [{"id": f"gov24:{i}", "source": "gov24", "name": f"혜택 {i}", "agency": "기관", "summary": "설명", "applyUrl": "https://a.go.kr", **kw} for i in range(start, start + n)]


def silent(fn, *a, **k):
    with redirect_stdout(io.StringIO()) as o:
        r = fn(*a, **k)
    return r, o.getvalue()


class Tmp(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(L.rmtree, self.dir)


class Guard(Tmp):
    def test_rules(self):
        ok = lambda o, n, h=None, d="2027-01-01", s="gov24": guard.check(s, o, n, h, d)
        self.assertTrue(ok([], [])[0]); self.assertTrue(ok([], ben(3))[0]); self.assertTrue(ok(ben(100), ben(60))[0])
        self.assertFalse(ok(ben(3), [])[0], "0건은 언제나 막는다")
        self.assertTrue(ok(ben(10), ben(2))[0], "원래 적으면 비율로 보지 않는다")
        self.assertFalse(ok(ben(100), ben(40))[0])
        good, why, _ = ok(ben(100), ben(100, agency=""))
        self.assertFalse(good); self.assertIn("비었어요", why)
        anns = [{"id": str(i), "name": "a", "sido": "서울특별시", "noticeUrl": "https://x", "winnerDate": "2027-01-01"} for i in range(50)]
        self.assertTrue(ok(anns, anns[:15], s="applyhome")[0], "공고는 들쭉날쭉해도 된다"); self.assertFalse(ok(anns, anns[:5], s="applyhome")[0])

    def test_accepts_after_five_days_of_same_level(self):
        held, got = None, []
        for day, n in (("01", 40), ("01", 40), ("02", 41), ("03", 10), ("04", 10), ("05", 11), ("06", 10), ("07", 10)):
            good, _, held = guard.check("gov24", ben(100), ben(n), held, "2027-01-" + day); got.append(good)
        self.assertEqual(got, [False] * 7 + [True], "같은 날은 하루로 세고, 건수가 또 바뀌면 다시 센다")

    def test_build_keeps_old_and_remembers_hold(self):
        C = lambda n: {"gov24": lambda: ben(n)}
        B.build(self.dir, C(100), "2027-01-01T05:00:00+09:00")
        for day in range(2, 6):
            code, meta = B.build(self.dir, C(30), f"2027-01-0{day}T05:00:00+09:00")
            self.assertEqual(code, 2); self.assertEqual(len(H.read_json(self.dir / "benefits.json")), 100)
            self.assertEqual(H.read_json(self.dir / "meta.json")["fetchedAt"][:10], "2027-01-01", "받은 날짜를 속이지 않는다")
        code, meta = B.build(self.dir, C(30), "2027-01-06T05:00:00+09:00")
        self.assertEqual((code, len(H.read_json(self.dir / "benefits.json"))), (0, 30))
        self.assertNotIn("held", next(s for s in meta["sources"] if s["id"] == "gov24"))

    def test_truncated_is_reported(self):
        ep = {"url": "https://x", "size": 2, "item_keys": ["data"]}
        page = json.dumps({"data": [{"a": 1}, {"a": 2}], "totalCount": 5000}).encode()
        c = H.Client(key="k" * 20, opener=lambda u: page, log_dir=self.dir)
        c.paged(ep, "gov24", 25); self.assertEqual(c.truncated, {"gov24": (50, 5000)})
        c.truncated.clear(); c.paged(ep, "gov24", 5); self.assertEqual(c.truncated, {}, "시험 삼아 조금 받을 때는 조용히")


class Update(Tmp):
    def go(self, day, statuses, error="HTTP 500", **kw):
        def fetcher():
            H.write_json_atomic(self.dir / "_fetch.json", {"sources": {k: {"status": v, "error": error if v == "failed" else None} for k, v in statuses.items()}, "truncated": {}})
            return 2 if all(v == "failed" for v in statuses.values()) else 0
        now = H._dt.datetime.fromisoformat(day + "T05:17:00+09:00")
        with mock.patch.object(H, "now_kst", lambda: now):
            code = U.run(self.dir, fetcher=fetcher, watcher=lambda out, log: {}, info=INFO, log=lambda *_: None, sleep=lambda s: None, **kw)
        return code, H.read_json(self.dir / "_state.json")

    def test_alert_only_after_three_days_and_clears(self):
        bad = {s: "failed" for s in U.MAIN}
        for d in ("2027-01-01", "2027-01-02", "2027-01-02"):
            code, st = self.go(d, bad); self.assertEqual((code, st["alerts"]), (2, []))
        code, st = self.go("2027-01-03", bad, error="API 오류 31 EXPIRED")
        self.assertEqual([a["id"] for a in st["alerts"]], ["fetch-2027-01-01"]); self.assertIn("활용 기간을 연장", st["alerts"][0]["body"])
        self.assertEqual(self.go("2027-01-04", bad)[1]["alerts"][0]["id"], "fetch-2027-01-01", "이어지는 동안 같은 알림")
        self.assertEqual(self.go("2027-01-05", dict(bad, gov24="ok"))[1]["alerts"][0]["title"].count("정부 혜택"), 0)
        self.assertEqual(self.go("2027-01-06", {s: "ok" for s in U.MAIN})[1]["alerts"], [])

    def test_optional_source_waits_longer(self):
        for i in range(1, 8):
            _, st = self.go(f"2027-01-0{i}", {"gov24": "ok", "winscore": "failed"})
            self.assertEqual(len(st["alerts"]), 1 if i == 7 else 0)

    def test_min_hours_skips_fetch(self):
        H.write_json_atomic(self.dir / "meta.json", {"fetchedAt": "2027-01-01T01:00:00+09:00"})
        self.assertEqual(self.go("2027-01-01", {"gov24": "failed"}, min_hours=8)[0], 0); self.assertFalse((self.dir / "_fetch.json").exists())

    def test_calendar_alerts(self):
        ids = lambda today, **kw: [a["id"] for a in U.alerts({}, {}, kw.pop("law", {}), dict(INFO, **kw), today)]
        self.assertEqual(ids("2027-06-01"), []); self.assertEqual(ids("2027-08-20"), ["income-2028", "guide-2026-12-17"])
        self.assertEqual(ids("2027-03-01", fixed=[{"id": "x", "t": "장학금", "date": "2027-02-01"}]), ["fixed"])
        self.assertEqual(ids("2027-03-01", law={"changed": [{"law": "주민등록법", "articles": ["제16조"], "ef": "2027-02-01"}]}), ["law-주민등록법-2027-02-01"])
        self.assertEqual(ids("2027-03-01", law={"misses": 5, "checkedAt": "2027-02-01T00:00:00"}), ["law-miss-2027-02-01"])


class Issues(unittest.TestCase):
    def test_create_once_and_close(self):
        bot = {"login": "app/github-actions", "is_bot": True}
        issues = [{"number": 1, "state": "OPEN", "body": "x <!-- hk:old -->", "author": bot}, {"number": 2, "state": "CLOSED", "body": "<!-- hk:b -->", "author": bot},
                  {"number": 3, "state": "OPEN", "body": "<!-- hk:a -->", "author": {"login": "stranger", "is_bot": False}}]
        calls = []
        def call(args):
            calls.append(args); return json.dumps(issues) if args[1] == "list" else ""
        self.assertEqual(A.sync([{"id": "a", "title": "가", "body": "serviceKey=SECRET123"}, {"id": "b", "title": "나", "body": ""}], call), (1, 1))
        made = next(c for c in calls if c[1] == "create"); self.assertIn("[자동 알림] 가", made); self.assertNotIn("SECRET123", " ".join(made))
        self.assertEqual([c[2] for c in calls if c[1] == "close"], ["1"], "남이 만든 이슈는 건드리지 않는다")


class Law(Tmp):
    PAGE = '<input type="hidden" name="lsiSeq" value="{seq}"/><p>[시행 {ef}] [법률 제1호]</p>'
    BODY = "<p>제1조(목적) " + "이 법은 시험이다. " * 250 + "</p><p>제16조(거주지의 이동) ① {a}</p><p>제16조의2(통보) 딴 얘기</p><p>제40조(과태료) 제16조 (괄호) 5만원</p><p>부칙</p><p>제1조(시행일) 공포한 날</p>"

    def site(self, ver):
        def fetch(url):
            if "lsInfoR" in url:
                self.bodies += 1
                return self.BODY.format(a=ver["a"])
            if ver.get("down"):
                raise OSError("닫힘")
            return self.PAGE.format(seq=ver["seq"], ef=ver["ef"])
        return fetch

    def test_refs(self):
        r = W.refs(INFO["sources"] + ["상속세 및 증여세법 제67조 · 지방세법 제20조", "주민등록법 제40조·제41조"])
        self.assertEqual(r["주민등록법"], ["제16조", "제40조", "제41조"]); self.assertEqual(r["아동수당법"], ["제10조"]); self.assertEqual(r["지방세법"], ["제20조"])
        self.assertNotIn("복지로", r); self.assertIn("주택공급에 관한 규칙", r); self.assertEqual(W.EXTRA["주택공급에 관한 규칙"][0], "제2조")

    def test_article_and_change(self):
        self.bodies = 0
        v1 = {"seq": "1", "ef": "2026. 1. 2.", "a": "14일 이내"}; t = {"주민등록법": ["제16조", "제40조"]}
        base = {"laws": {"주민등록법": W.snapshot("주민등록법", t["주민등록법"], self.site(v1))}}
        go = lambda v, seen=None: W.watch(t, base, "2027-01-01T00:00:00+09:00", self.site(v), lambda s: None, seen)
        self.bodies = 0; res, _ = go(v1); self.assertEqual((res["changed"], res["failed"], self.bodies), ([], [], 0), "같은 판이면 본문을 받지 않는다")
        res, _ = go(dict(v1, seq="2", ef="2027. 1. 1.", a="14일  이내")); self.assertEqual(res["changed"], [], "다른 조문만 바뀐 개정은 조용히")
        v3 = {"seq": "3", "ef": "2027. 2. 1.", "a": "30일 이내"}
        res, seen = go(v3); self.assertEqual(res["changed"], [{"law": "주민등록법", "articles": ["제16조"], "ef": "2027-02-01"}])
        self.bodies = 0; go(v3, seen); self.assertEqual(self.bodies, 0)
        res, seen2 = go(dict(v3, down=True), seen); self.assertEqual((len(res["failed"]), len(res["changed"])), (1, 1), "잠깐 안 열려도 표시는 남는다"); self.assertEqual(seen2, seen)

    def test_broken_site_does_not_move_checked_date(self):
        H.write_json_atomic(self.dir / "lawwatch.json", {"checkedAt": "2027-01-01T00:00:00+09:00", "changed": []})
        def down(u): raise OSError("x")
        with mock.patch.object(W, "guide_info", lambda: INFO):
            res = W.run(self.dir, True, down, lambda s: None, lambda *_: None)
        self.assertEqual((res["checkedAt"][:10], res["misses"]), ("2027-01-01", 1))

    @unittest.skipUnless(shutil.which("node"), "node 없음")
    def test_baseline_covers_every_source(self):
        base = H.read_json(W.BASE)["laws"]; info = W.guide_info()
        for law, arts in W.refs(info["sources"]).items():
            self.assertTrue(set(arts) <= set(base.get(law, {}).get("articles", {})), law + " 기준이 없어요: python tools/law_watch.py --accept")
        self.assertGreaterEqual(max(info["incomeYears"]), 2027)


class Roles(Tmp):
    def app(self, conf):
        for n, v in (("meta.json", {}), ("benefits.json", [{"id": "a"}]), ("announcements.json", [])):
            H.write_json_atomic(self.dir / "data" / n, v)
        H.write_json_atomic(self.dir / "tools" / "push.json", conf)

    def test_server_mode_rests_and_pc_mode_pushes(self):
        ran, ups = [], []
        runner = lambda a, **k: (ran.append(a), types.SimpleNamespace(returncode=0, stdout="", stderr=""))[1]
        up = lambda conf, app, log: (ups.append(conf["repo"]), 0)[1]
        self.app({"repo": "a/b", "mode": "server"}); self.assertEqual(D.run("k", self.dir, runner, lambda *_: None, up), 0); self.assertEqual((ran, ups), ([], []))
        self.app({"repo": "a/b", "mode": "pc"}); self.assertEqual(D.run("k", self.dir, runner, lambda *_: None, up), 0); self.assertEqual((len(ran), ups), (1, ["a/b"]))


class FakeHub(L.Hub):
    """깃허브 대신 로컬 폴더에 올린다. git 은 진짜로 돌린다."""

    def __init__(self, bare: Path):
        super().__init__("gh", remote=lambda repo: str(bare)); self.bare, self.calls, self.exists, self.secret = bare, [], False, None

    def gh(self, *args, stdin=None, ok=True):
        self.calls.append(" ".join(args))
        if args[:2] == ("repo", "view"):
            return (0 if self.exists else 1), ""
        if args[:2] == ("repo", "create"):
            self.exists = True; subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.bare)], check=True)
        if args[:2] == ("secret", "set"):
            self.secret = stdin
        if args[:2] == ("api", "user"):
            return 0, json.dumps({"login": "Tester", "id": 7})
        if args[:2] == ("run", "list"):
            return 0, json.dumps([{"status": "completed", "conclusion": self.result(args), "createdAt": "2099-01-01T00:00:00Z"}])
        return 0, ""

    def result(self, args):
        return "failure" if "check.yml" in args else "success"


@unittest.skipUnless(shutil.which("git") and (H.APP / "tools" / ".github").is_dir(), "올리는 PC에서만(서버에는 원본 폴더가 없다)")
class Launch(Tmp):
    KEY = "AbCd1234" * 6

    def git(self, *a):
        return subprocess.run(["git", "-c", "core.quotepath=false", "--git-dir", str(self.dir / "r.git"), *a], capture_output=True, text=True, encoding="utf-8").stdout

    def flow(self, answers, hub):
        site, conf = self.dir / "site.json", self.dir / "push.json"
        if not site.exists():
            site.write_text("{}", encoding="utf-8")
        real = L.H.read_json
        data = {"counts": {"benefits": 5}}
        ps = [mock.patch.object(L, "SITE", site), mock.patch.object(L, "CONF", conf), mock.patch.object(L, "Hub", lambda exe: hub), mock.patch.object(L, "find_gh", lambda: "gh"),
              mock.patch.object(L.daily_update, "read_key", lambda: self.KEY), mock.patch.object(L.release_check, "main", lambda: 0), mock.patch.object(L.webbrowser, "open", lambda u: None),
              mock.patch.object(L, "site_ok", lambda u: True), mock.patch.object(L.H, "read_json", lambda p, d=None: data if Path(p).name == "meta.json" else real(p, d)),
              mock.patch.object(L, "push_data", lambda h, r, w, d: h.calls.append("push-data")), mock.patch("builtins.input", lambda q="": answers.pop(0))]
        real_run = subprocess.run
        ps.append(mock.patch.object(L.subprocess, "run", lambda a, **k: types.SimpleNamespace(returncode=0) if a[1:2] == ["build.py"] else real_run(a, **k)))
        for p in ps: p.start()
        try:
            return silent(L.launch)
        finally:
            for p in ps: p.stop()

    def test_stops_without_typed_consent(self):
        hub = FakeHub(self.dir / "r.git")
        code, out = self.flow(["", "", "y"], hub)
        self.assertEqual(code, 1); self.assertIn("아무것도 올리지 않았어요", out); self.assertFalse(any(c.startswith(("repo create", "secret")) for c in hub.calls))

    def test_first_and_second_launch(self):
        hub = FakeHub(self.dir / "r.git")
        contact = (H.read_json(L.SITE, {}) or {}).get("contact") or "https://forms.example.com/x"   # 이미 출시해 실제 문의처가 들어 있어도 시험이 같은 값으로 돈다
        code, out = self.flow(["my-app", contact, "올리기", ""], hub)
        self.assertEqual(code, 0, out); self.assertNotIn(self.KEY, out); self.assertNotIn(self.KEY, " ".join(hub.calls)); self.assertEqual(hub.secret, self.KEY)
        files = self.git("ls-tree", "-r", "--name-only", "main").splitlines()
        for f in ("혜택앱/build.py", "청약가점/logic.js", ".github/workflows/app.yml", ".github/workflows/check.yml", "혜택앱/ui/assets/og.png", "혜택앱/tools/law_baseline.json"):
            self.assertIn(f, files)
        self.assertEqual(len(files), len(L.export(self.dir / "again")), "무시 목록 때문에 빠지는 파일이 없어야 한다")
        self.assertFalse([f for f in files if "push.json" in f or "logs/" in f or f.endswith("이어서하기.md") or "/data/" in f])
        self.assertIn("7+Tester@users.noreply.github.com", self.git("log", "-1", "--format=%ae", "main"))
        self.assertEqual(H.read_json(self.dir / "push.json"), {"repo": "Tester/my-app", "mode": "pc"}, "서버 접속이 안 되면 이 PC가 맡는다")
        self.assertIn("variable set HK_FETCH -R Tester/my-app --body pc", hub.calls)
        self.assertEqual(H.read_json(self.dir / "site.json")["url"], "https://tester.github.io/my-app")
        code, out = self.flow(["올리기"], hub)   # 두 번째: 이름·문의처를 다시 묻지 않고, 바뀐 게 없으면 실행만 다시
        self.assertEqual(code, 0, out); self.assertEqual(self.git("rev-list", "--count", "main").strip(), "1"); self.assertIn("workflow run app.yml -R Tester/my-app", hub.calls)

    def test_data_branch_has_no_history(self):
        hub = FakeHub(self.dir / "r.git"); hub.gh("repo", "create"); d = self.dir / "data"; d.mkdir()
        for i in range(2):
            (d / "meta.json").write_text(json.dumps({"i": i}), encoding="utf-8"); L.push_data(hub, "a/b", ("t", "t@users.noreply.github.com"), d)
        self.assertEqual(self.git("rev-list", "--count", "data").strip(), "1"); self.assertIn('"i": 1', self.git("show", "data:meta.json"))
        (d / "meta.json").write_text('{"_TEST_ONLY": true}', encoding="utf-8")
        with self.assertRaises(RuntimeError): L.push_data(hub, "a/b", ("t", "t"), d)

    def test_private_hits(self):
        mail = "me@" + "gmail.com"
        f = self.dir / "a.js"; f.write_text(f"x {Path.home().as_posix()} {self.KEY} {mail} ok@example.com", encoding="utf-8")
        self.assertEqual(len(L.private_hits([f], self.dir, self.KEY)), 3); self.assertEqual(len(L.private_hits([f], self.dir, None, mail)), 1)
        files = L.export(self.dir / "exp"); self.assertEqual(L.private_hits(files, self.dir / "exp", None, (H.read_json(L.SITE, {}) or {}).get("contact", "")), [])

    def test_contact(self):
        self.assertTrue(all(L.good_contact(x) for x in ("", "a@" + "b.co", "https://x.y/z"))); self.assertFalse(any(L.good_contact(x) for x in ("a b", "http://x", 'https://x"y')))


if __name__ == "__main__":
    unittest.main()
