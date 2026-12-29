"""누구용인지 나누기(audience.py) 시험. 예시는 2026-12-29 실제 자료의 이름."""
import unittest
from pathlib import Path

import audience as A


CARDS = Path(__file__).resolve().parent / "manual_benefits.json"


def b(name, target="", status=None, household=None, **tags):
    t = {"ageMin": None, "ageMax": None, "gender": None, "incomeBands": [], "household": household or [], "status": status or []}
    t.update(tags)
    return {"id": name, "name": name, "targetText": target, "criteriaText": "", "summary": "", "tags": t}


class Kind(unittest.TestCase):
    def check(self, want, *items):
        for x in items:
            self.assertEqual(A.kind_of(x), want, x["name"])

    def test_business(self):
        self.check("biz", b("청년 소상공인 점포 임차료 지원", "관내 청년 사업자"), b("소상공인 경영안정자금 이차보전 지원", status=["worker", "founder"]),
                   b("수산식품 국제인증 지원", "수산물 수출 관련 개인 또는 단체"), b("창업중심대학", "예비 창업자 및 창업기업"), b("아무 이름", status=["founder"]))

    def test_farm(self):
        self.check("farm", b("벼 재배농가 육묘 지원사업", status=["farmer"]), b("농업인 공익수당 지원", "농업경영체"), b("영농작업비 지원", status=["farmer", "disabled"]))

    def test_minor(self):
        x = b("기관사 체험 행사", "초등학생 이상 청소년 및 일반인", ageMin=13)
        x["summary"] = "초등학생 이상 시민에게 기관사 일일 체험행사"
        y = b("아리수 품질 확인제 지원", "서울시 수돗물 사용 가구 등", ageMin=19)
        self.check("minor", x, y, b("발전소 시설 견학(당진)", "방문을 원하는 모든 국민"))

    def test_special(self):
        self.check("special", b("북한이탈주민 정착금 지원"), b("군인 금연 지원"), b("사립학교 교직원 퇴직수당", status=["worker"]))

    def test_personal_is_not_hidden(self):
        """개인이 받을 수 있는 것을 숨기면 안 된다."""
        self.check(None, b("중소기업 청년 노동자 지원사업", status=["worker"]), b("풍수해·지진재해보험료 지원", "주택(동산 포함), 온실, 소상공인 상가·공장"),
                   b("지역화폐(예천사랑상품권)", "상품권 구매자, 관내 소상공인"), b("청년 월세 지원사업", "청년"), b("농식품바우처", "생계급여 수급 가구"),
                   b("장흥군인재육성 장학금 지원", status=["student"]), b("자녀출산·입양축하금 지원"), b("보은영화관 영화관람권 지원", "보은군으로 전입한 자"),
                   b("대학생 공공기관 직장체험 지원", status=["student"]), b("소상공인 가정 자녀 장학금", status=["student"]))


