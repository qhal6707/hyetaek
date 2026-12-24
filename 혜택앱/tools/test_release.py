"""자료 연결 도우미·출시 점검 시험(네트워크 없음)."""
import datetime as dt
import tempfile
import unittest
from pathlib import Path

import connect
import launch
import release_check as R


class ConnectTest(unittest.TestCase):
    def test_clean_key(self):
        self.assertEqual(connect.clean_key('  "' + "Ab3+/=" * 8 + '" \n'), "Ab3+/=" * 8)
        for bad in ("", "짧아요", "abc", "x" * 19, "키 " * 20, "a b" * 20):
            self.assertIsNone(connect.clean_key(bad))


class ReleaseTest(unittest.TestCase):
    def make(self, html):
        d = Path(tempfile.mkdtemp())
        for f in R.FILES:
            (d / f).write_text("{}", encoding="utf-8")
        (d / "index.html").write_text(html, encoding="utf-8")
        return d

    def state(self, d, today=dt.date(2026, 12, 17)):
        return {n: s for s, n, _ in R.check_dist(d, today)}

    def test_good_and_warnings(self):
        s = self.state(self.make('<script>window.HK_SITE={"url":"","contact":""};</script> CHECKED = "2026-12-17"'))
        self.assertEqual((s["필요한 파일"], s["시험용 자료 없음"], s["문의처"], s["공공데이터 자료"], s["상황별 안내 확인일"]), ("통과", "통과", "권장", "권장", "통과"))

    def test_demo_build_blocked(self):
        self.assertEqual(self.state(self.make("[시험용] 가상 단지"))["시험용 자료 없음"], "막음")
        self.assertEqual(self.state(self.make("(시험용 원문) 예시"))["시험용 자료 없음"], "막음")
        # 실제 정부 자료 문장(2026-12-18 정부24)은 막지 않는다
        self.assertEqual(self.state(self.make("연구시험용/견본용 의약외품"))["시험용 자료 없음"], "통과")

    def test_external_and_old_guide(self):
        s = self.state(self.make('<script src="https://cdn.example.com/a.js"></script> CHECKED = "2026-01-01"'))
        self.assertEqual((s["바깥에서 불러오는 파일 없음"], s["상황별 안내 확인일"]), ("막음", "권장"))


class FakeHub:
    def __init__(self, default, names):
        self.default, self.names, self.calls = default, names, []

    def gh(self, *a, stdin=None, ok=True):
        self.calls.append(" ".join(a))
        if "--jq" in a:
            return (0, self.default) if ".default_branch" in a else (0, self.names)
        return 0, ""


class LaunchTest(unittest.TestCase):
    def test_main_becomes_default(self):
        """자료 가지가 기본으로 잡히면 main 으로 되돌리고 공개를 허용한다(2026-12-24 첫 출시 때 멈춘 원인)."""
        h = FakeHub("data", "data")
        launch.use_main(h, "me/app")
        self.assertIn("repo edit me/app --default-branch main", h.calls)
        self.assertTrue(any("POST" in c and c.endswith("name=main") for c in h.calls))
        h = FakeHub("main", "main")
        launch.use_main(h, "me/app")
        self.assertEqual(len(h.calls), 2)   # 이미 맞으면 읽기만 한다


if __name__ == "__main__":
    unittest.main()
