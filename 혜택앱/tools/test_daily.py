import json
import tempfile
import types
import unittest
from pathlib import Path

import daily_update as D


class DailyUpdate(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.app = Path(self.tmp.name)
        (self.app / "data").mkdir()
        self.logs = []

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, benefits, anns, meta=None):
        for name, value in (("meta.json", meta or {}), ("benefits.json", benefits), ("announcements.json", anns)):
            (self.app / "data" / name).write_text(json.dumps(value), encoding="utf-8")

    def runner(self, code, out=""):
        return lambda *a, **k: types.SimpleNamespace(returncode=code, stdout=out, stderr="")

    def published(self):
        return (self.app / "dist" / "data" / "benefits.json").exists()

    def test_no_key_does_nothing(self):
        def boom(*a, **k):
            raise AssertionError("호출하면 안 돼요")
        self.assertEqual(D.run(None, self.app, boom, self.logs.append), 0)
        self.assertFalse(self.published())

    def test_success_publishes_and_masks_key(self):
        self.write([{"id": "a"}], [])
        self.assertEqual(D.run("SECRET", self.app, self.runner(0, "url?serviceKey=SECRET"), self.logs.append), 0)
        self.assertTrue(self.published())
        self.assertNotIn("SECRET", "\n".join(self.logs))

    def test_meta_is_written_last(self):
        self.write([{"id": "a"}], [{"id": "x"}])
        order = []
        real = D.os.replace
        D.os.replace = lambda s, d: (order.append(Path(d).name), real(s, d))
        try:
            D.publish(self.app / "data", self.app / "dist" / "data")
        finally:
            D.os.replace = real
        self.assertEqual(order[-1], "meta.json")

    def test_failed_fetch_keeps_old(self):
        self.write([{"id": "a"}], [])
        self.assertEqual(D.run("k", self.app, self.runner(2), self.logs.append), 2)
        self.assertFalse(self.published())

    def test_empty_result_is_not_published(self):
        self.write([], [])
        self.assertEqual(D.run("k", self.app, self.runner(0), self.logs.append), 3)
        self.assertFalse(self.published())

    def test_test_only_is_not_published(self):
        self.write([{"id": "a"}], [], meta={"_TEST_ONLY": True})
        self.assertEqual(D.run("k", self.app, self.runner(0), self.logs.append), 3)
        self.assertFalse(self.published())


if __name__ == "__main__":
    unittest.main()
