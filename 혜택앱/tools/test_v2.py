"""v2 파이프라인 시험(SPEC_v2 D): doctor.py, fetch_winscore.py, build_data 가점 병합·--incremental, gov24 docsText.
네트워크 없음. 손으로 쓴 tools/fixtures/* 만 쓴다.
실행: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_data  # noqa: E402
import doctor  # noqa: E402
import fetch_gov24  # noqa: E402
import fetch_welfare_central  # noqa: E402
import fetch_winscore  # noqa: E402
import fetch_applyhome  # noqa: E402
import hk_common as H  # noqa: E402
import test_pipeline as TP  # noqa: E402  (FakeNet·픽스처 도우미 재사용. 클래스는 이 모듈 이름공간에 넣지 않아 중복 실행 없음)

FX = TP.FX
KEY = TP.KEY


def fxj(name: str):
    return json.loads((FX / name).read_bytes())


class V2Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="hk-v2-"))
        self.sleeps: list[float] = []

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def client(self, net) -> H.Client:
        return H.Client(key=KEY, opener=net, sleep=self.sleeps.append, log_dir=self.tmp / "logs", today="2026-12-09")


# ------------------------------------------------------------------ winscore
class TestWinscore(V2Base):
    def test_normalize(self):
        anns = fetch_applyhome.normalize({"detail": fxj("applyhome_detail.json")["data"], "models": {}})
        out = fetch_winscore.normalize({"score": fxj("winscore.json")["data"]}, announcements=anns)
        self.assertEqual([w["houseManageNo"] for w in out], ["2026000001", "2026000003"])
        a = out[0]
        self.assertEqual(a["name"], "시험용 서울 아파트")          # 공고에서 채움
        self.assertEqual(a["sido"], "서울특별시")
        self.assertEqual(a["rows"], [{"type": "084.9800A", "kind": "해당지역", "min": 60, "avg": 65.5, "max": 72},
                                     {"type": "059.9900A", "kind": "기타지역", "min": None, "avg": None, "max": 55}])
        self.assertIsNone(a["raw"])
        b = out[1]
        self.assertEqual((b["pblancNo"], b["sido"], b["name"]), ("2026000003", "부산광역시", "시험용 부산 단지"))
        self.assertEqual(b["rows"], [{"type": "101A", "kind": "해당지역", "min": 40, "avg": 45.25, "max": None}])
        self.assertEqual(set(a), {"houseManageNo", "pblancNo", "name", "sido", "rows", "raw"})

    def test_zero_rows_and_unnamed_dropped(self):
        raw = {"score": [
            {"HOUSE_MANAGE_NO": "1", "PBLANC_NO": "1", "HOUSE_TY": "84A", "RESIDE_SENM": "해당지역", "LWET_SCORE": "50", "AVRG_SCORE": "55", "TOP_SCORE": "60"},
            {"HOUSE_MANAGE_NO": "1", "PBLANC_NO": "1", "HOUSE_TY": "84A", "RESIDE_SENM": "기타지역", "LWET_SCORE": "0", "AVRG_SCORE": "0", "TOP_SCORE": "0"},
            {"HOUSE_MANAGE_NO": "2", "PBLANC_NO": "2", "HOUSE_TY": "59A", "RESIDE_SENM": "해당지역", "LWET_SCORE": "40", "AVRG_SCORE": "45", "TOP_SCORE": "50"}]}
        anns = [{"id": "applyhome:1:1", "name": "가 단지", "sido": "경기도"}]
        out = fetch_winscore.normalize(raw, announcements=anns)
        self.assertEqual([w["houseManageNo"] for w in out], ["1"])          # 이름 못 채운 2번은 뺌
        self.assertEqual([r["kind"] for r in out[0]["rows"]], ["해당지역"])  # 전부 0점 행은 뺌
        self.assertEqual(len(fetch_winscore.normalize(raw)), 2)             # 공고 목록 없이 부르면 그대로

    def test_to_score(self):
        self.assertEqual([fetch_winscore.to_score(x) for x in ["60", "65.50", 72, "-", "", None, "-3", True, "1,2"]],
                         [60, 65.5, 72, None, None, None, None, None, 12])

    def test_collect_via_client(self):
        net = TP.FakeNet([("getAptLttotPblancScore", [fx_bytes("winscore.json")])])
        out = fetch_winscore.collect(self.client(net), 2)
        self.assertEqual(len(out), 2)
        self.assertNotIn(KEY, net.urls[0])   # 인코딩된 키만 보냄(원문 아님) — 원문 키에 + / = 가 있어서 다름


def fx_bytes(name: str) -> bytes:
    return (FX / name).read_bytes()


# ------------------------------------------------------------------ build_data: winscore 병합·--incremental
class TestBuildV2(V2Base):
    NOW = "2026-12-09T04:00:00+09:00"

    def base(self):
        return {"applyhome": lambda: fetch_applyhome.collect(self.client(TP.applyhome_net()), 3),
                "gov24": lambda: fetch_gov24.collect(self.client(TP.gov24_net()), 3)}

    def test_winscore_merged_and_counted(self):
        cols = self.base()
        cols["winscore"] = lambda announcements=None: fetch_winscore.normalize({"score": fxj("winscore.json")["data"]}, announcements=announcements)
        code, meta = build_data.build(self.tmp / "data", cols, self.NOW)
        self.assertEqual(code, 0)
        w = json.loads((self.tmp / "data" / "winscores.json").read_text(encoding="utf-8"))
        self.assertEqual(len(w), 2)
        self.assertEqual(w[0]["name"], "시험용 서울 아파트")
        self.assertEqual(meta["counts"]["winscores"], 2)
        src = {s["id"]: s for s in json.loads((self.tmp / "data" / "meta.json").read_text(encoding="utf-8"))["sources"]}
        self.assertEqual(src["winscore"]["status"], "ok")
        self.assertTrue(src["winscore"]["url"].startswith("https://www.data.go.kr/"))

    def test_winscore_failure_does_not_fail_build_and_keeps_previous(self):
        cols = self.base()
        cols["winscore"] = lambda announcements=None: fetch_winscore.normalize({"score": fxj("winscore.json")["data"]})
        build_data.build(self.tmp / "data", cols, "2026-12-08T04:00:00+09:00")
        before = (self.tmp / "data" / "winscores.json").read_bytes()

        def boom(announcements=None):
            raise H.FetchError(H.mask(f"winscore 호출 실패(HTTP 500) serviceKey={KEY}", KEY))
        cols["winscore"] = boom
        code, meta = build_data.build(self.tmp / "data", cols, self.NOW)
        self.assertEqual(code, 0)
        self.assertEqual((self.tmp / "data" / "winscores.json").read_bytes(), before)
        s = meta["sources"][-1]
        self.assertEqual((s["id"], s["status"], s["usedPrevious"], s["count"]), ("winscore", "failed", True, 2))
        self.assertNotIn(KEY, json.dumps(meta, ensure_ascii=False))
        self.assertEqual(json.loads((self.tmp / "data" / "meta.json").read_text(encoding="utf-8"))["fetchedAt"], self.NOW)

    def test_winscore_any_exception_and_empty(self):
        cols = self.base()
        cols["winscore"] = lambda: (_ for _ in ()).throw(KeyError("필드"))   # 인자 없는 함수도 받음
        code, meta = build_data.build(self.tmp / "data", cols, self.NOW)
        self.assertEqual(code, 0)
        self.assertEqual(meta["sources"][-1]["status"], "failed")
        self.assertFalse((self.tmp / "data" / "winscores.json").exists())
        cols["winscore"] = lambda announcements=None: []
        code, meta = build_data.build(self.tmp / "data", cols, self.NOW)
        self.assertEqual((code, meta["sources"][-1]["status"], meta["counts"]["winscores"]), (0, "ok", 0))
        self.assertFalse((self.tmp / "data" / "winscores.json").exists())

    def test_without_winscore_collector_meta_unchanged_shape(self):
        code, meta = build_data.build(self.tmp / "data", self.base(), self.NOW)
        self.assertNotIn("winscore", [s["id"] for s in meta["sources"]])
        self.assertNotIn("winscores", meta["counts"])

    def test_main_accepts_winscore_and_incremental_flags(self):
        old = os.environ.pop(H.KEY_ENV, None)
        out, err = io.StringIO(), io.StringIO()
        try:
            from contextlib import redirect_stderr, redirect_stdout
            with redirect_stdout(out), redirect_stderr(err):
                code = build_data.main(["--out", str(self.tmp / "data"), "--only", "gov24,winscore", "--incremental"])
        finally:
            if old is not None:
                os.environ[H.KEY_ENV] = old
        self.assertEqual(code, 2)   # 키 없음 → 주 출처 전부 실패 → 파일 안 건드림
        self.assertFalse((self.tmp / "data" / "winscores.json").exists())


class TestIncremental(V2Base):
    def prev(self):
        """이전 스냅샷. 픽스처의 상세 수정일(11-25)이 목록 수정일(11-20)과 달라, 실제 API 처럼 목록 날짜와 같게 맞춘다."""
        out = fetch_gov24.collect(self.client(TP.gov24_net()), 3)
        for b in out:
            if b["id"] == "gov24:SVC001":
                b["modified"] = "2026-11-20"
        return out

    def test_unchanged_ids_rules(self):
        prev = self.prev()
        f = H.load_mapping("gov24")["fields"]
        rows = fxj("gov24_list.json")["data"]
        # SVC003: 수정일 없음 → 확인 불가라 '바뀜'. 이전 값이 '원문'(상세 못 받음)이어도 '바뀜'
        self.assertEqual(fetch_gov24.unchanged_ids(rows, prev, f), {"SVC001", "SVC002"})
        prev2 = [dict(b, textRestrictions=["원문"]) if b["id"] == "gov24:SVC002" else b for b in prev]
        self.assertEqual(fetch_gov24.unchanged_ids(rows, prev2, f), {"SVC001"})
        self.assertEqual(fetch_gov24.unchanged_ids(rows, None, f), set())

    def test_gov24_some_changed_few_pages_fetches_full(self):
        prev = self.prev()
        net = TP.gov24_net()
        raw = fetch_gov24.fetch(self.client(net), 3, previous=prev, incremental=True)
        self.assertEqual((raw["mode"], raw["reuse"]), ("full", []))   # 전체를 새로 받았으니 재사용 없음
        self.assertTrue(any("serviceDetail" in u for u in net.urls))

    def test_gov24_skip_when_all_same(self):
        rows = fxj("gov24_list.json")["data"][:2]
        listing = json.dumps({"_TEST_ONLY": True, "totalCount": 2, "data": rows}).encode("utf-8")
        prev = self.prev()
        net = TP.FakeNet([("serviceList", [listing])])   # 상세·조건 주소는 없음 → 부르면 404
        c = self.client(net)
        out = fetch_gov24.collect(c, 3, previous=prev, incremental=True)
        self.assertEqual(len(net.urls), 1)
        self.assertEqual([b["id"] for b in out], ["gov24:SVC001", "gov24:SVC002"])
        self.assertEqual(out[0], [b for b in prev if b["id"] == "gov24:SVC001"][0])   # 이전 정규화 결과 그대로
        self.assertNotIn("원문", out[0]["textRestrictions"])

    def test_gov24_per_id_when_few_changed(self):
        prev = self.prev()
        rows = fxj("gov24_list.json")["data"][:2]
        rows[1] = dict(rows[1], 수정일시="2026-12-05")   # SVC002 만 바뀜
        listing = json.dumps({"_TEST_ONLY": True, "totalCount": 2, "data": rows}).encode("utf-8")
        net = TP.FakeNet([("serviceList", [listing]), ("serviceDetail", [fx_bytes("gov24_detail.json")]),
                          ("supportConditions", [fx_bytes("gov24_cond.json")])])
        # 전체 페이지 호출(상세+조건 2회) 보다 바뀐 1건 × 2회가 적지 않으므로 전체로 받는다
        raw = fetch_gov24.fetch(self.client(net), 3, previous=prev, incremental=True)
        self.assertEqual(raw["mode"], "full")
        # 페이지가 많을 때(가정): 목록 1200건이면 전체 = 상세 3쪽 + 조건 3쪽 = 6회 > 바뀐 1건 × 2회 → 개별
        many = rows + [{"서비스ID": f"X{i:04d}", "서비스명": f"이름{i}", "수정일시": "2026-01-01"} for i in range(1200)]
        prev_many = prev + [{"id": f"gov24:X{i:04d}", "source": "gov24", "modified": "2026-01-01", "textRestrictions": []} for i in range(1200)]
        big = json.dumps({"_TEST_ONLY": True, "totalCount": len(many), "data": many}).encode("utf-8")
        net2 = TP.FakeNet([("serviceList", [big]), ("serviceDetail", [fx_bytes("gov24_detail.json")]),
                           ("supportConditions", [fx_bytes("gov24_cond.json")])])
        m = H.load_mapping("gov24")
        m["endpoints"]["list"]["size"] = 5000   # 시험 목록을 한 쪽에 다 받게(상세·조건은 500 그대로 → 전체면 3쪽씩)
        raw2 = fetch_gov24.fetch(self.client(net2), 3, mapping=m, previous=prev_many, incremental=True)
        self.assertEqual(raw2["mode"], "per-id")
        self.assertEqual(len(net2.urls), 3)   # 목록 1 + 상세 1 + 조건 1
        self.assertIn("%EC%84%9C%EB%B9%84%EC%8A%A4ID", net2.urls[1])   # cond[서비스ID::EQ] (인코딩)

    def test_incremental_off_is_unchanged_behavior(self):
        prev = self.prev()
        raw = fetch_gov24.fetch(self.client(TP.gov24_net()), 3, previous=prev, incremental=False)
        self.assertEqual((raw["mode"], raw["reuse"]), ("full", []))

    def test_welfare_reuses_previous_without_cache(self):
        lst = json.loads(fx_bytes("welfare_central_list.json"))["response"]["body"]["items"]["item"]
        mods = {str(H.pick(r, ["servId"])): H.parse_date(H.pick(r, ["svcfrstRegTs", "lastModYmd"])) for r in lst}
        sid = next(k for k, v in mods.items() if v)
        prev = [{"id": f"welfare_central:{sid}", "source": "welfare_central", "name": "이전 값", "modified": mods[sid], "textRestrictions": []}]
        net = TP.FakeNet([("NationalWelfarelistV001", [fx_bytes("welfare_central_list.json")]),
                          ("NationalWelfaredetailedV001", [fx_bytes("welfare_central_detail_WLF001.json")])])
        raw = fetch_welfare_central.fetch(self.client(net), 1, previous=prev, incremental=True, cache_dir=self.tmp)
        out = H.merge_reuse(fetch_welfare_central.normalize(raw), prev, raw["reuse"], "welfare_central")
        self.assertIn("이전 값", [b["name"] for b in out])
        self.assertFalse(any(f"servId={sid}" in u for u in net.urls))


# ------------------------------------------------------------------ gov24 docsText
class TestDocsText(unittest.TestCase):
    def test_docs_mapped(self):
        lst = [{"서비스ID": "S1", "서비스명": "가", "소관기관명": "보건복지부", "수정일시": "20261201"}]
        det = [{"서비스ID": "S1", "선정기준": "기준", "구비서류": "1. 신청서 2. 등본"}]
        out = fetch_gov24.normalize({"list": lst, "detail": det, "conditions": []})
        self.assertEqual(out[0]["docsText"], "1. 신청서 2. 등본")
        out2 = fetch_gov24.normalize({"list": lst, "detail": [], "conditions": []})
        self.assertEqual(out2[0]["docsText"], "")

    def test_mapping_has_docs_candidates(self):
        m = H.load_mapping("gov24")
        self.assertIn("구비서류", m["fields"]["docs"])


# ------------------------------------------------------------------ doctor
class TestDoctor(V2Base):
    def run_doctor(self, argv, **kw):
        out = io.StringIO()
        code = doctor.main(argv, out=out, data_dir=self.tmp / "data", **kw)
        return code, out.getvalue()

    def test_dry_without_key_never_calls_and_reports(self):
        old = os.environ.pop(H.KEY_ENV, None)
        try:
            code, text = self.run_doctor(["--dry"])
        finally:
            if old is not None:
                os.environ[H.KEY_ENV] = old
        self.assertEqual(code, 0)
        self.assertIn("없어요", text)
        self.assertIn("[좋음] gov24", text)
        self.assertIn("[좋음] winscore", text)
        self.assertIn("scholar", text)
        self.assertIn("아직 만든 데이터가 없어요", text)
        self.assertIn("--dry", text)

    def test_dry_with_key_prints_presence_only(self):
        old = os.environ.get(H.KEY_ENV)
        os.environ[H.KEY_ENV] = KEY
        try:
            code, text = self.run_doctor(["--dry"])
        finally:
            if old is None:
                os.environ.pop(H.KEY_ENV, None)
            else:
                os.environ[H.KEY_ENV] = old
        self.assertIn("있어요(값은 표시하지 않아요)", text)
        self.assertNotIn(KEY, text)
        self.assertNotIn("TestKey", text)

    def test_no_key_live_mode_skips_calls(self):
        old = os.environ.pop(H.KEY_ENV, None)
        try:
            code, text = self.run_doctor([])
        finally:
            if old is not None:
                os.environ[H.KEY_ENV] = old
        self.assertEqual(code, 1)
        self.assertIn("키가 없어 실제 호출을 건너뛰었어요", text)

    def test_analyze_found_missing_unused_empty_suggest(self):
        m = H.load_mapping("gov24")
        resp = {"list": fxj("gov24_list.json")["data"], "detail": fxj("gov24_detail.json")["data"], "conditions": fxj("gov24_cond.json")["data"]}
        # 실제 응답이 이름을 조금 다르게 준다고 가정: 수정일시 → 수정 일시, 새 필드 하나
        ren = lambda r: {("수정_일시" if k == "수정일시" else k): v for k, v in r.items()}
        resp["list"] = [dict(ren(r), 등록일시="2026-01-01") for r in resp["list"]]
        resp["detail"] = [ren(r) for r in resp["detail"]]
        rep = doctor.analyze("gov24", resp, m)
        found = {x["field"]: x for x in rep["found"]}
        self.assertEqual(found["name"]["name"], "서비스명")
        missing = {x["field"]: x for x in rep["missing"]}
        self.assertIn("modified", missing)
        self.assertIn("수정_일시", missing["modified"]["suggest"])
        self.assertIn("등록일시", rep["unused"])
        self.assertNotIn("JA0110", rep["unused"])   # 조건 코드는 '쓰지 않는 필드'로 나오지 않음
        self.assertIn("JA0301", rep["conditionsMissing"])
        self.assertEqual(rep["sample"], "시험용 청년 월세 지원")
        self.assertGreater(found["phone"]["emptyPct"], 0)
        text = "\n".join(doctor.render(rep))
        self.assertIn("매핑 수정 제안", text)
        self.assertIn('"수정_일시"', text)
        self.assertIn("못 찾은 앱 필드", text)

    def test_analyze_empty_response(self):
        rep = doctor.analyze("winscore", {"score": []}, H.load_mapping("winscore"))
        self.assertIn("응답에 항목이 없어요", "\n".join(doctor.render(rep)))

    def test_analyze_period_pairs(self):
        rep = doctor.analyze("applyhome", {"detail": fxj("applyhome_detail.json")["data"]}, H.load_mapping("applyhome"))
        names = {x["field"] for x in rep["found"]}
        self.assertIn("special.start", names)
        self.assertIn("rank1Area.end", names)
        self.assertEqual(rep["sample"], "시험용 서울 아파트")

    def test_live_with_fake_network_one_page_each_and_key_never_printed(self):
        net = TP.FakeNet([
            ("serviceList", [fx_bytes("gov24_list.json")]), ("serviceDetail", [fx_bytes("gov24_detail.json")]),
            ("supportConditions", [fx_bytes("gov24_cond.json")]),
            ("NationalWelfarelistV001", [fx_bytes("welfare_central_list.json")]),
            ("NationalWelfaredetailedV001", [fx_bytes("welfare_central_detail_WLF001.json")]),
            ("LcgvWelfarelist", [fx_bytes("welfare_local_list.json")]),
            ("LcgvWelfaredetailed", [fx_bytes("welfare_local_detail_LCL001.json")]),
            ("getAPTLttotPblancDetail", [fx_bytes("applyhome_detail.json")]),
            ("getAPTLttotPblancMdl", [fx_bytes("applyhome_models_2026000002.json")]),
            ("getAptLttotPblancScore", [TP.http_err(401)]),
        ])
        c = self.client(net)
        code, text = self.run_doctor(["--scholar-csv", str(FX / "scholar.csv")], client=c)
        self.assertEqual(code, 1)   # winscore 실패가 있으므로
        self.assertNotIn(KEY, text)
        self.assertIn("■ gov24", text)
        self.assertIn("■ winscore — 호출 실패", text)
        self.assertIn("활용신청", text)
        self.assertIn("■ scholar", text)
        self.assertIn("샘플 1건(이름): 시험용 청년 월세 지원", text)
        for u in net.urls:
            self.assertTrue("page=1" in u or "pageNo=1" in u or "servId=" in u or "HOUSE_MANAGE_NO" in u, u)
        self.assertLessEqual(len(net.urls), 3 + 2 + 2 + 2 + 4)   # 출처별 1페이지(+상세 1건), winscore 는 재시도 없음(401)
        self.assertEqual(c.calls, len(net.urls))

    def test_unknown_source(self):
        code, text = self.run_doctor(["--only", "nope", "--dry"])
        self.assertEqual(code, 1)
        self.assertIn("알 수 없는 출처", text)

    def test_suggest(self):
        self.assertEqual(doctor.suggest(["SVC_NM"], ["svc_nm", "전혀다름"]), ["svc_nm"])
        self.assertEqual(doctor.suggest(["서비스명"], []), [])


class TestNewFixturesMarked(unittest.TestCase):
    def test_winscore_fixture_is_test_only(self):
        self.assertIs(fxj("winscore.json").get("_TEST_ONLY"), True)


if __name__ == "__main__":
    unittest.main()
