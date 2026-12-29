"""파이프라인 시험(네트워크 없음, 손으로 쓴 tools/fixtures/* 만 사용).
실행: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_data  # noqa: E402
import fetch_applyhome  # noqa: E402
import fetch_gov24  # noqa: E402
import fetch_scholar  # noqa: E402
import fetch_welfare_central  # noqa: E402
import fetch_welfare_local  # noqa: E402
import hk_common as H  # noqa: E402
import probe  # noqa: E402

FX = Path(__file__).resolve().parent / "fixtures"
KEY = "TestKey+/=ABCdef0123456789"   # 가짜 키(마스킹 확인용)


import audience  # noqa: E402
from pathlib import Path as _P  # noqa: E402
audience._MANUAL = _P("없음.json")      # 손으로 넣는 안내 카드는 test_audience 에서 따로 본다


def fx(name: str) -> bytes:
    return (FX / name).read_bytes()


class FakeNet:
    """URL 에 들어 있는 글자로 응답을 고른다. 응답이 Exception 이면 던진다. 리스트면 차례로 쓴다."""

    def __init__(self, routes: list):
        self.routes = routes
        self.urls: list[str] = []

    def __call__(self, url: str) -> bytes:
        self.urls.append(url)
        for sub, resp in self.routes:
            if sub in url:
                if isinstance(resp, list):
                    resp = resp.pop(0) if len(resp) > 1 else resp[0]
                if isinstance(resp, BaseException):
                    raise resp
                return resp
        raise urllib.error.HTTPError(url, 404, "not found", {}, None)


def http_err(code: int) -> urllib.error.HTTPError:
    return urllib.error.HTTPError("https://x/?serviceKey=" + KEY, code, "err", {}, None)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="hk-test-"))
        self.sleeps: list[float] = []

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def client(self, net: FakeNet) -> H.Client:
        return H.Client(key=KEY, opener=net, sleep=self.sleeps.append, log_dir=self.tmp / "logs", today="2026-12-09")


# ------------------------------------------------------------------ 공통 도구
class TestMask(unittest.TestCase):
    def test_service_key_param_masked(self):
        s = H.mask(f"GET https://apis.data.go.kr/x?serviceKey={KEY}&pageNo=1 실패", key=KEY)
        self.assertNotIn(KEY, s)
        self.assertIn("serviceKey=***", s)
        self.assertIn("pageNo=1", s)

    def test_raw_and_encoded_key_masked(self):
        import urllib.parse
        enc = urllib.parse.quote(KEY, safe="")
        s = H.mask(f"키 {KEY} / 인코딩 {enc}", key=KEY)
        self.assertNotIn(KEY, s)
        self.assertNotIn(enc, s)

    def test_env_key_masked(self):
        old = os.environ.get(H.KEY_ENV)
        os.environ[H.KEY_ENV] = "ENVKEY987654321"
        try:
            self.assertEqual(H.mask("x ENVKEY987654321 y"), "x *** y")
        finally:
            if old is None:
                del os.environ[H.KEY_ENV]
            else:
                os.environ[H.KEY_ENV] = old

    def test_missing_key_message(self):
        old = os.environ.pop(H.KEY_ENV, None)
        try:
            with self.assertRaises(H.FetchError) as cm:
                H.get_key()
            self.assertIn("DATA_GO_KR_KEY", str(cm.exception))
        finally:
            if old is not None:
                os.environ[H.KEY_ENV] = old


class TestDates(unittest.TestCase):
    def test_parse_date_variants(self):
        for s in ["2026-12-09", "2026.12.9", "2026/12/09", "20261209", "2026-12-09 10:00:00", "2026년 12월 9일", "20261209153000"]:
            self.assertEqual(H.parse_date(s), "2026-12-09", s)
        for s in [None, "", "2026-02-30", "상시", "99"]:
            self.assertIsNone(H.parse_date(s), s)

    def test_deadline(self):
        d = H.parse_deadline("2026.01.01 ~ 2026.12.31")
        self.assertEqual((d["type"], d["start"], d["end"]), ("date", "2026-01-01", "2026-12-31"))
        self.assertEqual(H.parse_deadline("상시신청")["type"], "always")
        self.assertEqual(H.parse_deadline("연중")["type"], "always")
        self.assertEqual(H.parse_deadline("예산 소진 시까지")["type"], "unknown")
        self.assertEqual(H.parse_deadline("출생일로부터 1년 이내")["type"], "unknown")
        self.assertEqual(H.parse_deadline("")["type"], "unknown")
        d = H.parse_deadline("2026. 12. 20.까지")
        self.assertEqual((d["start"], d["end"]), (None, "2026-12-20"))
        d = H.parse_deadline("2026-12-20부터")
        self.assertEqual((d["start"], d["end"]), ("2026-12-20", None))
        d = H.parse_deadline(None, "20260101", "99991231")
        self.assertEqual((d["type"], d["end"]), ("always", None))
        d = H.parse_deadline(None, "20260101", "20261231")
        self.assertEqual((d["type"], d["start"], d["end"]), ("date", "2026-01-01", "2026-12-31"))

    def test_period(self):
        self.assertEqual(H.parse_period("2026-12-14 ~ 2026-12-15"), {"start": "2026-12-14", "end": "2026-12-15"})
        self.assertEqual(H.parse_period("2026-12-14", "2026-12-16"), {"start": "2026-12-14", "end": "2026-12-16"})
        self.assertEqual(H.parse_period("2026-12-14"), {"start": "2026-12-14", "end": None})
        self.assertEqual(H.parse_period(None, None), {"start": None, "end": None})


class TestRegion(unittest.TestCase):
    CASES = ["서울", "서울시", "서울특별시", "서울 강남구", "서울특별시강남구", "경기", "경기도", "전북", "전라북도", "전북특별자치도",
             "강원", "강원도", "강원특별자치도", "세종", "세종시", "제주", "제주도", "광주", "광주시", "경기 광주시", "부산광역시교육청", "보건복지부", "",
             "전남광주통합특별시", "전남광주통합특별시 광양시", "전남광주통합특별시교육청", "전남광주통합특별시경제진흥상생일자리재단",
             "전남광주", "전남", "(재)달성교육재단", "동해시시설관리공단"]

    def test_local_agency_loose(self):
        # 2026-12-18 실제 정부24 응답에 있던 지역 기관 이름
        cases = {"경기도의료원": "경기도", "전남신용보증재단": "전라남도", "재단법인전북특별자치도평생교육장학진흥원": "전북특별자치도",
                 "인천교통공사": "인천광역시", "전남광주통합특별시 광양시": "전남광주통합특별시", "서울특별시 종로구": "서울특별시",
                 "시흥도시공사": None, "광주도시관리공사": None, "(재)달성교육재단": None}
        for name, want in cases.items():
            self.assertEqual(H.sido_of_local_agency(name), want, name)

    def test_fill_by_sigungu(self):
        import fetch_gov24 as G
        R = lambda s, g: {"region": {"sido": s, "sigungu": g}}
        known = [R("경기도", "안성시"), R("서울특별시", "중구"), R("대구광역시", "중구"), R("서울특별시", "용산구")]
        a, b, c = {"agency": "안성시시설관리공단", **R(None, None)}, {"agency": "중구시설관리공단", **R(None, None)}, {"agency": "(재)용산구장학재단", **R(None, None)}
        d, e = {"agency": "시흥도시공사", **R(None, None)}, {"agency": "고성문화재단", **R(None, None)}
        known += [R("경기도", "시흥시"), R("강원특별자치도", "고성군"), R("경상남도", "고성군")]
        G._fill_by_sigungu(known + [a, b, c, d, e], [a, b, c, d, e])
        self.assertEqual(d["region"], {"sido": "경기도", "sigungu": "시흥시"})
        self.assertEqual(e["region"], {"sido": None, "sigungu": None})      # 고성군은 강원·경남 둘 다
        self.assertEqual(a["region"], {"sido": "경기도", "sigungu": "안성시"})
        self.assertEqual(b["region"], {"sido": None, "sigungu": None})      # 중구는 여러 시도에 있어 비워 둔다
        self.assertEqual(c["region"], {"sido": "서울특별시", "sigungu": "용산구"})

    def test_fill_sigungu_from_name(self):
        import build_data as B
        R = lambda name, s, g=None: {"name": name, "region": {"sido": s, "sigungu": g}}
        a, b, c = R("안성시 무연고 사망자 관리(장제인건비)", "경기도"), R("광산구 공영주차장 이용요금 감면", "전남광주통합특별시"), R("세종시 정장대여 지원", "세종특별자치시")
        d, e, f = R("중구 어르신 지원", "경기도"), R("수원시 청년 지원", "경기도", "용인시"), R("경기도 청년 노동자 통장", "경기도")
        self.assertEqual(B.fill_sigungu_from_name([a, b, c, d, e, f]), 2)
        self.assertEqual(a["region"]["sigungu"], "안성시")
        self.assertEqual(b["region"]["sigungu"], "광산구")        # 통합 시도는 옛 광주·전남 목록으로
        self.assertIsNone(c["region"]["sigungu"])                   # 세종은 시군구가 하나뿐
        self.assertIsNone(d["region"]["sigungu"])                   # 경기도에 중구 없음
        self.assertEqual(e["region"]["sigungu"], "용인시")          # 이미 있으면 그대로
        self.assertIsNone(f["region"]["sigungu"])

    def test_basic(self):
        self.assertEqual(H.normalize_sido("전라북도"), "전북특별자치도")
        self.assertEqual(H.normalize_sido("강원"), "강원특별자치도")
        self.assertIsNone(H.normalize_sido("광주시"))
        self.assertEqual(H.sido_of_agency("경기도 수원시"), "경기도")
        self.assertIsNone(H.sido_of_agency("서울지방고용노동청"))
        self.assertEqual(H.sigungu_of_agency("경기도 수원시"), "수원시")
        self.assertIsNone(H.sigungu_of_agency("보건복지부 노인정책과"))

    @unittest.skipUnless(shutil.which("node"), "node 없음")
    def test_same_as_core_region_js(self):
        core = Path(__file__).resolve().parent.parent / "core" / "region.js"
        js = ("const R=require(process.argv[1]);const c=JSON.parse(process.argv[2]);"
              "console.log(JSON.stringify(c.map(x=>[R.normalizeSido(x),R.sidoOfAgency(x)])))")
        r = subprocess.run(["node", "-e", js, str(core), json.dumps(self.CASES, ensure_ascii=False)], capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        expected = [[H.normalize_sido(x), H.sido_of_agency(x)] for x in self.CASES]
        self.assertEqual(json.loads(r.stdout), expected)


class TestPickAndMisc(unittest.TestCase):
    def test_pick_order_and_blank(self):
        self.assertEqual(H.pick({"a": "", "b": " x "}, ["a", "b"]), "x")
        self.assertEqual(H.pick({"a": None}, ["a"], "d"), "d")
        self.assertEqual(H.pick({"a": 0}, "a"), 0)
        self.assertIsNone(H.pick(None, ["a"]))

    def test_http_url(self):
        self.assertEqual(H.http_url("www.example.com"), "https://www.example.com")
        self.assertIsNone(H.http_url("javascript:alert(1)"))
        self.assertEqual(H.http_url("http://a.kr"), "http://a.kr")

    def test_restrictions(self):
        rt = H.load_mapping("restrictions")["keywords"]
        self.assertEqual(H.find_restrictions("재산 1억 이하, 기준 중위소득 60%", rt, False), ["재산", "소득"])
        self.assertEqual(H.find_restrictions("기준 중위소득 60%", rt, True), [])
        self.assertEqual(H.find_restrictions("근로자 누구나", rt, False), [])


# ------------------------------------------------------------------ 호출기
class TestClient(Base):
    def test_retry_429_then_ok_with_backoff(self):
        net = FakeNet([("x.test", [http_err(429), http_err(503), b'{"data":[]}'])])
        body = self.client(net).get("https://x.test/a", {"p": 1}, "t")
        self.assertEqual(body, b'{"data":[]}')
        self.assertEqual(self.sleeps, [1, 2])

    def test_max_3_retries_then_masked_error(self):
        net = FakeNet([("x.test", [http_err(500)])])
        with self.assertRaises(H.FetchError) as cm:
            self.client(net).get("https://x.test/a", {}, "t")
        self.assertEqual(len(net.urls), 4)          # 처음 1 + 재시도 3
        self.assertEqual(self.sleeps, [1, 2, 4])
        self.assertNotIn(KEY, str(cm.exception))
        self.assertIn("HTTP 500", str(cm.exception))

    def test_404_no_retry(self):
        net = FakeNet([("x.test", [http_err(404)])])
        with self.assertRaises(H.FetchError):
            self.client(net).get("https://x.test/a", {}, "t")
        self.assertEqual(len(net.urls), 1)
        self.assertEqual(self.sleeps, [])

    def test_network_error_text_with_key_is_masked(self):
        net = FakeNet([("x.test", [urllib.error.URLError(f"bad host for ?serviceKey={KEY}")])])
        with self.assertRaises(H.FetchError) as cm:
            self.client(net).get("https://x.test/a", {}, "t")
        self.assertNotIn(KEY, str(cm.exception))

    def test_key_sent_encoded_and_call_log(self):
        net = FakeNet([("x.test", [b"{}"])])
        c = self.client(net)
        c.get("https://x.test/a", {"page": 1}, "gov24")
        c.get("https://x.test/a", {"page": 2}, "gov24")
        self.assertIn("serviceKey=TestKey%2B%2F%3DABC", net.urls[0])
        log = json.loads((self.tmp / "logs" / "calls-2026-12-09.json").read_text(encoding="utf-8"))
        self.assertEqual(log, {"gov24": 2, "_total": 2})

    def test_api_error_payloads(self):
        with self.assertRaises(H.FetchError):
            H.check_api_error({"code": -4, "msg": "등록되지 않은 인증키"})
        with self.assertRaises(H.FetchError):
            H.check_api_error({"response": {"header": {"resultCode": "30", "resultMsg": "SERVICE_KEY_IS_NOT_REGISTERED_ERROR"}}})
        xml = H.parse_payload("<OpenAPI_ServiceResponse><cmmMsgHeader><returnReasonCode>30</returnReasonCode><returnAuthMsg>SERVICE KEY IS NOT REGISTERED</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>")
        with self.assertRaises(H.FetchError):
            H.check_api_error(xml)
        H.check_api_error({"response": {"header": {"resultCode": "00"}}})   # 정상은 통과

    def test_pagination_and_max_pages(self):
        ep = {"url": "https://x.test/list", "page_param": "page", "size_param": "perPage", "size": 2, "item_keys": ["data"]}
        pages = {1: [{"a": 1}, {"a": 2}], 2: [{"a": 3}, {"a": 4}], 3: [{"a": 5}]}

        def opener(url):
            p = int(url.split("page=")[1].split("&")[0])
            return json.dumps({"totalCount": 5, "data": pages.get(p, [])}).encode()
        c = H.Client(key=KEY, opener=opener, sleep=lambda s: None, log_dir=self.tmp / "logs", today="2026-12-09")
        self.assertEqual(len(c.paged(ep, "t", 10)), 5)
        self.assertEqual(len(c.paged(ep, "t", 2)), 4)    # --max-pages 보호

    def test_xml_items(self):
        xml = H.parse_payload("<wantedList><totalCount>2</totalCount><servList><servId>A</servId><servNm>가</servNm></servList>"
                              "<servList><servId>B</servId><servNm>나</servNm><applmetList><x>1</x></applmetList><applmetList><x>2</x></applmetList></servList></wantedList>")
        items, total = H.extract_items(xml, ["servList"])
        self.assertEqual(total, 2)
        self.assertEqual([i["servId"] for i in items], ["A", "B"])
        self.assertEqual(items[1]["applmetList"], [{"x": "1"}, {"x": "2"}])


# ------------------------------------------------------------------ 출처별 정규화
def gov24_net() -> FakeNet:
    return FakeNet([("serviceList", [fx("gov24_list.json")]), ("serviceDetail", [fx("gov24_detail.json")]),
                    ("supportConditions", [fx("gov24_cond.json")])])


class TestGov24(Base):
    def test_normalize(self):
        out = fetch_gov24.collect(self.client(gov24_net()), 5)
        self.assertEqual([b["id"] for b in out], ["gov24:SVC001", "gov24:SVC002", "gov24:SVC003"])
        b1, b2, b3 = out
        self.assertEqual(b1["tags"]["ageMin"], 19)
        self.assertEqual(b1["tags"]["ageMax"], 34)
        self.assertIsNone(b1["tags"]["gender"])                  # 남녀 둘 다 Y → 제한 없음
        self.assertEqual(b1["tags"]["incomeBands"], ["b50", "b75", "b100"])
        self.assertEqual(b1["tags"]["household"], ["no_house"])
        self.assertEqual(b1["textRestrictions"], ["재산"])        # 소득 구간이 구조화돼 '소득'은 빠짐
        self.assertIn("(상세)", b1["criteriaText"])             # 상세 값 우선
        self.assertEqual(b1["applyUrl"], "https://www.example.go.kr/apply/SVC001")
        self.assertTrue(b1["online"])
        self.assertEqual(b1["deadline"], {"type": "date", "start": "2026-01-01", "end": "2026-12-31", "raw": "2026.01.01 ~ 2026.12.31"})
        self.assertEqual(b1["region"], {"sido": None, "sigungu": None})
        self.assertEqual(b1["modified"], "2026-11-25")
        self.assertEqual(b2["region"], {"sido": "경기도", "sigungu": "수원시"})
        self.assertEqual(b2["deadline"]["type"], "always")
        self.assertEqual(b2["tags"]["gender"], "F")
        self.assertEqual((b2["tags"]["ageMin"], b2["tags"]["ageMax"]), (None, None))
        self.assertEqual(b2["tags"]["status"], ["birth"])
        self.assertEqual(b2["tags"]["household"], ["single_parent", "grandparent"])
        self.assertEqual(b2["textRestrictions"], ["거주기간"])
        self.assertEqual(b2["detailUrl"], "https://www.example.go.kr/svc/SVC002")
        self.assertFalse(b2["online"])
        self.assertEqual(b3["deadline"]["type"], "unknown")
        self.assertIsNone(b3["detailUrl"])                       # javascript: 주소 버림
        self.assertEqual(b3["textRestrictions"], ["원문"])        # 대상·기준 원문 없음
        self.assertEqual(b3["summary"], "바우처 지급")
        self.assertIsNone(b3["modified"])

    def test_schema_keys(self):
        keys = {"id", "source", "name", "agency", "summary", "targetText", "criteriaText", "contentText", "howText", "applyUrl",
                "detailUrl", "phone", "online", "deadline", "region", "tags", "textRestrictions", "modified",
                "docsText"}   # v2(SPEC_v2 C-3): 선택 필드 docsText 추가
        for b in fetch_gov24.collect(self.client(gov24_net()), 5):
            self.assertEqual(set(b), keys)
            self.assertEqual(set(b["tags"]), {"ageMin", "ageMax", "gender", "incomeBands", "household", "status"})
            self.assertLessEqual(len(b["summary"]), 200)


class TestWelfare(Base):
    def test_central_detail_partial_failure_and_cache(self):
        net = FakeNet([("NationalWelfarelistV001", [fx("welfare_central_list.json")]),
                       ("servId=WLF001", [fx("welfare_central_detail_WLF001.json")]),
                       ("servId=WLF002", [http_err(500)])])
        c = self.client(net)
        raw = fetch_welfare_central.fetch(c, 3, cache_dir=self.tmp)
        self.assertEqual(raw["detailCalls"], 2)
        self.assertEqual(raw["detailErrors"], 1)
        out = fetch_welfare_central.normalize(raw)
        w1, w2 = out
        self.assertEqual(w1["id"], "welfare_central:WLF001")
        self.assertEqual(w1["textRestrictions"], ["재산", "소득"])
        self.assertTrue(w1["online"])
        self.assertEqual(w1["howText"], "읍면동 방문")
        self.assertEqual(w1["deadline"]["type"], "unknown")
        self.assertEqual(w2["textRestrictions"], ["원문"])       # 상세 실패 → 원문 확인
        self.assertEqual(w2["tags"]["status"], [])               # 분류는 기본적으로 태그로 쓰지 않음
        # 두 번째 실행: 성공했던 상세는 캐시에서, 실패했던 것만 다시 호출
        net2 = FakeNet([("NationalWelfarelistV001", [fx("welfare_central_list.json")]), ("servId=WLF002", [http_err(500)])])
        raw2 = fetch_welfare_central.fetch(self.client(net2), 3, cache_dir=self.tmp)
        self.assertEqual(raw2["detailCalls"], 1)
        self.assertIn("WLF001", raw2["detail"])

    def test_detail_limit(self):
        net = FakeNet([("NationalWelfarelistV001", [fx("welfare_central_list.json")]),
                       ("servId=WLF001", [fx("welfare_central_detail_WLF001.json")])])
        raw = fetch_welfare_central.fetch(self.client(net), 3, detail_limit=0, cache_dir=self.tmp)
        self.assertEqual(raw["detailCalls"], 0)
        self.assertTrue(all(b["textRestrictions"] == ["원문"] for b in fetch_welfare_central.normalize(raw)))

    def test_hard_tags_option(self):
        m = H.load_mapping("welfare_central")
        m["hard_tags_from_categories"] = True
        raw = {"list": json.loads(fx("welfare_central_list.json"))["response"]["body"]["items"]["item"], "detail": {}}
        out = fetch_welfare_central.normalize(raw, mapping=m)
        self.assertEqual(out[1]["tags"]["status"], ["disabled"])

    def test_local(self):
        net = FakeNet([("LcgvWelfarelist", [fx("welfare_local_list.json")]), ("servId=LCL001", [fx("welfare_local_detail_LCL001.json")]),
                       ("servId=LCL002", [http_err(404)])])
        out = fetch_welfare_local.normalize(fetch_welfare_local.fetch(self.client(net), 3, cache_dir=self.tmp))
        l1, l2 = out
        self.assertEqual(l1["region"], {"sido": "전북특별자치도", "sigungu": "전주시"})
        self.assertEqual(l1["agency"], "전북특별자치도 전주시 청년정책과")
        self.assertEqual(l1["deadline"]["type"], "date")
        self.assertEqual((l1["deadline"]["start"], l1["deadline"]["end"]), ("2026-01-01", "2026-12-31"))
        self.assertTrue(l1["online"])
        self.assertEqual(l1["textRestrictions"], ["거주기간"])
        self.assertEqual(l1["modified"], "2026-11-20")
        self.assertEqual(l2["deadline"]["type"], "always")
        self.assertEqual(l2["region"], {"sido": "서울특별시", "sigungu": "마포구"})
        self.assertFalse(l2["online"])


class TestScholar(unittest.TestCase):
    def test_csv(self):
        rows = fetch_scholar.fetch(FX / "scholar.csv")
        self.assertEqual(len(rows), 3)                                # 시험 표시 줄 제외(이름 없는 3행은 정규화에서 빠짐)
        out = fetch_scholar.normalize(rows)
        self.assertEqual(len(out), 2)
        s1, s2 = out
        self.assertTrue(s1["id"].startswith("scholar:"))
        self.assertEqual(s1["id"], "scholar:" + fetch_scholar.stable_id("시험장학재단", "시험용 지역 인재 장학금"))
        self.assertEqual(s1["deadline"], {"type": "date", "start": "2026-11-01", "end": "2026-12-20", "raw": "2026-11-01 ~ 2026-12-20"})
        self.assertIn("지역", s1["textRestrictions"])
        self.assertIn("소득", s1["textRestrictions"])
        self.assertEqual(s1["applyUrl"], "https://www.example.org")
        self.assertNotIn("지역", s2["textRestrictions"])
        self.assertEqual(s2["contentText"], "100만원, 1회")

    def test_cp949(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            p = tmp / "s.csv"
            p.write_bytes((FX / "scholar.csv").read_text(encoding="utf-8").encode("cp949"))
            self.assertEqual(len(fetch_scholar.normalize(fetch_scholar.fetch(p))), 2)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_skip_without_csv(self):
        with self.assertRaises(H.SkipSource):
            fetch_scholar.fetch(None)


def applyhome_net() -> FakeNet:
    return FakeNet([("getAPTLttotPblancDetail", [fx("applyhome_detail.json")]),
                    ("2026000002", [fx("applyhome_models_2026000002.json")])])


class TestApplyhome(Base):
    def test_normalize(self):
        net = applyhome_net()
        out = fetch_applyhome.collect(self.client(net), 3)
        self.assertIn("cond[RCRIT_PBLANC_DE::GTE]=2026-10-10", net.urls[0])
        self.assertEqual(len(out), 2)                                  # 중복 제거
        a1, a2 = out
        self.assertEqual(a1["id"], "applyhome:2026000001:2026000001")
        self.assertEqual(a1["sido"], "서울특별시")
        self.assertEqual(a1["flags"], {"speculative": True, "adjust": True, "priceCap": False, "publicLand": False})
        self.assertEqual(a1["kind"], "private")
        self.assertEqual(a1["homepage"], "https://www.example.com")
        self.assertEqual(a1["rank1Gg"], {"start": "2026-12-15", "end": "2026-12-15"})
        self.assertEqual(a1["rank2Gg"], {"start": None, "end": None})
        self.assertEqual(a1["households"], 500)
        self.assertEqual(a2["sido"], "경기도")
        self.assertEqual(a2["households"], 200)                         # 주택형별 합
        self.assertEqual(a2["special"], {"start": "2026-12-20", "end": "2026-12-21"})
        self.assertEqual(a2["rank1Area"], {"start": "2026-12-22", "end": None})
        self.assertEqual((a2["noticeDate"], a2["winnerDate"]), ("2026-12-05", "2026-12-30"))
        self.assertEqual(a2["flags"]["speculative"], False)
        self.assertIsNone(a2["flags"]["adjust"])                       # 빈 값 = 알 수 없음
        self.assertEqual(a2["kind"], "public")
        keys = {"id", "name", "sido", "address", "households", "noticeDate", "winnerDate", "homepage", "special", "rank1Area", "rank1Gg",
                "rank1Etc", "rank2Area", "rank2Gg", "rank2Etc", "flags", "kind",
                "noticeUrl",   # 청약홈 공고문 주소
                "type", "general", "contract", "moveIn", "phone", "developer", "builder", "types"}   # v3: 무순위·계약일·입주예정·분양가
        self.assertEqual(set(a1), keys)


# ------------------------------------------------------------------ 병합·부분 실패
class TestBuild(Base):
    NOW = "2026-12-09T04:00:00+09:00"

    def collectors(self, fail: set[str] = frozenset(), skip: set[str] = frozenset()):
        def boom(sid):
            def f():
                raise H.FetchError(H.mask(f"{sid} 호출 실패(HTTP 500) serviceKey={KEY}", KEY))
            return f

        def skipper():
            raise H.SkipSource("장학 CSV 없음")
        base = {
            "gov24": lambda: fetch_gov24.collect(self.client(gov24_net()), 3),
            "welfare_local": lambda: fetch_welfare_local.normalize({"list": json.loads(fx("welfare_local_list.json"))["response"]["body"]["items"]["item"], "detail": {}}),
            "welfare_central": lambda: fetch_welfare_central.normalize({"list": json.loads(fx("welfare_central_list.json"))["response"]["body"]["items"]["item"], "detail": {}}),
            "scholar": lambda: fetch_scholar.normalize(fetch_scholar.fetch(FX / "scholar.csv")),
            "applyhome": lambda: fetch_applyhome.collect(self.client(applyhome_net()), 3),
        }
        for s in fail:
            base[s] = boom(s)
        for s in skip:
            base[s] = skipper
        return base

    def read(self, name):
        return json.loads((self.tmp / "data" / name).read_text(encoding="utf-8"))

    def test_all_ok(self):
        code, meta = build_data.build(self.tmp / "data", self.collectors(), self.NOW)
        self.assertEqual(code, 0)
        b, a, m = self.read("benefits.json"), self.read("announcements.json"), self.read("meta.json")
        self.assertEqual(len(b), 3 + 2 + 2 + 2)
        self.assertEqual(len(a), 2)
        self.assertEqual(m["schema"], 1)
        self.assertEqual(m["fetchedAt"], self.NOW)
        self.assertEqual(m["counts"], {"benefits": 9, "announcements": 2})
        self.assertEqual([s["id"] for s in m["sources"]], ["gov24", "welfare_local", "welfare_central", "scholar", "applyhome"])
        self.assertTrue(all(s["status"] == "ok" and s["name"] and s["url"].startswith("https://www.data.go.kr/") for s in m["sources"]))
        self.assertEqual(b, sorted(b, key=lambda x: x["id"]))
        self.assertEqual(m["sources"][0]["updatedAt"], "2026-11-25")
        # 픽스처 표시가 출력에 새지 않음
        self.assertNotIn("_TEST_ONLY", (self.tmp / "data" / "benefits.json").read_text(encoding="utf-8"))

    def test_partial_failure_keeps_previous(self):
        build_data.build(self.tmp / "data", self.collectors(), "2026-12-08T04:00:00+09:00")
        code, meta = build_data.build(self.tmp / "data", self.collectors(fail={"gov24", "applyhome"}, skip={"scholar"}), self.NOW)
        self.assertEqual(code, 0)
        src = {s["id"]: s for s in self.read("meta.json")["sources"]}
        self.assertEqual(src["gov24"]["status"], "failed")
        self.assertTrue(src["gov24"]["usedPrevious"])
        self.assertEqual(src["gov24"]["fetchedAt"], "2026-12-08T04:00:00+09:00")
        self.assertEqual(src["gov24"]["count"], 3)
        self.assertNotIn(KEY, json.dumps(src, ensure_ascii=False))
        self.assertIn("serviceKey=***", src["gov24"]["error"])
        self.assertEqual(src["scholar"]["status"], "skipped")
        self.assertEqual(src["scholar"]["count"], 2)
        self.assertEqual(src["welfare_local"]["fetchedAt"], self.NOW)
        self.assertEqual(len(self.read("announcements.json")), 2)
        self.assertEqual(len([x for x in self.read("benefits.json") if x["source"] == "gov24"]), 3)

    def test_failure_without_previous_is_empty_not_fake(self):
        code, _ = build_data.build(self.tmp / "data", self.collectors(fail={"gov24"}), self.NOW)
        self.assertEqual(code, 0)
        src = {s["id"]: s for s in self.read("meta.json")["sources"]}
        self.assertEqual((src["gov24"]["status"], src["gov24"]["count"], src["gov24"]["usedPrevious"]), ("failed", 0, False))

    def test_all_fail_leaves_files(self):
        build_data.build(self.tmp / "data", self.collectors(), "2026-12-01T04:00:00+09:00")
        before = (self.tmp / "data" / "meta.json").read_bytes()
        code, meta = build_data.build(self.tmp / "data", self.collectors(fail=set(build_data.ALL_SOURCES)), self.NOW)
        self.assertEqual(code, 2)
        self.assertEqual((self.tmp / "data" / "meta.json").read_bytes(), before)
        self.assertEqual(meta["fetchedAt"], "2026-12-01T04:00:00+09:00")

    def test_all_fail_no_previous_writes_nothing(self):
        code, _ = build_data.build(self.tmp / "data", self.collectors(fail=set(build_data.ALL_SOURCES)), self.NOW)
        self.assertEqual(code, 2)
        self.assertFalse((self.tmp / "data" / "meta.json").exists())

    def test_only_some_sources(self):
        cols = self.collectors()
        code, meta = build_data.build(self.tmp / "data", {"applyhome": cols["applyhome"]}, self.NOW)
        self.assertEqual(code, 0)
        st = {s["id"]: s["status"] for s in meta["sources"]}
        self.assertEqual(st["applyhome"], "ok")
        self.assertEqual(st["gov24"], "skipped")

    def test_main_without_key_fails_cleanly(self):
        old = os.environ.pop(H.KEY_ENV, None)
        out, err = io.StringIO(), io.StringIO()
        try:
            from contextlib import redirect_stderr, redirect_stdout
            with redirect_stdout(out), redirect_stderr(err):
                code = build_data.main(["--out", str(self.tmp / "data"), "--only", "gov24"])
        finally:
            if old is not None:
                os.environ[H.KEY_ENV] = old
        self.assertEqual(code, 2)
        self.assertIn("DATA_GO_KR_KEY", out.getvalue())
        self.assertFalse((self.tmp / "data" / "meta.json").exists())


# ------------------------------------------------------------------ probe
class TestProbe(Base):
    def test_file_mode(self):
        out = io.StringIO()
        code = probe.main(["gov24-list", "--file", str(FX / "gov24_list.json")], out=out)
        self.assertEqual(code, 0)
        text = out.getvalue()
        self.assertIn("서비스ID", text)
        self.assertIn("항목 4건", text)
        self.assertIn("'SVC001'", text)

    def test_live_mode_with_fake_client_never_prints_key(self):
        out = io.StringIO()
        net = FakeNet([("serviceList", [fx("gov24_list.json")])])
        code = probe.main(["gov24-list"], client=self.client(net), out=out)
        self.assertEqual(code, 0)
        self.assertNotIn(KEY, out.getvalue())
        self.assertIn("perPage=3", net.urls[0])
        self.assertIn("전체 건수(응답 기준): 4", out.getvalue())

    def test_error_masked(self):
        out = io.StringIO()
        net = FakeNet([("serviceList", [http_err(401)])])
        code = probe.main(["gov24-list"], client=self.client(net), out=out)
        self.assertEqual(code, 1)
        self.assertNotIn(KEY, out.getvalue())

    def test_detail_needs_id_and_csv_file(self):
        out = io.StringIO()
        self.assertEqual(probe.main(["welfare-local-detail"], client=self.client(FakeNet([])), out=out), 1)
        out = io.StringIO()
        self.assertEqual(probe.main(["scholar", "--file", str(FX / "scholar.csv")], out=out), 0)
        self.assertIn("상품명", out.getvalue())


class TestFixturesMarked(unittest.TestCase):
    def test_every_fixture_is_test_only(self):
        files = list(FX.iterdir())
        self.assertTrue(files)
        for p in files:
            if p.suffix == ".json":
                self.assertIs(json.loads(p.read_text(encoding="utf-8")).get("_TEST_ONLY"), True, p.name)
            elif p.suffix == ".csv":
                self.assertIn('"_TEST_ONLY": true', p.read_text(encoding="utf-8").splitlines()[0], p.name)
            else:
                self.fail("픽스처는 json/csv 만: " + p.name)


if __name__ == "__main__":
    unittest.main()