class Needs(unittest.TestCase):
    def tags(self, name, **kw):
        x = b(name, **kw)
        A.fill_kind([x])
        return x["tags"]

    def test_from_name(self):
        self.assertEqual(self.tags("중증장애인 치과치료비 지원사업")["status"], ["disabled"])
        self.assertEqual(self.tags("임산부 교통비 지원사업")["status"], ["pregnant", "birth"][::-1])
        self.assertEqual(self.tags("어르신 품위유지비 지원")["ageMin"], 60)
        self.assertIn("child", self.tags("영유아보육료 지원")["household"])
        self.assertIn("child", self.tags("육아휴직급여", status=["worker"])["household"])

    def test_wrong_people(self):
        """29세 남성에게 난자 동결, 71세에게 청년 월세가 나오던 것(2026-12-29)."""
        self.assertEqual(self.tags("서울 난자동결 시술비용 지원")["gender"], "F")
        self.assertEqual(self.tags("영구 불임예상 난자·정자 냉동 지원")["status"], ["illness", "infertility"])
        self.assertEqual(self.tags("서울시 1인 자영업자 등 임산부 출산급여 지원")["status"], ["birth", "pregnant"])
        self.assertEqual(self.tags("장애인가정 출산지원금 지급")["status"], ["disabled"])
        self.assertEqual(self.tags("청년 월세 지원 사업")["ageMax"], 49)
        self.assertIsNone(self.tags("청년·신혼부부 주거비 지원")["ageMax"])
        x = b("청년 월세 지원 사업")
        A.fill_kind([x]); A.fill_kind([x])                                             # 다시 매겨도 같다
        self.assertEqual((x["tags"]["ageMin"], x["tags"]["ageMax"]), (18, 49))

    def test_big(self):
        def big(n):
            x = b(n); A.fill_big(x); return x.get("big"), x.get("bigLow")
        self.assertEqual(big("K-패스"), (3, None))
        self.assertEqual(big("생계급여"), (4, True))
        self.assertEqual(big("새빛주택 지원사업"), (None, None))

    def test_place(self):
        x = b("응시료 지원"); x.update(agency="경기도 경기도 안양시 청년정책관", region={"sido": "경기도", "sigungu": None})
        self.assertTrue(A.fill_place(x)); self.assertEqual(x["region"]["sigungu"], "안양시")
        y = b("응시료 지원"); y.update(agency="경기도 경기도 보건건강국", region={"sido": "경기도", "sigungu": None})
        self.assertFalse(A.fill_place(y))

    def test_alias(self):
        k, d = b("K-패스"), b("대중교통비 환급 지원(모두의카드)")
        A.fill_kind([k, d]); self.assertEqual((k.get("kind"), d.get("kind")), (None, "minor"))
        d2 = b("대중교통비 환급 지원(모두의카드)"); A.fill_kind([d2]); self.assertIsNone(d2.get("kind"))

    def test_cash_first(self):
        for n in ("청년월세 지원", "구직활동 지원금", "부모급여 지원", "K-패스", "서울청년문화패스", "시험 응시료 지원"):
            x = b(n); A.fill_kind([x]); self.assertTrue(x.get("cash"), n)
        for n in ("청년 전월세보증금 대출이자 지원", "통신요금 감면", "국민내일배움카드", "마음건강 상담", "군민안전보험", "상하수도 요금 할인"):
            x = b(n); A.fill_kind([x]); self.assertNotIn("cash", x, n)

    def test_manual_card_leaves_by_itself(self):
        def real(start):
            x = b("청년 문화예술패스"); x.update(source="gov24", region={"sido": None, "sigungu": None}, deadline={"start": start, "end": None}); return x
        old, new = [real("2026-02-25")], [real("2027-02-20")]
        self.assertEqual(A.add_manual(old, "2026-12-29", CARDS), 1)
        self.assertEqual(A.add_manual(old, "2026-12-30", CARDS), 1); self.assertEqual(len(old), 2)     # 날마다 돌아도 하나만
        self.assertEqual(A.add_manual(new, "2027-02-21", CARDS), 0)                                     # 공공데이터에 새 접수가 올라오면 빠진다
        self.assertEqual(A.add_manual(old, "2027-03-01", CARDS), 0); self.assertEqual(len(old), 1)     # 기한이 지나면 빠진다

    def test_not_narrowed(self):
        self.assertEqual(self.tags("독거노인·장애인 응급안전안심서비스")["status"], [])   # 대상이 여럿
        self.assertEqual(self.tags("임신준비 건강관리 지원")["status"], [])
        self.assertIsNone(self.tags("어르신 봉양수당 지원")["ageMin"])
        for n in ("노인무료급식제공", "경로무료급식사업", "대학 신입생 입학축하금 지원", "장애인 급식 지원"):
            self.assertEqual(self.tags(n)["household"], [], n)

    def test_repeat_is_same_and_rule_change_is_undone(self):
        x = b("영유아보육료 지원")
        A.fill_kind([x]); one = repr(x)
        A.fill_kind([x])
        self.assertEqual(repr(x), one)
        x["name"] = "그 밖의 지원"
        A.fill_kind([x])
        self.assertEqual(x["tags"]["household"], [])
        self.assertNotIn("auto", x)

    def test_low_value_is_hidden(self):
        for n in ("체육시설 이용요금 감면(금빛휘트니스센터)", "공영주차장 이용요금 감면", "4대궁, 종묘 및 조선왕릉 관람료 할인", "무료 소송대리 서비스(예술인)",
                  "금연상담전화", "사회조사 통계조사원 일자리 제공", "저작권등록 수수료 감면", "경로당 비품 지원사업", "노인복지관 운영"):
            x = b(n); A.fill_kind([x]); self.assertEqual(x.get("kind"), "minor", n)

    def test_useful_is_kept(self):
        for n in ("청년월세 지원", "산후조리원 이용료 감면", "장사시설 이용요금 면제", "주택용 소방시설 설치 지원", "장애인 주택 주거용 편의시설 설치지원",
                  "무료 법률상담 서비스(국민)", "고속도로 경차 통행료 할인", "장애인 보장구 수리센터 운영", "학교 밖 청소년 지원센터 운영", "여성긴급전화 1366센터 운영 지원",
                  "국민내일배움카드", "장난감도서관 운영", "경로당 활성화 일자리 사업"):
            x = b(n); A.fill_kind([x]); self.assertNotEqual(x.get("kind"), "minor", n)

    def test_same_program_keeps_gov24(self):
        def two(end=None):
            x, y = b("청년월세 지원"), b("청년월세 지원사업")
            x.update(source="gov24", region={"sido": None, "sigungu": None}, deadline={"end": end})
            y.update(source="welfare_central", region={"sido": None, "sigungu": None}, deadline={"end": None})
            A.fill_kind([x, y]); A.fill_kind([x, y])
            return x.get("kind"), y.get("kind")
        self.assertEqual(two(), (None, "minor"))
        self.assertEqual(two("2020-01-01"), (None, None))      # 정부24 쪽 마감이 지났으면 복지로 쪽을 남긴다


if __name__ == "__main__":
    unittest.main()
