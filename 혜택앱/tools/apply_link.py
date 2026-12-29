"""신청 주소(applyUrl)가 빈 혜택에, 원문의 '신청방법'에 적힌 신청처 주소를 채운다.
- 정부24·복지로라고 적혀 있으면 첫 화면이 아니라 그 혜택의 상세 페이지로 보낸다(상세 페이지에 '신청하기' 단추가 있다. 2026-12-30 확인).
- 방문·자동 지급만 되는 혜택에는 채우지 않는다(신청할 수 있는 것처럼 보이면 안 된다).
- 원래 값은 applyRaw 에 남겨, 이전 값을 다시 쓰는 항목도 매번 새로 매긴다. 자료 쪽 규칙이라 토스 재심사가 필요 없다.
"""
from __future__ import annotations

import re
from urllib.parse import urlparse

import hk_common as H

_URL = re.compile(r"(?:https?://)?(?:[a-z0-9-]+\.)+(?:kr|com|net|org)(?![a-z0-9])(?::\d+)?(?:/[!-'*-~]*)?", re.I)
_MAIL = re.compile(r"[\w.+-]+@[\w.-]+")
# 설문·카페·블로그·짧은 주소는 해마다 바뀌거나 누구 것인지 알 수 없어 쓰지 않는다
_SKIP = re.compile(r"google|forms\.gle|bit\.ly|me2\.do|naver|kakao|daum|band\.us|instagram|facebook|youtube|playstore|apple", re.I)
# 원문에 남아 있지만 이제 열리지 않는 곳(2026-12-30 확인)
_DEAD = {"www.kdream.or.kr", "greenhome.kemco.or.kr", "www.greenhome.kemco.or.kr", "www.cpms.childcare.go.kr", "coms.childcare.go.kr", "www.lll.cheongju.go.kr",
         "www.gov.go.kr", "www.reservation.knps.or.kr", "account.gfgf.or.kr", "chrdf.or.kr", "www.oneclick.moe.go.kr", "open.gdoc.go.kr", "www.gwanak.go.kr"}
_PUBLIC = re.compile(r"\.(go|or|re|ac)\.kr$|(^|\.)gov\.kr$|\.(seoul|busan|daegu|incheon|gwangju|daejeon|ulsan|gyeonggi|gangwon|chungbuk|chungnam|jeonbuk|jeonnam|gyeongbuk|gyeongnam|jeju)\.kr$|"
                     r"^(www\.)?(korea-pass|mnuri|lllcard|ecoemall)\.(kr|com)$|jobaba\.net$", re.I)
_ONLINE = re.compile(r"온라인|인터넷|홈페이지|누리집|웹사이트|사이트|플랫폼|시스템|포털|모바일|신청|접수")
_NOT_APPLY = re.compile(r"서식|양식|다운|문의|자세한|참고|공지|공고문|게시판")
_AUTO = re.compile(r"(개인\s?)?신청\s?(절차\s?)?(없음|불필요)|신청\s?없이|별도\s?(의\s?)?신청(사항|행위|절차)?\S{0,2}\s?(없|불필요|을 필요로 하지)")
_GOV = re.compile(r"정부\s?24|혜택\s?알리미|보조금\s?24")
_BOK = re.compile(r"복지로(?!\s?인)(?=[\s\W]|온라인|누리집|홈페이지|웹|에서|$)")
_NAMED = [   # 첫 화면 주소를 확인한 곳만(2026-12-30)
    (re.compile(r"고용\s?24|워크넷"), "https://www.work24.go.kr/"),
    (re.compile(r"잡아바"), "https://apply.jobaba.net/"),
    (re.compile(r"e\s?보건소|공공보건포털"), "https://www.e-health.go.kr/"),
    (re.compile(r"교육비\s?원클릭|원클릭\s?(신청|시스템)"), "https://oneclick.neis.go.kr/"),
    (re.compile(r"한국장학재단\s?(홈페이지|누리집)"), "https://www.kosaf.go.kr/"),
]


def _host(u: str) -> str:
    return (urlparse(u).hostname or "").lower()


