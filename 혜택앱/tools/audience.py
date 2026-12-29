"""혜택을 '누구에게·무엇을' 로 나눠 kind 를 붙인다(앱이 이 값으로 숨기고 보여 준다).
  biz   사업자(소상공인·기업·창업)용  → 앱에서 '사업을 해요'를 고른 사람에게만
  farm  농어업인용                    → '농사·어업을 해요'를 고른 사람에게만
  special 앱에 고를 칸이 없는 특정인용(북한이탈주민·군인·사립학교 교직원·산재·범죄 피해자 등) → 목록 끝에 접어 둔다
  minor 돈·물건·돌봄이 아닌 체험·견학·검사·행사, 알아도 잘 안 쓰는 것(_LOW) → 맞춤 목록에서 뺀다
  (없음) 개인용. 애매하면 붙이지 않는다(받을 수 있는 혜택을 숨기는 쪽이 더 나쁘다).
규칙을 여기(자료 쪽)에 둔 이유: 토스에 올린 앱을 다시 심사받지 않고 고칠 수 있다.
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

BIZ_TAGS, FARM_TAGS = {"founder"}, {"farmer"}

# 이름에 있으면 개인용으로 보는 말(사업·농업 낱말이 있어도)
_PERSON = re.compile(
    r"근로자|노동자|재직|취업|구직|채용|인턴|일자리|직장|출산|산모|임산부|임신|육아|아동|영유아|어린이|학생|장학|학자금|학교|교복|급식|"
    r"보훈|유공자|교통약자|자활|사망|시니어|경로|취\S{0,2}\s?창업|노인|어르신|고령자|장애인|기초생활|수급|저소득|한부모|다문화|가정|가구|주택|전입|주민|시민|군민|도민|구민|소비자|꾸러미|농식품\s?바우처|먹거리|귀농|귀촌|귀어|반려|사육견|유기견|유기동물|길고양이|상품권|지역화폐|노무제공자|예술인|입주자|빈집|도시농업|임대차")
# 사람 낱말이 대상 설명에 섞여 있어도 사업자용이 분명한 이름
_BIZ_STRONG = re.compile(r"소상공인|자영업|사업자|창업|수출|무역|국제\s?인증|가공\s?설비|해외\s?마케팅|통합\s?마케팅|중소기업\s?(육성|경영|기술|운전|특례)|기업\s?(지원|육성|유치)|판로|스마트공장|수산식품|HACCP|물류센터|산업재산권|변리사|특허|지재권|우선심사|연구장비|계측장비|경영\s?컨설팅|변압기|인버터|압축기|사출성형기|EHP|전동기\s?지원|고효율\s?(펌프|냉동기|LED)|회생제동|가스냉방|상용화|FTA|리스크안전망|수입요건|"
                         r"발굴조사|직장어린이집\s?설치|지원서비스\s?시행|인건비|인증제|웹정보접근성|일자리창출사업|한식진흥|기획취재|게임\s?제작|바우처\s?제공기관")
_BIZ_NAME = re.compile(
    r"소상공|자영업|중소기업|중견기업|벤처|스타트업|창업|기업|사업자|사업주|사업장|점포|상점|상가|업소|음식점|숙박업|공장|제조업|전통시장|상인|"
    r"수출|판로|박람회\s?참가|전시회|특허|지식재산|시제품|R&D|기술개발|스마트공장|운송사업|화물자동차|택시|버스업체|프랜차이즈|가맹점|협동조합|법인")
_FARM_NAME = re.compile(
    r"농업|농가|농민|농어|어업|어민|어가|어선|축산|한우|한돈|양돈|양계|낙농|젖소|가축|가금|양봉|꿀벌|벼\s|벼농|쌀\s?생산|논\s?(활용|타작물)|밭작물|과수|원예|시설하우스|"
    r"비료|퇴비|농약|농기계|농자재|종자|못자리|육묘|상토|영농|경작|재배|양식장|양식어|임업|임가|산림소득|조림|숲가꾸기|산림가꾸기|산림소유자|산림탄소|목재펠릿|조사료|직불|축사|사료|수확|출하|친환경\s?인증|GAP|미곡|인삼")
_BIZ_TEXT = re.compile(r"소상공인|중소기업|중견기업|사업자등록|사업주|사업장|창업기업|예비\s?창업|창업자|자영업|기업\s?(대표|체)|법인|업체|영업주|점주|제조기업|관내\s?기업|기업$")
_FARM_TEXT = re.compile(r"농업인|농업경영체|농가|농민|농어업|어업인|어업경영|어민|어가|축산\S{0,3}(농가|업)|임업인|영농|경작|재배|사육")
_PERSON_TEXT = re.compile(
    r"근로자|노동자|구직|주민|시민|군민|도민|구민|가구|가정|세대|부모|아동|영유아|청소년|학생|노인|어르신|장애인|임산부|임신|출산|수급자|차상위|저소득|한부모|"
    r"누구나|일반인|국민|개인|청년|여성|보호자|유공자|환자|주택|사람|소비자|이용자|참여자|종사자|노무제공자|예술인|중장년|반려|등록대상동물|고객")

_MINOR_NAME = re.compile(
    r"체험|견학|탐방|투어|관람|행사|축제|공연|음악회|콘서트|영화\s?상영|전시|캠프|수질\s?검사|품질\s?확인|수돗물|무료\s?개방|대관|"
    r"강좌|아카데미|특강|생활과학교실|동아리|공모전|경진대회|대회|텃밭|주말농장|자원봉사|홍보|캠페인|해설|도서\s?대출|도서관|독서|박물관|미술관|과학관|수목원|휴양림|물놀이|"
    r"뉴스레터|소식지|알림\s?서비스|정보\s?제공|안내\s?서비스|공구\s?대여|민원|증명서|무인\s?발급|확인서|온라인\s?(연수|강의)|교원직무연수|정기점검|사용전점검|고전\s?자문|결함신고|포상금|참고인|감시원|온라인발급|모니터링|법문화교육|폭력예방교육|인식개선|식생활교육|금연환경|기념관|시연\s?테스트|사전심사\s?청구")
# 돈·물건·돌봄이 분명하면 체험·교육 낱말이 있어도 남긴다
_KEEP = re.compile(
    r"지원금|수당|급여|장려금|보조금|바우처|이용권|상품권|현금|환급|감면|할인|면제|경감|비\s?지원|료\s?지원|보육료|관람권|요금|전입|(행정|직장)\s?체험|인턴|일경험|승마|장난감|다자녀|문해|경로당|노인|어르신|비용|교육비|수강료|훈련|장학|의료|치료|검진|건강|돌봄|재활|치매|상담|"
    r"장애|저소득|수급|취약|한부모|다문화|임산부|임신|출산|방과\s?후|취업|구직|자격증|스포츠강좌|문화누리")


_SPECIAL = re.compile(
    r"북한이탈|탈북|북한배경|납북|사할린|영주귀국|난민|귀화|외국인|재외국민|고엽제|애국지사|혁명공로|무공영예|특별공로|6[.ㆍ·]?\s?25|의사상자|원폭|위안부|한센|"
    r"사립학교\s?교직원|사학연금|교직원|교원|(?<!제대)군인(?!재)|장병|전역\s?(예정|군인|장병)|병역|건설\s?(노동자|근로자)|선원|어선원|광업|폐광|진폐|산재|언론인|체육인|계속종사장려금|사회통합프로그램|이전비\s?지원|국제심판|스포츠행정|예술활동|명장|숙련\s?기술인|"
    r"출소|갱생|노숙|마약|알코올|(?<!식)중독|도박|성매매|성폭력|성착취|가정폭력|폭력\s?피해|범죄\s?피해|범죄피해|디지털\s?성범죄|학대|스토킹|체불|대지급금|중대재해|자동차사고\s?피해|"
    r"가습기|석면|환경오염피해|보호종료|자립준비|퇴소|가정위탁|입양|보육교직원|아이돌보미|사회복지\s?종사자|화물차\s?운전|수계\s?주민|발전소\s?주변|송주법|개발제한구역|공항\s?소음|도서민|결핵")


def kind_of(b: dict) -> str | None:
    name = str(b.get("name") or "")
    who = " ".join(str(b.get(k) or "") for k in ("targetText", "criteriaText"))[:600]
    tags = b.get("tags") or {}
    st = set(tags.get("status") or [])
    personal_tag = bool(st - BIZ_TAGS - FARM_TAGS) or bool(tags.get("household"))
    if not _PERSON.search(name):     # 대상 칸이 섞여 있어도 이름이 분명한 것
        if _BIZ_STRONG.search(name) and (not st or st & BIZ_TAGS):
            return "biz"
        if st & FARM_TAGS and _FARM_NAME.search(name):
            return "farm"
    if not personal_tag:
        if st and st <= FARM_TAGS:
            return None if _PERSON.search(name) and not _FARM_NAME.search(name) else "farm"
        if st and st <= BIZ_TAGS:
            return "biz"
        if st:                       # 창업 + 농어업
            return "farm" if _FARM_NAME.search(name) else "biz"
        if not _PERSON.search(name):
            person = _PERSON_TEXT.search(who)
            if _FARM_NAME.search(name) and (_FARM_TEXT.search(who) or not person):
                return "farm"
            if _BIZ_NAME.search(name) and (_BIZ_TEXT.search(who) or not person):
                return "biz"
            if not person and _FARM_TEXT.search(who):
                return "farm"
            if not person and _BIZ_TEXT.search(who):
                return "biz"
    if _SPECIAL.search(name) and not re.search(r"출산|동물|반려|유기견|유기묘", name) and not (st & {"disabled", "veteran", "birth"}):
        return "special"
    if _MINOR_NAME.search(name) and not _KEEP.search(name + " " + str(b.get("summary") or "")) and not tags.get("incomeBands"):
        return "minor"
    return None


# 이름에 대상이 적혀 있는데 출처의 조건 칸이 비어 있는 항목(지자체 복지 대부분)의 조건을 채운다.
# 이름에 분명히 적힌 것만. 부모·가족이 대신 찾는 말(장애아·아동)은 넣지 않는다.
_NEED = [
    ("status", re.compile(r"임산부|임신부|임부|임신|산모|산후|출산|신생아"), ["pregnant", "birth"]),
    ("status", re.compile(r"난임"), ["infertility"]),
    ("status", re.compile(r"장애인"), ["disabled"]),
    ("status", re.compile(r"보훈|유공자|참전|제대군인|독립유공"), ["veteran"]),
    ("household", re.compile(r"한부모"), ["single_parent"]),
    ("household", re.compile(r"조손"), ["grandparent"]),
    ("household", re.compile(r"다문화|결혼이민"), ["multicultural"]),
    ("household", re.compile(r"다자녀|셋째|(두|세|2|3)\s?자녀\s?이상"), ["multi_child"]),
]
# 아이가 있어야 받는 것. 아이를 키우는지는 가구 칸(child)으로 묻는다. 다자녀·한부모·조손도 아이가 있는 집
_CHILD = re.compile(r"아동|영유아|유아|영아|어린이|보육|육아|양육|아이\s?돌봄|아이돌봄|부모급여|첫만남|기저귀|분유|방과\s?후|초등\s?돌봄|다함께\s?돌봄|미숙아|조산아|선천성|난청검사|"
                    r"초.?중.?고|교복|급식|입학\s?(축하|준비|지원)|유치원|생리용품|드림스타트|청소년\s?(특별|동반자|방과후|안전망|수당)|학교우유|키즈카페|특수교육대상자|고등학교\s?무상|WEE\s?클래스")
_NOT_CHILD = re.compile(r"노인|경로|어르신|무료\s?급식|결식\s?(노인|우려)|대학|장애인|검정고시|교사|교직원|종사자|일자리")
CHILD_WANT = ["child", "grandparent", "multi_child", "single_parent"]
_MIXED = re.compile(r"취약계층|교통약자|저소득|수급|등\s|및|·|,|ㆍ|/")   # 대상이 여럿 섞인 이름은 한 조건으로 좁히지 않는다
_ETC_JOB = re.compile(r"1인\s?(자영업자|소상공인)\s?등|고용보험\s?미적용자|소상공인[·ㆍ]?농어업인")   # '등'이 직업에만 붙어 대상(임산부)은 하나인 이름
_SICK_EGG = re.compile(r"영구\s?불임")                                  # 암 치료 등으로 불임이 예상되는 환자용
_FOR_OTHERS = re.compile(r"봉양|효도|효행|임신\s?준비|가임|예비\s?부모|부양")   # 당사자가 아닌 사람·아직 아닌 사람이 받는 것
_SENIOR = re.compile(r"노인|어르신|경로|독거노인|기초연금|시니어|고령자")


_YOUTH = re.compile(r"청년")
_YOUTH_NOT = re.compile(r"신혼|부부|중장년|청년회|주민|시민")
_BASIC = re.compile(r"^(의료급여|생계급여)|기초생활\s?(보장\s?)?수급")          # 중위소득 50% 이하만 받는 것


def _undo(b: dict) -> None:
    """지난번에 채운 조건을 되돌린다(이전 값을 다시 쓰는 항목도 새 규칙으로 다시 매기려고)."""
    t = b.get("tags") or {}
    for key, vals in (b.pop("auto", None) or {}).items():
        t[key] = None if key in ("ageMin", "ageMax", "gender") else [v for v in t.get(key) or [] if v not in vals]


def fill_needs(b: dict) -> bool:
    t, name = b.get("tags"), str(b.get("name") or "")
    if not isinstance(t, dict) or t.get("household"):
        return False
    if not t.get("status") and str(b.get("agency") or "").startswith("국가보훈부"):     # 보훈부 사업은 전부 보훈대상자용
        t["status"] = ["veteran"]
        b["auto"] = {"status": ["veteran"]}
        return True
    if _FOR_OTHERS.search(name):
        return False
    st0 = t.get("status")
    if re.search(r"장애인\s?가정.{0,4}출산", name) and not st0:
        t["status"] = ["disabled"]
        b["auto"] = {"status": ["disabled"]}
        return True
    if _SICK_EGG.search(name) and not t.get("status"):
        t["status"] = ["illness", "infertility"]
        b["auto"] = {"status": ["illness", "infertility"]}
        return True
    if re.search(r"난자\s?(동결|냉동)", name) and "정자" not in name and not t.get("gender"):
        t["gender"] = "F"
        b["auto"] = {"gender": "F"}
        return True
    child = bool(_CHILD.search(name)) and not _NOT_CHILD.search(name)
    st = set(t.get("status") or [])
    if child and st <= {"worker", "student"} and not any(rx.search(name) for _, rx, _v in _NEED):
        t["household"] = list(CHILD_WANT)
        b["auto"] = {"household": list(CHILD_WANT)}
        return True
    if st:
        return False
    auto: dict = {}
    hit = [(k, v) for k, rx, v in _NEED if rx.search(name)]
    if hit and not (_MIXED.search(_ETC_JOB.sub("", name)) and len(hit) == 1):
        if len({k for k, _ in hit}) == 1:      # 상황과 가구가 섞이면 '둘 다 맞아야' 가 되므로 건드리지 않는다
            auto[hit[0][0]] = sorted({x for _, v in hit for x in v})
    if _BASIC.search(name) and not _MIXED.search(name) and not t.get("incomeBands"):
        auto["incomeBands"] = ["b50"]
    if _SENIOR.search(name) and not hit and not _MIXED.search(name) and t.get("ageMin") is None and t.get("ageMax") is None:
        auto["ageMin"] = 60                    # 60세부터인 사업도 있어 넉넉하게
    if _YOUTH.search(name) and not _YOUTH_NOT.search(name) and t.get("ageMin") is None and t.get("ageMax") is None:
        auto.update(ageMin=18, ageMax=49)      # 지자체마다 34·39·45·49세로 달라 넉넉하게
    if not auto:
        return False
    t.update(auto)
    b["auto"] = auto
    return True


# 알아도 잘 안 받아 가거나 효용이 낮은 것(2026-12-29 사용자 지시). 이름만 보고 정한다.
# 조회수는 새로 등록된 항목이 낮게 나와 기준으로 쓰지 않고, 규칙을 만들 때 대조하는 데만 썼다.
_LOW = re.compile("|".join([
    # 그 자리에서 깎아 주는 시설 요금(미리 신청할 것이 없다)
    r"(관람료|입장료|주차\s?요금|주차료|주차장|체육시설|체육센터|체육관|수영장|캠핑장|야영장|축구장|휴양림|수목원|대피소|체력단련실|강의실|대관료|박물관|미술관|공연장|문화시설|여가\s?시설|문화센터|문화회관).{0,24}(감면|감액|할인|면제|이용료)",
    r"(프로그램|강좌)\s?(수강료|이용료)\s?(감면|할인|면제)", r"주차장\s?(이용|제공)", r"캠핑장\s?제공",
    # 대상별로 쪼갠 소송대리(무료법률구조·무료 법률상담은 남는다)
    r"무료\s?소송대리\s?서비스",
    # 안내·전화 상담·강의
    r"금연\s?(상담|캠프|환경)|금연환경|학점은행제\s?상담|구술심리|학부모온누리|진로상담|진로심리검사|직업심리검사|직업선호도검사",
    r"지식재산.{0,6}교육|IP-Academy|이러닝|강사매칭|디플로마|양성\s?교육|양성과정\s?교육|교육\s?제공|안전교육|식생활교육|법문화교육|금융교육|미래세대\s?교육|역량강화\s?교육|해외학위|서당|주니어닥터|엑스사이언스|자문단|인식\s?개선|캠페인|비즈쿨",
    # 개인이 신청하는 것이 아닌 시설·기관 몫
    r"(복지|보호|재활|자활|요양|생활|지원)시설\s?(운영|기능\s?보강)|(기관|쉼터|학교|학급|마을회관|복지관)\s?(운영비?|조성|건립|기능\s?보강|환경\s?개선)(\s?(지원|사업))*$",
    r"마음편의점\s?조성|기초보장제도\s?운영|성문화센터|자활센터\s?운영|통합사례관리|복지지원단",
    r"경로당|특수학급\s?지원|장애학생지원센터|훈련기관\s?지원|공공임대주택\s?시설\s?개선|어린이집지원|후속관리\s?지원모델|민간자원\s?연계|큰글자책|공공산림가꾸기|방송통신(중|고등)학교|문화예술교육지원|시설물\s?우선\s?임대|진로\s?멘토링|생태\s?나누리|마사회\s?문화센터|심판변론인|뇌건강\s?프로그램|(변경|중지)\s?신청",
    # 행정 처리·자잘한 수수료
    r"저작권\s?등록|종자\s?관련|품종보호|자격증\s?온라인|적성검사\s?간소화|검정\s?과목|학점인정신청|금융\s?수수료|EMS\s?요금",
    # 기간제 조사·감시, 신고 보상, 기부
    r"통계조사원|명예\s?감시원|신고\s?포상|포상금|1인1나눔|생활발명|유모차\s?대여|고충처리|라돈|워케이션",
]))
_LOW_KEEP = re.compile(r"고령운전자|노숙|영주귀국|장난감|일자리창출|활성화\s?일자리|주민자립|치매|정신건강|돌봄|새로일하기|일하기|고용복지|한부모|다문화|산후조리|장사\s?시설|화장|봉안|묘지|자살|긴급전화|폭력|학대|1388|1366|바우처|이용권|취업|창업|훈련|장학|문해|정보화|교통비|수당|급식|부식")


def is_low(b: dict) -> bool:
    name = str(b.get("name") or "")
    return bool(_LOW.search(name)) and not _LOW_KEEP.search(name)


# 지역 기관인데 기관 이름만으로 시도를 못 찾아 전국 항목처럼 나오던 것
_PLACE = [
    (re.compile(r"광주(도시관리공사|환경공단|교통공사)"), "전남광주통합특별시"),
    (re.compile(r"남도장학회"), "전남광주통합특별시"),
    (re.compile(r"녹색에너지연구원"), "전남광주통합특별시"),
    (re.compile(r"벡스코"), "부산광역시"),
    (re.compile(r"경남동행론"), "경상남도"),
    (re.compile(r"신서천발전본부"), "충청남도"),
    (re.compile(r"경북대학교치과병원"), "대구광역시"),
]


def fill_place(b: dict) -> bool:
    r = b.get("region")
    if not isinstance(r, dict):
        return False
    if r.get("sido"):           # 복지로: '경기도 경기도 안양시 청년정책관' 처럼 부서 앞에만 시군구가 적힌 것
        m = None if r.get("sigungu") else re.match(r"(\S+)\s+\1\s+(\S+[시군구])(\s|$)", str(b.get("agency") or ""))
        if m:
            r["sigungu"] = m.group(2)
        return bool(m)
    text = f"{b.get('agency') or ''} {b.get('name') or ''}"
    for rx, sido in _PLACE:
        if rx.search(text):
            r["sido"] = sido
            return True
    return False


# 많이 찾고 금액·효용이 큰 것(big 4 > 3 > 2 > 1). 앱이 '먼저 볼 것'을 고를 때 쓴다. 자격 판정과는 상관없다.
# 정부24 조회수 상위와 돈·주거·일자리·육아 성격을 보고 2026-12-29에 정했다. low=소득이 낮다고 고른 사람에게만 앞세운다.
_BIG = [
    (4, True, r"^생계급여$|^긴급복지\s?생계지원$|^주거급여\s?\(|^의료급여\s?\(의료급여\)$"),          # 당장 생활이 걸린 돈
    (4, False, r"^구직급여$|^육아휴직급여$|^부모급여\s?지원$|^첫만남이용권|^기초연금$|^청년\s?월세\s?(한시\s?)?(특별\s?)?지원|^서울시\s?청년\s?월세"),
    (3, False, r"^청년\s?월세\s?(한시\s?)?(특별\s?)?지원|^서울시\s?청년\s?월세|^K-패스$|^국민내일배움카드$|^근로·자녀장려금$|^청년미래적금$|^국민취업지원제도$|^구직급여$|^육아휴직급여$|^부모급여\s?지원$|^아동수당$|^첫만남이용권|^기초연금$|^노령연금$|^국가장학금\s?Ⅰ유형|청년\s?문화(예술)?\s?패스|청년만원\+문화패스"),
    (2, False, r"청년.{0,12}(월세|임차료|주거비)|청년.{0,14}(이사비|중개보수)|신혼부부.{0,12}(월세|주거비|임차료)|출산\s?(지원금|장려금|축하금)|산후조리\s?(비|경비|비용)|산후조리원?비|임산부.{0,6}교통비|전입\s?(지원금|장려금|축하금)|"
               r"구직\s?(활동\s?)?(지원금|수당)|면접\s?(수당|정장|비)|청년수당|청년\s?기본소득|어르신.{0,8}(교통비|교통카드)|어르신.{0,14}임플란트|노인\s?(의치|일자리)|^노인맞춤돌봄|(어린이|65세\s?이상).{0,8}국가\s?예방접종|^임신.?출산\s?진료비|^탄소중립포인트제|^평생교육이용권|^주거급여"),
    (1, False, r"시험\s?응시료|자격증?.{0,8}응시료|응시료\s?지원|교통비\s?지원|지역화폐|사랑상품권|안전보험|마음건강|마음투자|^에너지캐시백|주택용\s?에너지캐시백|K-디지털\s?트레이닝|대상포진|건강검진비?\s?지원|점심밥|무료\s?법률상담|행복주택|매입임대|전세임대|통합공공임대|국민임대|장기전세"),
    (3, True, r"^생계급여$|^주거급여\s?\(|청년내일저축계좌\)?$|^의료급여\s?\(의료급여\)$|^에너지바우처$|통합문화이용권\(문화누리카드\)$|통신요금\s?감면$|전기\s?요금\s?복지할인|^긴급복지\s?생계지원$"),
]
_BIG = [(n, low, re.compile(rx)) for n, low, rx in _BIG]


# 돈으로 받는 것(현금·환급·포인트·이용권). 빌리는 돈, 깎아 주는 것, 상담·교육, 사고가 나야 받는 것은 아니다.
_CASH = re.compile(r"지원금|수당|장려금|축하금|격려금|급여|월세|임차료|주거비|이사비|중개보수|환급|생활비|생계지원|기본소득|연금|장학금|등록금|응시료|면접비|치료비|의료비|검사비|진료비|교통비|교통카드|K-패스|바우처|이용권|문화(예술)?\s?패스|만원\+|누리카드|복지카드|포인트|적금|저축계좌|첫만남|산후조리비|산후조리\s?(경비|비용)|에너지\s?캐시백")
_NOT_CASH = re.compile(r"감면|할인|면제|대출|융자|이자|보증|대여|상담|훈련|교육|보험|추모|장사시설|장례|사망|유공|보훈|참전|재해|피해|포상|운영|설치|체납|압류|상환")


def fill_cash(b: dict) -> bool:
    b.pop("cash", None)
    name = str(b.get("name") or "")
    if _CASH.search(name) and not _NOT_CASH.search(name):
        b["cash"] = True
        return True
    return False


_MANUAL = Path(__file__).resolve().parent / "manual_benefits.json"


def add_manual(items: list[dict], today: str | None = None, path: Path | None = None) -> int:
    """공공데이터에 아직 없는 큰 제도를 손으로 넣는다. 공공데이터에 replacedBy 이름이 새로 올라오거나(newStart 뒤 접수) until 이 지나면 저절로 빠진다."""
    today, path = today or date.today().isoformat(), path or _MANUAL
    items[:] = [b for b in items if b.get("source") != "notice"]
    if not path.is_file():
        return 0
    n = 0
    for x in json.loads(path.read_text(encoding="utf-8")):
        rule = x.pop("_rule")
        real = any(re.search(rule["replacedBy"], str(b.get("name"))) and not (b.get("region") or {}).get("sido")
                   and max(str((b.get("deadline") or {}).get("start") or ""), str((b.get("deadline") or {}).get("end") or "")) >= rule["newStart"] for b in items)
        if not real and today <= rule["until"]:
            items.append(x)
            n += 1
    return n


def fill_big(b: dict) -> bool:
    b.pop("big", None)
    b.pop("bigLow", None)
    name = str(b.get("name") or "")
    if re.match(r"\(?\s?(변경|중지)", name):      # 이미 받는 사람의 변경 신고
        return False
    for n, low, rx in sorted(_BIG, key=lambda x: -x[0]):
        if rx.search(name):
            b["big"] = n
            if low or re.search(r"의료급여|수급자|수급권자|저소득", name):
                b["bigLow"] = True
            return True
    return False


# 이름이 달라 hide_same 이 못 찾는 같은 사업(남기는 쪽 이름 → 접는 쪽 이름). 남기는 쪽이 자료에 있을 때만 접는다
_ALIAS = [
    (r"^K-패스$", r"^대중교통비\s?환급\s?지원\(모두의카드\)$"),
    (r"^국민내일배움카드$", r"^국민내일배움카드제"),
    (r"^자산형성지원사업\(청년내일저축계좌\)$", r"^청년내일저축계좌$"),
    (r"^통합문화이용권\(문화누리카드\)$", r"^통합문화이용권(\(문화누리카드\)\s?서비스)?$"),
    (r"^생계급여$", r"^생계급여\(맞춤형\s?급여\)$"),
    (r"^국가장학금\s?Ⅰ유형", r"^국가장학금\(Ⅰ,\s?Ⅱ유형\)$"),
    (r"^기존주택\s?매입임대주택", r"^기존주택등\s?매입임대주택"),
    (r"^통합공공임대주택\s?공급$", r"^통합공공임대$"),
    (r"^전국민\s?마음투자\s?지원$", r"^정신건강\s?심리상담\s?바우처사업$"),
    (r"^취약계층\s?통신요금감면$", r"^이동통신요금감면$"),
]


def hide_alias(items: list[dict]) -> int:
    nat = [b for b in items if not (b.get("region") or {}).get("sido") and not b.get("kind")]
    n = 0
    for keep, drop in _ALIAS:
        if not any(re.search(keep, str(b.get("name"))) for b in nat):
            continue
        for b in nat:
            if not b.get("kind") and re.search(drop, str(b.get("name"))):
                b["kind"] = "minor"
                n += 1
    return n


_SOURCE_ORDER = {"gov24": 0, "welfare_local": 1, "welfare_central": 2}


def _same_key(b: dict) -> tuple | None:
    r = b.get("region") or {}
    n = re.sub(r"[^0-9A-Za-z가-힣ⅠⅡ]+", "", str(b.get("name") or ""))
    n = re.sub(r"(지원|사업|서비스|제공|지급)+$", "", n)
    return (r.get("sido"), r.get("sigungu"), n) if len(n) >= 3 else None


def hide_same(items: list[dict], today: str | None = None) -> int:
    """정부24와 복지로에 이름만 조금 다르게 함께 있는 같은 사업은 조건 칸이 정확한 정부24 쪽만 보인다.
    같은 출처 안의 같은 이름은 다른 사업일 수 있어 둔다. 정부24 쪽 마감이 지났으면 복지로 쪽을 남긴다."""
    today = today or date.today().isoformat()
    best: dict[tuple, int] = {}
    for b in items:
        k, dl = _same_key(b), b.get("deadline") or {}
        if k and not (dl.get("end") and dl["end"] < today):
            best[k] = min(_SOURCE_ORDER.get(b.get("source"), 9), best.get(k, 9))
    n = 0
    for b in items:
        k = _same_key(b)
        if k and b.get("kind") != "minor" and _SOURCE_ORDER.get(b.get("source"), 9) > best.get(k, 9):
            b["kind"] = "minor"
            n += 1
    return n


def fill_kind(items: list[dict]) -> dict[str, int]:
    """모든 항목에 kind 를 새로 매긴다(이전 값을 다시 쓰는 항목도). 개인용이면 칸을 두지 않는다."""
    n: dict[str, int] = {}
    for b in items:
        b.pop("kind", None)
        _undo(b)
        fill_place(b)
        fill_big(b)
        fill_cash(b)
        k = "minor" if is_low(b) else kind_of(b)
        if k:
            b["kind"] = k
            n[k] = n.get(k, 0) + 1
        if k not in ("biz", "farm") and fill_needs(b):
            n["needs"] = n.get("needs", 0) + 1
    n["same"] = hide_same(items) + hide_alias(items)
    return n
