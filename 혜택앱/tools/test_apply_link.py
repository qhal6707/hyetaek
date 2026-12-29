"""신청 주소 채우기(apply_link.py) 시험. 예시는 2026-12-30 실제 자료의 글."""
import copy
import unittest

import apply_link as A

GOV = "https://plus.gov.kr/portal/benefitV2/x?svcId=1"
BOK = "https://www.bokjiro.go.kr/ssis-tbu/x.do?wlfareInfoId=WLF1"


def b(how, detail=GOV, apply=None, name="출산지원금", online=False):
    return {"id": "gov24:1", "name": name, "howText": how, "detailUrl": detail, "applyUrl": apply, "online": online, "region": {}}


class T(unittest.TestCase):
    def one(self, *a, **k):
        x = b(*a, **k)
        A.fill([x])
        return x["applyUrl"]

    def test_deep(self):
        self.assertEqual(self.one("○ 온라인 신청 - 정부24 : www.gov.kr ○ 방문 신청"), GOV)
        self.assertEqual(self.one("온라인 신청: 복지로", BOK), BOK)

    def test_written(self):
        self.assertEqual(self.one("홈페이지(https://www.bsgangseo.go.kr/a.do?mid=1) 에서 온라인 신청"), "https://www.bsgangseo.go.kr/a.do?mid=1")

    def test_none(self):
        for how in ("○ 방문 신청 - 주민센터", "", "개인 신청절차 없음", "이메일(a" + "@" + "korea.kr) 제출", "신청서식은 https://www.a.go.kr 에서 다운로드 후 방문",
                    "온라인 신청 https://forms.gle/abc", "온라인 신청 https://account.gfgf.or.kr", "복지로움 상담 방문"):
            self.assertIsNone(self.one(how), how)

    def test_keep_and_repeat(self):
        self.assertEqual(self.one("온라인 신청", apply="https://korea-pass.kr"), "https://korea-pass.kr")
        self.assertEqual(self.one("온라인", apply="http://www.bokjiro.go.kr"), "http://www.bokjiro.go.kr")
        x = [b("온라인 신청 정부24")]
        A.fill(x)
        y = copy.deepcopy(x)
        A.fill(x)
        self.assertEqual(x, y)
        self.assertTrue(x[0]["online"])

    def test_twin(self):
        x = [b("온라인", apply="http://www.bokjiro.go.kr"), dict(b("", BOK), id="welfare_central:1")]
        A.fill(x)
        self.assertEqual(x[0]["applyUrl"], BOK)


if __name__ == "__main__":
    unittest.main()