def _home(u: str) -> bool:
    p = urlparse(u)
    return not p.query and p.path.rstrip("/") in ("", "/index.do", "/main", "/index.html", "/ssis-tbu", "/ssis-tbu/index.do", "/portal", "/portal/main")


def _site(u: str) -> str | None:
    h = _host(u)
    return "gov" if h in ("gov.kr", "www.gov.kr", "plus.gov.kr", "www.plus.gov.kr") else "bok" if h in ("bokjiro.go.kr", "www.bokjiro.go.kr", "m.bokjiro.go.kr", "online.bokjiro.go.kr") else None


def key(b: dict) -> tuple:
    r = b.get("region") or {}
    n = re.sub(r"[^0-9A-Za-z가-힣]+", "", str(b.get("name") or ""))
    return re.sub(r"(지원|사업|서비스|제공|지급)+$", "", n) or n, r.get("sido"), r.get("sigungu")


def _deep(b: dict, site: str, twin: dict) -> str:
    """정부24·복지로 안에서 이 혜택의 상세 페이지. 못 찾으면 그 사이트 첫 화면."""
    own = b.get("detailUrl")
    if own and _site(own) == site:
        return own
    return twin.get((site, key(b))) or ("https://plus.gov.kr/" if site == "gov" else "https://www.bokjiro.go.kr/")


def _written(how: str) -> str | None:
    """원문에 적힌 신청 주소. 앞쪽 글에 신청·온라인 같은 말이 있고 서식·문의용이 아닌 공공기관 주소만."""
    how = _MAIL.sub(lambda m: " " * len(m.group()), how)
    for m in _URL.finditer(how):
        u = m.group().rstrip(".,;:'\"~-")
        full = H.http_url(u) or "https://" + u
        if _SKIP.search(u) or _host(full) in _DEAD or "gg.go.kr/ggcare" in full or not _PUBLIC.search(_host(full)):
            continue
        before = how[max(0, m.start() - 60):m.start()]
        if _ONLINE.search(before) and not _NOT_APPLY.search(before[-16:]) and not _NOT_APPLY.match(how[m.end():m.end() + 12].strip(" )(,:")):
            return full
    return None


def find(b: dict, twin: dict) -> str | None:
    how = str(b.get("howText") or "")
    raw = b.get("applyUrl")
    if raw:     # 있는 주소는 그대로. 정부24·복지로 첫 화면일 때만 이 혜택 페이지로 바꾼다
        s = _site(raw)
        d = _deep(b, s, twin) if s and _home(raw) else raw
        return raw if _home(d) else d
    if not how.strip() or (_AUTO.search(how) and not re.search(r"온라인\s?신청", how)):
        return None
    u = _written(how)
    if u and _site(u):
        return _deep(b, _site(u), twin) if _home(u) else u
    if u:
        return u
    if _BOK.search(how) and _site(b.get("detailUrl") or "") == "bok":
        return b["detailUrl"]
    if _GOV.search(how):
        return _deep(b, "gov", twin)
    if _BOK.search(how):
        return _deep(b, "bok", twin)
    return next((url for rx, url in _NAMED if rx.search(how)), None)


def fill(items: list[dict]) -> dict[str, int]:
    twin: dict = {}
    clash = set()
    for b in items:
        if "applyRaw" in b:
            b["applyUrl"] = b.pop("applyRaw")
            if b.pop("onlineAuto", None):
                b["online"] = False
        d = b.get("detailUrl")
        if d and _site(d):
            k = (_site(d), key(b))
            if k in twin and twin[k] != d:
                clash.add(k)
            twin.setdefault(k, d)
    for k in clash:     # 같은 이름이 둘이면 어느 쪽인지 알 수 없으니 쓰지 않는다
        twin.pop(k)
    n = {"new": 0, "deeper": 0}
    for b in items:
        raw = b.get("applyUrl")
        u = find(b, twin)
        if u == raw:
            continue
        n["deeper" if raw else "new"] += 1
        b["applyRaw"], b["applyUrl"] = raw, u
        if not b.get("online"):
            b["online"] = b["onlineAuto"] = True
    return n
