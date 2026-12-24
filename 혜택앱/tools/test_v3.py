"""v3(2026-12-17) 시험: 공식 명세로 고친 매핑 — 개인·기업 구분, 해당사항없음, 문의처 전화, 분양가·무순위."""
import unittest

import hk_common as H
import fetch_applyhome
import fetch_gov24
import welfare


def gov(row, cond, det=None):
    base = {"서비스ID": "S1", "서비스명": "시험용 지원", "소관기관명": "시험부", "지원대상": "시험", "선정기준": "시험"}
    raw = {"list": [{**base, **row}], "detail": [{"서비스ID": "S1", **(det or {})}], "conditions": [{"서비스ID": "S1", **cond}]}
    return fetch_gov24.normalize(raw)


class Gov24V3(unittest.TestCase):
    def test_org_only_dropped_person_kept(self):
        self.assertEqual(gov({"사용자구분": "법인/시설/단체"}, {}), [])
        self.assertEqual(len(gov({"사용자구분": "개인||법인/시설/단체"}, {})), 1)
        self.assertEqual(len(gov({"사용자구분": ""}, {})), 1)
        self.assertEqual(gov({}, {"JA2101": "Y"}), [])
        self.assertEqual(len(gov({}, {"JA2101": "Y", "JA0326": "Y"})), 1)

    def test_small_business_becomes_founder(self):
        self.assertEqual(gov({"사용자구분": "소상공인"}, {})[0]["tags"]["status"], ["founder"])
        self.assertEqual(gov({}, {"JA1102": "Y"})[0]["tags"]["status"], ["founder"])

    def test_none_code_means_no_limit(self):
        t = gov({}, {"JA0322": "Y", "JA0327": "Y", "JA0410": "Y", "JA0411": "Y"})[0]["tags"]
        self.assertEqual((t["status"], t["household"]), ([], []))

    def test_all_income_bands_means_no_limit(self):
        self.assertEqual(gov({}, {f"JA020{i}": "Y" for i in range(1, 6)})[0]["tags"]["incomeBands"], [])
        self.assertEqual(gov({}, {"JA0201": "Y"})[0]["tags"]["incomeBands"], ["b50"])

    def test_soft_codes_ask_to_check(self):
        self.assertIn("북한이탈주민", gov({}, {"JA0402": "Y"})[0]["textRestrictions"])
        self.assertNotIn("북한이탈주민", gov({}, {"JA0402": "Y", "JA0403": "Y"})[0]["textRestrictions"])

    def test_wide_age(self):
        t = gov({}, {"JA0110": 0, "JA0111": 120})[0]["tags"]
        self.assertEqual((t["ageMin"], t["ageMax"]), (None, None))


class WelfareV3(unittest.TestCase):
    def test_view_count_is_not_phone(self):
        raw = {"list": [{"servId": "L1", "servNm": "시험용", "ctpvNm": "서울특별시", "inqNum": "12345", "servDgst": "x"}], "detail": {}}
        self.assertIsNone(welfare.normalize("welfare_local", raw)[0]["phone"])

    def test_contact_list(self):
        d = {"servId": "L1", "sprtTrgtCn": "시험", "inqplCtadrList": [{"wlfareInfoReldNm": "시험구청", "wlfareInfoReldCn": "02-123-4567"}, {"wlfareInfoReldCn": "129"}],
             "basfrmList": {"wlfareInfoReldNm": "신청서 서식", "wlfareInfoReldCn": "https://example.go.kr/a.hwp"}}
        b = welfare.normalize("welfare_local", {"list": [{"servId": "L1", "servNm": "시험용"}], "detail": {"L1": d}})[0]
        self.assertEqual(b["phone"], "02-123-4567, 129")
        self.assertEqual(b["docsText"], "신청서 서식")

    def test_phone_shapes(self):
        self.assertEqual(welfare.phone_of("상담 1600-1004"), "1600-1004")
        self.assertEqual(welfare.phone_of("031)123-4567"), "031)123-4567")
        self.assertIsNone(welfare.phone_of("20261217"))
        self.assertIsNone(welfare.phone_of(None))


class ApplyhomeV3(unittest.TestCase):
    def test_types_price_movein_contract(self):
        raw = {"detail": [{"HOUSE_MANAGE_NO": "1", "PBLANC_NO": "1", "HOUSE_NM": "시험용", "SUBSCRPT_AREA_CODE_NM": "서울", "MVN_PREARNGE_YM": "202912",
                           "CNTRCT_CNCLS_BGNDE": "2027-01-10", "CNTRCT_CNCLS_ENDDE": "2027-01-12", "MDHS_TELNO": "1600-0000"}],
               "models": {"1": [{"HOUSE_TY": "084.9900A", "SUPLY_HSHLDCO": 10, "SPSPLY_HSHLDCO": 5, "LTTOT_TOP_AMOUNT": "75,000"}]}}
        a = fetch_applyhome.normalize(raw)[0]
        self.assertEqual(a["types"], [{"ty": "084.9900A", "general": 10, "special": 5, "price": 75000}])
        self.assertEqual((a["households"], a["moveIn"], a["phone"], a["type"]), (15, "2029-12", "1600-0000", "apt"))
        self.assertEqual(a["contract"], {"start": "2027-01-10", "end": "2027-01-12"})

    def test_remainder_and_optional(self):
        raw = {"detail": [], "remainder": [{"HOUSE_MANAGE_NO": "2", "PBLANC_NO": "2", "HOUSE_NM": "시험용 무순위", "SUBSCRPT_AREA_CODE_NM": "경기",
                                            "SUBSCRPT_RCEPT_BGNDE": "2026-12-20", "SUBSCRPT_RCEPT_ENDDE": "2026-12-21"}],
               "optional": [{"HOUSE_MANAGE_NO": "3", "PBLANC_NO": "3", "HOUSE_NM": "시험용 임의공급", "SUBSCRPT_RCEPT_BGNDE": "2026-12-22"}]}
        r, o = fetch_applyhome.normalize(raw)
        self.assertEqual((r["type"], r["general"]), ("remainder", {"start": "2026-12-20", "end": "2026-12-21"}))
        self.assertEqual((o["type"], o["general"]["start"]), ("optional", "2026-12-22"))

    def test_fetch_survives_remainder_failure(self):
        class Fake:
            today = "2026-12-17"
            def paged(self, ep, sid, pages, extra=None):
                if "Remndr" in ep["url"] or "OPT" in ep["url"]:
                    raise H.FetchError("시험")
                if "Mdl" in ep["url"]:
                    return [{"HOUSE_TY": "059A", "SUPLY_HSHLDCO": 1}]
                return [{"HOUSE_MANAGE_NO": "1", "TOT_SUPLY_HSHLDCO": 3, "GNRL_RNK2_CRSPAREA_ENDDE": "2026-12-20"},
                        {"HOUSE_MANAGE_NO": "9", "TOT_SUPLY_HSHLDCO": 3, "GNRL_RNK2_CRSPAREA_ENDDE": "2026-12-10"}]
        raw = fetch_applyhome.fetch(Fake(), 1)
        self.assertEqual(list(raw["models"]), ["1"])   # 끝난 공고는 주택형을 더 부르지 않는다
        self.assertEqual(raw["remainder"], [])


if __name__ == "__main__":
    unittest.main()
