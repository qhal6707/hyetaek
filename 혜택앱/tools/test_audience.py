"""누구용인지 나누기(audience.py) 시험. 예시는 2026-12-29 실제 자료의 이름."""
import unittest

import audience as A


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
