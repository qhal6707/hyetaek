/* Core.guideData — 공공데이터 연결 없이도 쓸 수 있는 안내 자료(상황별 할 일·해마다 오는 일정·숨은 돈 찾기·상담 전화).
   원칙: 모든 항목에 근거(src)를 붙인다. CHECKED 날에 법령 원문·기관 안내로 확인한 것만 적고, 확인 못 한 숫자는 쓰지 않는다.
   고칠 때: 값을 바꾸면 CHECKED 도 바꾼다. 180일이 지나면 화면이 '다시 확인 중' 안내를 띄운다(Core.guide.stale).
   할 일의 soft = 그 날이 지나도 늦지 않은 일(지난 뒤에는 날짜 대신 이 문장을 보여 준다). startLabel = 시작하는 날의 이름.
   rule 문법(끝나는 날 계산)은 core/guide.js 맨 위 설명 참고. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else { root.HkCore = root.HkCore || {}; root.HkCore.guideData = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var CHECKED = "2026-12-17";
  function law(name, art) { return { name: name + (art ? " " + art : ""), url: "https://www.law.go.kr/법령/" + name.replace(/\s/g, "") }; }
  var U = {
    gov: "https://www.gov.kr/", move: "https://www.gov.kr/portal/onestopSvc/transferReport", birth: "https://www.gov.kr/portal/onestopSvc/happyBirth",
    inherit: "https://www.gov.kr/portal/onestopSvc/safeInheritance", alimi: "https://plus.gov.kr/portal/benefitV2/",
    bokjiro: "https://www.bokjiro.go.kr/ssis-tbu/index.do", mock: "https://www.bokjiro.go.kr/ssis-tbu/twatbz/mkclAsis/mkclPage.do",
    rent: "https://rtms.molit.go.kr", family: "https://efamily.scourt.go.kr", hometax: "https://www.hometax.go.kr", wetax: "https://www.wetax.go.kr",
    work24: "https://www.work24.go.kr", nhis: "https://www.nhis.or.kr", nps: "https://www.nps.or.kr", pension: "https://basicpension.mohw.go.kr",
    care: "https://www.longtermcare.or.kr", klac: "https://www.klac.or.kr", khug: "https://www.khug.or.kr", kosaf: "https://www.kosaf.go.kr",
    applyhome: "https://www.applyhome.co.kr", myhome: "https://www.myhome.go.kr", ntsInherit: "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7725",
    h129: "https://www.129.go.kr", kinfa: "https://www.kinfa.or.kr", energy: "https://www.energyv.or.kr", culture: "https://www.mnuri.kr"
  };

  /* ---------------- 상황별 할 일 ----------------
     dates: 사용자가 넣는 날짜(첫 번째가 기본). tasks: rule 이 있으면 날짜를 계산하고, 없으면 할 일로만 보여 준다. */
  var SITUATIONS = [
    { id: "move", icon: "home", title: "이사해요", q: "이사할 때 무엇부터 해야 할까요?", sub: "전입신고·임대차 신고",
      dates: [{ key: "base", label: "새집에 들어가는 날", hint: "전입신고 기한을 세는 날이에요." }, { key: "contract", label: "전·월세 계약한 날", opt: true, hint: "전·월세로 이사할 때만 넣으세요. 임대차 신고 기한을 세요." }],
      tasks: [
        { id: "report", t: "전입신고 하기", d: "새집에 들어간 날부터 14일 안에 해야 해요. 기간을 넘기면 과태료(5만원 이하)가 나올 수 있어요.", rule: { base: "base", start: {}, end: { days: 14 } }, end: "기한",
          go: { label: "정부24에서 전입신고", url: U.move }, src: law("주민등록법", "제16조·제40조") },
        { id: "rent", t: "전·월세 계약 신고하기", d: "보증금이 6천만원을 넘거나 월세가 30만원을 넘으면 계약한 날부터 30일 안에 신고해요. 수도권·광역시·세종·제주와 도의 시 지역이 대상이에요(도의 군 지역은 빠져요). 금액을 바꾸지 않은 재계약은 안 해도 돼요.", rule: { base: "contract", start: {}, end: { days: 30 } }, end: "기한",
          go: { label: "임대차 신고하기", url: U.rent }, src: law("부동산 거래신고 등에 관한 법률", "제6조의2") },
        { id: "stamp", t: "확정일자까지 받았는지 확인", d: "전입신고와 확정일자를 모두 갖춰야, 집이 경매로 넘어가도 뒤에 잡힌 빚보다 먼저 보증금을 돌려받을 권리가 생겨요. 임대차 신고 때 계약서를 함께 내면 확정일자를 받은 것으로 봐요.",
          src: law("주택임대차보호법", "제3조의2") },
        { id: "repair", t: "살던 집에서 장기수선충당금 돌려받기", d: "아파트 관리비에 들어 있는 장기수선충당금은 집주인이 낼 돈이에요. 세입자가 대신 냈다면 이사 나갈 때 집주인에게 돌려 달라고 하세요. 관리사무소에서 납부 확인서를 떼면 돼요.", money: true,
          src: law("공동주택관리법 시행령", "제31조") },
        { id: "again", t: "새 동네 혜택 다시 보기", d: "시·도와 시·군·구가 주는 혜택은 사는 곳이 바뀌면 달라져요. 내 정보에서 주소만 바꾸면 다시 추려 드려요.", go: { label: "사는 곳 바꾸기", route: "edit/2" } }
      ] },
    { id: "lease", icon: "flag", title: "전·월세가 끝나가요", q: "계약이 끝나기 전에 언제 말해야 할까요?", sub: "재계약·보증금",
      dates: [{ key: "base", label: "계약이 끝나는 날", hint: "계약서에 적힌 마지막 날이에요." }],
      tasks: [
        { id: "tell", t: "더 살지, 나갈지 집주인에게 알리기", d: "계약이 끝나기 6개월 전부터 2개월 전 사이에 알려야 해요. 이 기간에 '갱신요구권'을 쓰면 집주인은 정해진 사유 없이는 거절하지 못해요. 문자처럼 기록이 남는 방법이 좋아요.", rule: { base: "base", start: { months: -6 }, end: { months: -2, days: -1 } }, end: "기한", startLabel: "알릴 수 있는 첫날",
          src: law("주택임대차보호법", "제6조·제6조의3") },
        { id: "silent", t: "아무 말 없이 지나갔다면", d: "같은 조건으로 계약이 이어져요. 이때 세입자는 언제든 나가겠다고 알릴 수 있고, 집주인이 그 말을 들은 날부터 3개월이 지나면 계약이 끝나요.", src: law("주택임대차보호법", "제6조의2") },
        { id: "deposit", t: "보증금을 못 받고 이사해야 한다면", d: "짐을 빼거나 주소를 옮기기 전에 법원에 임차권등기명령을 신청하세요. 등기가 된 뒤에 이사해야 보증금을 지킬 권리가 이어져요.", tel: "132",
          go: { label: "대한법률구조공단", url: U.klac }, src: law("주택임대차보호법", "제3조의3") },
        { id: "guarantee", t: "전세보증금 반환보증 확인하기", d: "집주인이 보증금을 못 돌려줄 때 대신 받을 수 있는 보증이에요. 가입할 수 있는 기간과 집 조건이 정해져 있으니 계약 초반에 확인하세요.", go: { label: "주택도시보증공사", url: U.khug }, src: { name: "주택도시보증공사(HUG)", url: U.khug } },
        { id: "repair", t: "장기수선충당금 돌려받기", d: "관리비로 대신 낸 장기수선충당금은 나갈 때 집주인에게 돌려받아요.", money: true, src: law("공동주택관리법 시행령", "제31조") }
      ] },
    { id: "baby", icon: "gift", title: "아이가 태어나요", q: "아이가 태어나면 언제까지 신청해야 할까요?", sub: "출생신고·부모급여",
      dates: [{ key: "base", label: "태어난 날 또는 출산 예정일", hint: "아직이면 예정일을 넣고, 태어난 뒤 바꿔 주세요." }],
      tasks: [
        { id: "voucher", t: "임신·출산 진료비 이용권 신청", d: "임신이 확인되면 신청할 수 있어요. 한 아이는 100만원, 쌍둥이 이상은 140만원까지 진료비에 쓸 수 있고 출산한 날부터 2년이 되는 날까지 써요.", money: true, tel: "1577-1000",
          go: { label: "국민건강보험공단", url: U.nhis }, src: law("국민건강보험법 시행령", "제23조") },
        { id: "dad", t: "배우자 출산휴가 쓰기", d: "20일을 쓸 수 있고 세 번까지 나눌 수 있어요. 출산 예정일 50일 전부터 아이가 태어난 날 뒤 120일 안에 써야 해요.", rule: { base: "base", start: { days: -50 }, end: { days: 120 } }, end: "마지막 날", startLabel: "쓸 수 있는 첫날",
          src: law("남녀고용평등과 일ㆍ가정 양립 지원에 관한 법률", "제18조의2") },
        { id: "report", t: "출생신고 하기", d: "태어난 날을 넣어 한 달 안에 해야 해요. 주민센터에 가거나 온라인으로 할 수 있어요.", rule: { base: "base", start: {}, end: { months: 1, incl: true } }, end: "기한",
          go: { label: "전자가족관계등록", url: U.family }, src: law("가족관계의 등록 등에 관한 법률", "제44조·제37조") },
        { id: "happy", t: "행복출산으로 한꺼번에 신청", d: "부모급여·아동수당·첫만남이용권 등을 한 번에 신청해요. 태어난 날을 넣어 60일 안에 신청해야 태어난 달부터 받아요. 늦으면 지난달 몫을 못 받을 수 있어요.", money: true, rule: { base: "base", start: {}, end: { days: 59 } }, end: "기한",
          go: { label: "정부24 행복출산", url: U.birth }, src: { name: "정부24 행복출산 · 아동수당법 제10조", url: U.birth } },
        { id: "leave", t: "육아휴직 급여 신청", d: "휴직을 시작하고 한 달이 지나면 신청할 수 있어요. 휴직이 끝난 뒤 12개월이 지나면 받을 수 없어요.", money: true, tel: "1350", go: { label: "고용24", url: U.work24 }, src: law("고용보험법", "제70조") },
        { id: "change", t: "2027년에 바뀌는 제도 확인", d: "2027년에 출산·아동 지원 제도가 바뀔 예정이에요. 새 금액과 대상은 신청할 때 복지로에서 다시 확인하세요.", go: { label: "복지로", url: U.bokjiro }, src: { name: "복지로", url: U.bokjiro } }
      ] },
    { id: "quit", icon: "swap", title: "회사를 그만둬요", q: "퇴사하면 무엇을 챙겨야 할까요?", sub: "퇴직금·실업급여",
      dates: [{ key: "base", label: "마지막으로 일한 날", hint: "퇴직금과 실업급여 날짜를 세요." }, { key: "bill", label: "지역 건강보험료 첫 고지서의 납부기한", opt: true, hint: "고지서를 받은 뒤에 넣으세요." }],
      tasks: [
        { id: "pay", t: "퇴직금과 남은 월급 받기", d: "회사는 그만둔 날부터 14일 안에 줘야 해요(서로 합의하면 늦출 수 있어요). 못 받으면 고용노동부에 진정할 수 있어요.", money: true, tel: "1350", rule: { base: "base", start: {}, end: { days: 14 } }, end: "회사가 줄 기한",
          src: law("근로기준법", "제36조") },
        { id: "job", t: "실업급여는 바로 신청하기", d: "그만둔 다음 날부터 12개월이 지나면 남은 날이 있어도 받을 수 없어요. 신청이 늦을수록 손해라 바로 하세요. 스스로 그만둔 경우는 사유에 따라 안 될 수 있어요.", money: true, tel: "1350", rule: { base: "base", start: { days: 1 }, end: { months: 12 } }, end: "받을 수 있는 마지막 날", startLabel: "신청 시작",
          go: { label: "고용24에서 신청", url: U.work24 }, src: law("고용보험법", "제48조") },
        { id: "nhis", t: "건강보험료가 올랐다면 임의계속가입", d: "퇴사하고 지역가입자가 되어 보험료가 올랐다면, 회사 다닐 때 내던 수준으로 최대 36개월 낼 수 있는 제도예요. 첫 고지서 납부기한에서 2개월 안에 신청해야 해요. 직장에 다닌 기간 조건이 있으니 공단에 먼저 물어보세요.", tel: "1577-1000", rule: { base: "bill", start: {}, end: { months: 2 } }, end: "기한",
          go: { label: "국민건강보험공단", url: U.nhis }, src: law("국민건강보험법", "제110조") },
        { id: "credit", t: "국민연금 실업크레딧 신청", d: "실업급여를 받는 동안 국민연금 보험료 일부를 나라가 내 줘요. 실업급여가 끝나는 달의 다음 달 15일까지 신청하세요.", money: true, tel: "1355", go: { label: "국민연금공단", url: U.nps }, src: law("국민연금법 시행령", "제25조의3") },
        { id: "tax", t: "다음 해 5월 종합소득세로 공제 챙기기", d: "연말에 회사에 다니지 않으면 의료비·월세 같은 공제를 못 받았을 수 있어요. 다음 해 5월에 직접 신고하면 돌려받을 수 있어요.", money: true, rule: { base: "base", start: { nextYear: "05-01" }, end: { nextYear: "05-31" } }, end: "신고 마감", startLabel: "신고 시작",
          go: { label: "홈택스", url: U.hometax }, src: law("소득세법", "제70조") }
      ] },
    { id: "parent", icon: "users", title: "부모님이 곧 65세예요", q: "부모님 연금과 돌봄은 언제 신청할까요?", sub: "기초연금·장기요양",
      dates: [{ key: "base", label: "부모님 생년월일", birth: true, hint: "만 65세가 되는 달을 계산해요." }],
      tasks: [
        { id: "pension", t: "기초연금 신청하기", d: "만 65세 생일이 있는 달의 한 달 전 1일부터 신청할 수 있어요. 신청한 달부터 나오고 지난달 몫은 주지 않으니 늦지 않게 하세요. 소득과 재산을 함께 봐요.", money: true, tel: "1355", rule: { base: "base", start: { years: 65, months: -1, first: true }, end: { years: 65, last: true } }, end: "첫 달부터 받는 마지막 날", startLabel: "신청 시작", soft: "지금 바로 신청할 수 있어요. 신청한 달부터 나와요.",
          go: { label: "기초연금 안내", url: U.pension }, src: law("기초연금법", "제14조") },
        { id: "care", t: "거동이 불편하시면 장기요양등급 신청", d: "65세 이상이거나 치매·뇌혈관질환 같은 노인성 질병이 있으면 신청할 수 있어요. 등급이 나오면 방문요양·시설 이용 등을 할 수 있어요.", tel: "1577-1000", go: { label: "노인장기요양보험", url: U.care }, src: law("노인장기요양보험법", "제2조·제16조") },
        { id: "local", t: "부모님 정보로 혜택 찾아보기", d: "가족 정보를 따로 넣으면 부모님이 사는 곳의 어르신 혜택을 대신 찾아볼 수 있어요.", go: { label: "가족 추가하기", route: "me" } }
      ] },
    { id: "wed", icon: "bookmark", title: "결혼해요", q: "혼인신고 전후로 챙길 게 있을까요?", sub: "세액공제·청약",
      dates: [{ key: "base", label: "혼인신고한 날(할 날)", hint: "세액공제는 혼인신고한 해를 기준으로 봐요." }],
      tasks: [
        { id: "report", t: "혼인신고 하기", d: "결혼식이 아니라 혼인신고를 해야 법으로 부부가 돼요. 성인 증인 두 명의 서명이 필요해요.", go: { label: "전자가족관계등록", url: U.family }, src: law("민법", "제812조") },
        { id: "credit", t: "혼인 세액공제 챙기기", d: "2026년 12월 31일까지 혼인신고를 하면 평생 한 번, 한 사람에 50만원씩 세금에서 빼 줘요. 2027년에도 이어지는지는 아직 확인하지 못했어요.", money: true, fixed: { end: "2026-12-31" }, end: "혼인신고 마감",
          go: { label: "홈택스", url: U.hometax }, src: law("조세특례제한법", "제92조") },
        { id: "apply", t: "청약 가점 다시 계산하기", d: "혼인신고일과 배우자 청약통장 때문에 점수가 달라질 수 있어요.", go: { label: "청약 탭 열기", route: "apply" } }
      ] },
    { id: "biz", icon: "building", title: "사업을 시작·정리해요", q: "사업 신고는 언제까지 해야 할까요?", sub: "사업자등록·부가세",
      dates: [{ key: "base", label: "사업을 시작한 날", opt: true, hint: "사업자등록 기한을 세요." }, { key: "close", label: "사업을 접은 날", opt: true, hint: "마지막 부가세 신고 기한을 세요." }],
      tasks: [
        { id: "open", t: "사업자등록 하기", d: "시작한 날부터 20일 안에 세무서나 홈택스에서 해요. 시작하기 전에 미리 할 수도 있어요.", tel: "126", rule: { base: "base", start: {}, end: { days: 20 } }, end: "기한", go: { label: "홈택스", url: U.hometax }, src: law("부가가치세법", "제8조") },
        { id: "vat", t: "마지막 부가세 신고하기", d: "사업을 접으면 접은 달의 다음 달 25일까지 부가가치세를 신고해야 해요. 폐업신고와는 따로예요.", tel: "126", rule: { base: "close", start: {}, end: { nextMonthDay: 25 } }, end: "신고 마감", go: { label: "홈택스", url: U.hometax }, src: law("부가가치세법", "제49조") },
        { id: "help", t: "운영자금·재기 지원 상담", d: "정책서민금융과 채무 상담은 서민금융진흥원에서 무료로 해요. 먼저 돈을 보내라고 하면 사기예요.", tel: "1397", go: { label: "서민금융진흥원", url: U.kinfa }, src: { name: "서민금융진흥원", url: U.kinfa } }
      ] },
    { id: "loss", icon: "memo", title: "가족이 세상을 떠났어요", q: "사망신고와 상속은 언제까지 해야 할까요?", sub: "사망신고·상속",
      dates: [{ key: "base", label: "돌아가신 날", hint: "며칠 뒤에 아셨다면 일부 기한은 안 날부터 세요." }],
      tasks: [
        { id: "report", t: "사망신고 하기", d: "알게 된 날을 넣어 한 달 안에 주민센터 등에서 해요.", rule: { base: "base", start: {}, end: { months: 1, incl: true } }, end: "기한", src: law("가족관계의 등록 등에 관한 법률", "제84조·제37조") },
        { id: "find", t: "남긴 재산·빚 한 번에 조회하기", d: "안심상속 원스톱서비스로 예금·보험·땅·세금·빚을 함께 확인해요. 사망신고할 때 같이 신청하면 편해요. 돌아가신 달의 마지막 날부터 1년 안에 신청해요.", rule: { base: "base", start: {}, end: { months: 12, last: true } }, end: "기한",
          go: { label: "정부24 안심상속", url: U.inherit }, src: { name: "정부24 안심상속 원스톱서비스", url: U.inherit } },
        { id: "giveup", t: "빚이 더 많으면 상속포기·한정승인", d: "상속이 시작된 걸 안 날부터 3개월 안에 가정법원에 신고해야 해요. 그냥 지나가면 빚까지 물려받을 수 있어요.", tel: "132", rule: { base: "base", start: {}, end: { months: 3 } }, end: "기한", go: { label: "대한법률구조공단", url: U.klac }, src: law("민법", "제1019조·제1041조") },
        { id: "tax", t: "상속세·취득세 신고하기", d: "돌아가신 달의 마지막 날부터 6개월 안에 신고해요. 낼 세금이 없어도 신고가 필요한지 세무서에 물어보세요.", tel: "126", rule: { base: "base", start: {}, end: { months: 6, last: true } }, end: "신고 마감", go: { label: "국세청 상속세 안내", url: U.ntsInherit }, src: { name: "상속세 및 증여세법 제67조 · 지방세법 제20조", url: "https://www.law.go.kr/법령/상속세및증여세법" } },
        { id: "pension", t: "국민연금 유족 급여 물어보기", d: "국민연금에 가입했던 분이면 유족연금이나 일시금 대상인지 국민연금공단에 확인하세요.", money: true, tel: "1355", go: { label: "국민연금공단", url: U.nps }, src: { name: "국민연금공단", url: U.nps } }
      ] },
    { id: "hard", icon: "phone", title: "당장 생활이 어려워요", q: "급할 때 어디에 먼저 연락할까요?", sub: "긴급복지·상담",
      dates: [],
      tasks: [
        { id: "urgent", t: "긴급복지 지원 요청하기", d: "갑자기 일을 잃거나, 크게 아프거나, 집을 잃는 등 위기가 왔을 때 생계비·의료비·주거를 먼저 돕는 제도예요. 가족이 대신 요청할 수 있고 이웃도 알릴 수 있어요. 129로 전화하거나 주민센터로 가세요.", money: true, tel: "129", go: { label: "보건복지상담센터", url: U.h129 }, src: law("긴급복지지원법", "제2조·제7조") },
        { id: "mock", t: "기초생활 급여 대상인지 미리 계산", d: "복지로 모의계산에 소득과 재산을 넣으면 생계·의료·주거·교육급여 등을 가늠해 볼 수 있어요. 결과는 참고용이고 실제 조사는 주민센터가 해요.", go: { label: "복지로 모의계산", url: U.mock }, src: { name: "복지로", url: U.mock } },
        { id: "debt", t: "빚이 버거우면 공적 상담부터", d: "서민금융진흥원이 정책 대출과 채무조정 상담을 연결해 줘요. 수수료를 먼저 달라는 곳은 피하세요.", tel: "1397", go: { label: "서민금융진흥원", url: U.kinfa }, src: { name: "서민금융진흥원", url: U.kinfa } },
        { id: "law", t: "법률 문제는 무료 상담", d: "월급을 못 받았거나 집에서 쫓겨날 위기라면 대한법률구조공단에서 무료로 상담해요.", tel: "132", go: { label: "대한법률구조공단", url: U.klac }, src: { name: "대한법률구조공단", url: U.klac } },
        { id: "mind", t: "혼자 견디기 힘들다면", d: "마음이 너무 힘들 때는 자살예방 상담전화 109로 24시간 이야기할 수 있어요.", tel: "109", src: { name: "보건복지상담센터", url: U.h129 } }
      ] }
  ];

  /* ---------------- 해마다 오는 일정 ----------------
     from/to = "MM-DD". who = 해당되는 사람(화면에 그대로 보임). need = 프로필로 가릴 조건(없으면 모두에게). */
  var YEARLY = [
    { id: "vat-2", t: "부가세 확정신고 (하반기)", from: "01-01", to: "01-25", who: "개인사업자라면", need: "founder", end: "신고·납부 마감", cat: "세금", d: "7~12월에 번 것에 대한 부가가치세를 신고하고 내요.", go: { label: "홈택스", url: U.hometax }, src: law("부가가치세법", "제49조") },
    { id: "car-year", t: "자동차세 1년 치 미리 내기", from: "01-16", to: "01-31", who: "자동차가 있다면", end: "신청·납부 마감", cat: "세금", money: true, d: "1월에 1년 치를 한꺼번에 내면 세금을 깎아 줘요. 깎아 주는 비율은 해마다 위택스에서 확인하세요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제128조") },
    { id: "work-half-2", t: "근로장려금 반기 신청 (하반기분)", from: "03-01", to: "03-15", who: "월급만 받는 저소득 가구라면", need: "worker", end: "신청 마감", cat: "지원금", money: true, d: "지난해 하반기에 일한 소득으로 신청해요. 소득과 재산 기준이 있어요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("조세특례제한법", "제100조의6") },
    { id: "work-main", t: "근로·자녀장려금 정기 신청", from: "05-01", to: "05-31", who: "소득이 적은 일하는 가구라면", end: "신청 마감", cat: "지원금", money: true, d: "일을 하지만 소득이 적은 가구에 주는 지원금이에요. 안내문을 못 받아도 직접 신청할 수 있어요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("조세특례제한법", "제100조의6") },
    { id: "income-tax", t: "종합소득세 신고", from: "05-01", to: "05-31", who: "프리랜서·사업소득이 있다면", end: "신고·납부 마감", cat: "세금", money: true, d: "3.3%를 떼고 받은 돈이 있으면 신고해서 돌려받을 수 있어요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("소득세법", "제70조") },
    { id: "work-late", t: "근로·자녀장려금 늦은 신청", from: "06-01", to: "11-30", who: "5월에 놓쳤다면", end: "마지막 날", cat: "지원금", money: true, quiet: true, d: "정기 신청을 놓쳐도 6개월 안에 신청할 수 있어요. 대신 95%만 받아요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("조세특례제한법", "제100조의6·제100조의7") },
    { id: "car-1", t: "자동차세 내기 (상반기)", from: "06-16", to: "06-30", who: "자동차가 있다면", end: "납부 마감", cat: "세금", d: "1월에 1년 치를 냈다면 안 내도 돼요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제128조") },
    { id: "vat-1", t: "부가세 확정신고 (상반기)", from: "07-01", to: "07-25", who: "개인사업자라면", need: "founder", end: "신고·납부 마감", cat: "세금", d: "1~6월에 번 것에 대한 부가가치세를 신고하고 내요.", go: { label: "홈택스", url: U.hometax }, src: law("부가가치세법", "제49조") },
    { id: "home-1", t: "재산세 내기 (주택 절반·건물)", from: "07-16", to: "07-31", who: "집이나 건물이 있다면", end: "납부 마감", cat: "세금", d: "주택분 재산세의 절반과 건물분이 나와요. 나머지 절반은 9월이에요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제115조") },
    { id: "resident", t: "주민세 내기", from: "08-16", to: "08-31", who: "세대주라면", end: "납부 마감", cat: "세금", d: "세대주에게 해마다 한 번 나오는 지방세예요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제79조") },
    { id: "work-half-1", t: "근로장려금 반기 신청 (상반기분)", from: "09-01", to: "09-15", who: "월급만 받는 저소득 가구라면", need: "worker", end: "신청 마감", cat: "지원금", money: true, d: "올해 상반기에 일한 소득으로 신청해요. 소득과 재산 기준이 있어요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("조세특례제한법", "제100조의6") },
    { id: "home-2", t: "재산세 내기 (주택 절반·토지)", from: "09-16", to: "09-30", who: "집이나 땅이 있다면", end: "납부 마감", cat: "세금", d: "주택분 재산세의 나머지 절반과 토지분이 나와요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제115조") },
    { id: "big-home", t: "종합부동산세 내기", from: "12-01", to: "12-15", who: "집·땅의 공시가격 합이 크다면", end: "납부 마감", cat: "세금", quiet: true, d: "고지서를 받은 사람만 내면 돼요.", tel: "126", go: { label: "홈택스", url: U.hometax }, src: law("종합부동산세법", "제16조") },
    { id: "car-2", t: "자동차세 내기 (하반기)", from: "12-16", to: "12-31", who: "자동차가 있다면", end: "납부 마감", cat: "세금", d: "1월에 1년 치를 냈다면 안 내도 돼요.", go: { label: "위택스", url: U.wetax }, src: law("지방세법", "제128조") },
    { id: "checkup", t: "국가 건강검진 받기", from: "01-01", to: "12-31", who: "올해 검진 대상이라면", need: "checkup", end: "올해 마지막 날", cat: "건강", late: 60, d: "건강보험 일반검진은 2년에 한 번이에요. 보통 태어난 해와 같은 짝수·홀수 해에 받아요. 12월에는 병원이 붐비니 예약부터 하세요.", tel: "1577-1000", go: { label: "국민건강보험공단", url: U.nhis }, src: law("국민건강보험법 시행령", "제25조") }
  ];
  /* 날짜가 정해지지 않아 달만 알려 주는 것 */
  var APPROX = [
    { id: "year-end", month: 1, t: "연말정산 간소화 자료 열리는 날", when: "1월 중순", who: "직장인이라면", need: "worker", d: "홈택스에서 의료비·카드값 같은 공제 자료를 내려받아요. 정확한 날은 국세청이 해마다 알려요.", go: { label: "홈택스", url: U.hometax }, src: { name: "국세청 홈택스", url: U.hometax } }
  ];
  /* 올해만 있는 일정(지나면 저절로 사라진다) */
  var FIXED = [
    { id: "kosaf-27-1", t: "국가장학금 1차 신청 (2027년 1학기)", start: "2026-11-24", date: "2027-01-07", who: "대학생이라면", need: "student", end: "신청 마감 (저녁 6시)", cat: "지원금", money: true, d: "재학생은 1차에 신청하는 게 원칙이에요. 서류와 가구원 동의는 1월 14일 저녁 6시까지예요.", tel: "1599-2000", go: { label: "한국장학재단", url: U.kosaf }, src: { name: "교육부 보도자료(KDI 경제정보센터)", url: "https://eiec.kdi.re.kr/policy/materialView.do?num=289952" } },
    { id: "energy-26", t: "에너지바우처 신청", start: "2026-07-01", date: "2026-12-31", who: "기초생활수급 가구라면", need: "low", end: "신청 마감", cat: "지원금", money: true, d: "겨울 난방비와 여름 전기요금에 쓰는 이용권이에요. 어르신·영유아·장애인 등이 있는 수급 가구가 대상이에요. 주민센터에 신청해요.", tel: "1600-3190", go: { label: "에너지바우처", url: U.energy }, src: { name: "서울시 안내", url: "https://news.seoul.go.kr/env/archives/570227" } },
    { id: "culture-26", t: "문화누리카드 남은 돈 쓰기", start: "2026-12-01", date: "2026-12-31", who: "문화누리카드가 있다면", need: "low", end: "사용 마감", cat: "지원금", money: true, d: "올해 받은 돈은 12월 31일이 지나면 사라져요. 책·영화·여행·스포츠에 쓸 수 있어요.", tel: "1544-3412", go: { label: "문화누리카드", url: U.culture }, src: { name: "문화누리카드", url: U.culture } },
    { id: "energy-use-27", t: "에너지바우처 남은 돈 쓰기", start: "2027-05-01", date: "2027-05-31", who: "에너지바우처를 받았다면", need: "low", end: "사용 마감", cat: "지원금", money: true, d: "남은 이용권은 5월 31일까지 써야 해요.", tel: "1600-3190", go: { label: "에너지바우처", url: U.energy }, src: { name: "서울시 안내", url: "https://news.seoul.go.kr/env/archives/570227" } }
  ];

  /* ---------------- 숨은 돈 찾기(모두 공공·공적 기관의 무료 조회) ---------------- */
  var HIDDEN = [
    { id: "bank", icon: "search", t: "잠자는 예금·적금", d: "오래 안 쓴 계좌를 한 번에 찾아 해지하고 잔액을 옮겨요.", name: "어카운트인포", url: "https://www.payinfo.or.kr", by: "금융결제원" },
    { id: "sleep", icon: "clock", t: "주인 잃은 예금·보험금", d: "오래 찾아가지 않아 서민금융진흥원으로 넘어간 돈을 조회해요.", name: "휴면예금 찾아줌", url: "https://sleepmoney.kinfa.or.kr", by: "서민금융진흥원" },
    { id: "insure", icon: "shield", t: "안 받은 보험금", d: "내가 가입한 보험과 아직 청구하지 않은 보험금을 모두 보여 줘요.", name: "내보험찾아줌", url: "https://cont.insure.or.kr", by: "생명·손해보험협회" },
    { id: "card", icon: "gift", t: "카드 포인트", d: "모든 카드사의 포인트를 한 번에 조회해 현금으로 받아요.", name: "카드포인트 통합조회", url: "https://www.cardpoint.or.kr", by: "여신금융협회" },
    { id: "tax", icon: "docs", t: "국세 환급금", d: "찾아가지 않은 세금 환급금과 장려금을 조회해요.", name: "홈택스", url: U.hometax, by: "국세청" },
    { id: "local", icon: "building", t: "지방세 환급금", d: "자동차세를 미리 내고 차를 판 경우 등에 생긴 환급금을 조회해요.", name: "위택스", url: U.wetax, by: "행정안전부" },
    { id: "phone", icon: "phoneApp", t: "통신비 환급금", d: "해지할 때 못 돌려받은 통신 요금과 보증금을 찾아요.", name: "스마트초이스", url: "https://www.smartchoice.or.kr", by: "한국통신사업자연합회" },
    { id: "pension", icon: "users", t: "내 연금 한눈에", d: "국민연금 예상액과 낸 기간을 확인해요. 빠진 기간은 나중에 낼 수 있는지 1355에 물어보세요.", name: "내 곁에 국민연금", url: "https://csa.nps.or.kr", by: "국민연금공단" },
    { id: "alimi", icon: "bell", t: "정부가 알려 주는 혜택", d: "로그인하면 정부가 가진 정보로 맞춤 혜택을 알려 줘요. 이 앱과 함께 쓰면 놓치는 게 줄어요.", name: "정부24 혜택알리미", url: U.alimi, by: "행정안전부" }
  ];

  /* ---------------- 상담 전화 ---------------- */
  var PHONES = [
    { n: "129", t: "복지 상담", d: "긴급복지·기초생활·돌봄" }, { n: "110", t: "어디에 물을지 모를 때", d: "정부민원안내" },
    { n: "1355", t: "국민연금·기초연금", d: "국민연금공단" }, { n: "1577-1000", t: "건강보험·장기요양", d: "국민건강보험공단" },
    { n: "1350", t: "실업급여·퇴직금", d: "고용노동부" }, { n: "126", t: "세금·근로장려금", d: "국세청" },
    { n: "1600-1004", t: "공공임대·주거", d: "LH·마이홈" }, { n: "1644-7445", t: "청약 신청", d: "청약홈 · 평일 9시~17시 30분" },
    { n: "1599-2000", t: "장학금·학자금", d: "한국장학재단" }, { n: "1397", t: "서민 대출·채무", d: "서민금융진흥원" },
    { n: "132", t: "무료 법률 상담", d: "대한법률구조공단" }, { n: "1332", t: "금융 사기·민원", d: "금융감독원" }, { n: "109", t: "마음이 힘들 때", d: "자살예방상담 · 24시간" }
  ];

  return { CHECKED: CHECKED, SITUATIONS: SITUATIONS, YEARLY: YEARLY, APPROX: APPROX, FIXED: FIXED, HIDDEN: HIDDEN, PHONES: PHONES };
});
