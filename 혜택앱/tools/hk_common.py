"""혜택앱 데이터 파이프라인 공통 도구(표준 라이브러리만).

- 인증키는 환경변수 DATA_GO_KR_KEY 에서만 읽고, 어떤 출력·로그·오류에도 남기지 않는다(mask()).
- 호출 한도 보호: 페이지 수 제한, 429/5xx/네트워크 오류 재시도 최대 3회(지수 대기), 일일 호출 수 로그.
- 필드명은 tools/mapping/*.json 의 '추정 후보' 목록을 순서대로 찾는다(pick()). 첫 실제 응답 뒤 매핑 파일만 고치면 된다.
"""
from __future__ import annotations

import datetime as _dt
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Callable, Iterable

TOOLS = Path(__file__).resolve().parent
APP = TOOLS.parent
MAPPING_DIR = TOOLS / "mapping"
KST = _dt.timezone(_dt.timedelta(hours=9))
KEY_ENV = "DATA_GO_KR_KEY"


# ---------------------------------------------------------------- 키 마스킹
_KEY_RE = re.compile(r"(serviceKey|ServiceKey|servicekey|SERVICEKEY|authKey|apiKey)=([^&\s\"'<>]+)")


def mask(text: Any, key: str | None = None) -> str:
    """오류 문구 등에서 serviceKey=… 값과(알면) 키 원문·인코딩본을 *** 로 가린다."""
    s = str(text)
    s = _KEY_RE.sub(lambda m: m.group(1) + "=***", s)
    k = key if key is not None else os.environ.get(KEY_ENV)
    if k:
        for variant in {k, urllib.parse.quote(k, safe=""), urllib.parse.quote_plus(k), urllib.parse.unquote(k)}:
            if variant and len(variant) >= 6:
                s = s.replace(variant, "***")
    return s


class FetchError(Exception):
    """API 호출 실패. 메시지는 이미 마스킹된 상태다."""


class SkipSource(Exception):
    """이번 실행에서 이 출처는 건너뜀(예: 장학 CSV 경로가 없음). 실패와 구분해 meta 에 'skipped' 로 남긴다."""


def get_key() -> str:
    k = os.environ.get(KEY_ENV, "").strip()
    if not k:
        raise FetchError(f"{KEY_ENV} 환경변수가 없어요. tools/README.md 의 '인증키 받기'를 보세요.")
    return k


# ---------------------------------------------------------------- 시각·날짜
def now_kst() -> _dt.datetime:
    return _dt.datetime.now(KST).replace(microsecond=0)


_DATE_RE = re.compile(r"(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?")
_COMPACT_RE = re.compile(r"(?<!\d)(\d{4})(\d{2})(\d{2})(?=\d{6}(?!\d)|(?!\d))")   # 20261209 또는 20261209153000


def _valid(y: int, m: int, d: int) -> str | None:
    try:
        return _dt.date(y, m, d).isoformat()
    except ValueError:
        return None


def parse_date(value: Any) -> str | None:
    """'2026-12-09', '2026.12.9', '20261209', '2026-12-09 10:00:00', '2026년 12월 9일' → 'YYYY-MM-DD'. 못 읽으면 None."""
    if value is None:
        return None
    s = str(value).strip()
    if not s:
        return None
    m = _DATE_RE.search(s)
    if m:
        return _valid(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = _COMPACT_RE.search(s)
    if m:
        return _valid(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return None


def all_dates(text: str) -> list[str]:
    out = []
    for m in _DATE_RE.finditer(text or ""):
        d = _valid(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        if d:
            out.append(d)
    if not out:
        for m in _COMPACT_RE.finditer(text or ""):
            d = _valid(int(m.group(1)), int(m.group(2)), int(m.group(3)))
            if d:
                out.append(d)
    return out


_ALWAYS_RE = re.compile(r"상시|연중|수시\s*(신청|접수)|기한\s*없")


def parse_deadline(raw: Any, start: Any = None, end: Any = None) -> dict:
    """신청기한 원문(+있으면 따로 온 시작/종료) → {type, start, end, raw}.
    날짜 2개 이상이면 첫/마지막, 1개면 '까지·마감'이 붙었을 때만 종료일로 본다. 그 밖은 unknown(추정하지 않음)."""
    text = "" if raw is None else str(raw).strip()
    s, e = parse_date(start), parse_date(end)
    if e and e >= "9999-01-01":
        return {"type": "always", "start": s, "end": None, "raw": text}
    if s or e:
        return {"type": "date", "start": s, "end": e, "raw": text or " ~ ".join(x for x in (s, e) if x)}
    if not text:
        return {"type": "unknown", "start": None, "end": None, "raw": ""}
    ds = all_dates(text)
    if len(ds) >= 2:
        return {"type": "date", "start": ds[0], "end": ds[-1], "raw": text}
    if len(ds) == 1:
        if re.search(r"까지|마감|종료", text):
            return {"type": "date", "start": None, "end": ds[0], "raw": text}
        return {"type": "date", "start": ds[0], "end": None, "raw": text}
    if _ALWAYS_RE.search(text):
        return {"type": "always", "start": None, "end": None, "raw": text}
    return {"type": "unknown", "start": None, "end": None, "raw": text}


def parse_period(start_raw: Any, end_raw: Any = None) -> dict:
    """청약 접수 기간. 시작 칸에 '2026-12-14 ~ 2026-12-15'처럼 둘 다 오면 나눈다. 못 나누면 start 만."""
    ds = all_dates(str(start_raw or ""))
    e = parse_date(end_raw)
    if len(ds) >= 2 and not e:
        return {"start": ds[0], "end": ds[-1]}
    return {"start": ds[0] if ds else None, "end": e}


# ---------------------------------------------------------------- 시도
SIDO = ["서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시",
        "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"]
_ALIAS = {
    "서울": 0, "서울시": 0, "서울특별시": 0, "부산": 1, "부산시": 1, "부산광역시": 1, "대구": 2, "대구시": 2, "대구광역시": 2,
    "인천": 3, "인천시": 3, "인천광역시": 3, "광주": 4, "광주광역시": 4, "대전": 5, "대전시": 5, "대전광역시": 5,
    "울산": 6, "울산시": 6, "울산광역시": 6, "세종": 7, "세종시": 7, "세종특별자치시": 7, "경기": 8, "경기도": 8,
    "강원": 9, "강원도": 9, "강원특별자치도": 9, "충북": 10, "충청북도": 10, "충남": 11, "충청남도": 11,
    "전북": 12, "전라북도": 12, "전북특별자치도": 12, "전북도": 12, "전남": 13, "전라남도": 13, "경북": 14, "경상북도": 14,
    "경남": 15, "경상남도": 15, "제주": 16, "제주도": 16, "제주특별자치도": 16,
}
_PREFIXES = sorted([k for k in _ALIAS if len(k) >= 3], key=len, reverse=True)
_AGENCY_TAIL = re.compile(r"^(교육청|청|의회|교육지원청|사회서비스원|복지재단|.*공사|.*공단|.*재단|.*센터)$")
# 통합 시도(core/region.js MERGED 와 같음). 혜택 자료는 새 이름, 청약홈은 아직 옛 이름을 쓴다(2026-12-18 실제 자료).
_MERGED_ALIAS = {"전남광주통합특별시": "전남광주통합특별시", "전남광주특별시": "전남광주통합특별시", "전남광주": "전남광주통합특별시"}
_MERGED_PREFIXES = sorted(_MERGED_ALIAS, key=len, reverse=True)


def _merged_prefix(first: str) -> tuple[str, str] | None:
    for p in _MERGED_PREFIXES:
        if first.startswith(p):
            return _MERGED_ALIAS[p], first[len(p):]
    return None


def normalize_sido(text: Any) -> str | None:
    """core/region.js normalizeSido 와 같은 규칙('광주시'처럼 모호하면 None)."""
    s = re.sub(r"\s+", " ", str(text or "")).strip()
    if not s:
        return None
    first = s.split(" ")[0]
    if first in _ALIAS:
        return SIDO[_ALIAS[first]]
    if first in _MERGED_ALIAS:
        return _MERGED_ALIAS[first]
    m = _merged_prefix(first)
    if m:
        return m[0]
    for p in _PREFIXES:
        if first.startswith(p):
            return SIDO[_ALIAS[p]]
    return None


def sido_of_agency(name: Any) -> str | None:
    """core/region.js sidoOfAgency 와 같은 규칙."""
    s = re.sub(r"\s+", " ", str(name or "")).strip()
    if not s:
        return None
    first = s.split(" ")[0]
    if first in _ALIAS:
        return SIDO[_ALIAS[first]]
    if first in _MERGED_ALIAS:
        return _MERGED_ALIAS[first]
    m = _merged_prefix(first)
    if m and (m[1] == "" or _AGENCY_TAIL.match(m[1])):
        return m[0]
    for p in _PREFIXES:
        if first.startswith(p):
            rest = first[len(p):]
            if rest == "" or _AGENCY_TAIL.match(rest):
                return SIDO[_ALIAS[p]]
    return None


_CORP_PREFIX = re.compile(r"^(\((재|사)\)|재단법인|사단법인)\s*")
_LOOSE_KEYS = sorted([k for k in _ALIAS if k not in ("광주", "광주시")], key=len, reverse=True)   # 광주는 경기 광주시와 헷갈림


def sido_of_local_agency(name: Any) -> str | None:
    """소관기관유형이 지역 기관(시군구·광역시도·지방공기업 등)일 때만 쓰는 느슨한 규칙.
    '재단법인전북특별자치도평생교육장학진흥원'·'경기도의료원'·'전남신용보증재단' 처럼 붙여 쓴 이름에서도 시도를 찾는다."""
    s = _CORP_PREFIX.sub("", re.sub(r"\s+", " ", str(name or "")).strip())
    hit = sido_of_agency(s)
    if hit:
        return hit
    first = s.split(" ")[0]
    m = _merged_prefix(first)
    if m:
        return m[0]
    for k in _LOOSE_KEYS:
        if first.startswith(k):
            return SIDO[_ALIAS[k]]
    return None


def sigungu_of_agency(name: Any) -> str | None:
    """'경기도 수원시' → '수원시', '서울특별시 강남구' → '강남구'. 두 번째 낱말이 시·군·구로 끝날 때만."""
    parts = re.sub(r"\s+", " ", str(name or "")).strip().split(" ")
    if len(parts) >= 2 and sido_of_agency(parts[0]) and re.search(r"[시군구]$", parts[1]):
        return parts[1]
    return None


# ---------------------------------------------------------------- 매핑·값 고르기
def load_mapping(name: str, mapping_dir: Path | None = None) -> dict:
    with open((mapping_dir or MAPPING_DIR) / f"{name}.json", encoding="utf-8") as f:
        return json.load(f)


def pick(record: dict, candidates: Iterable[str] | str | None, default: Any = None) -> Any:
    """후보 필드명을 순서대로 찾아 처음으로 비어 있지 않은 값을 돌려준다."""
    if not isinstance(record, dict) or not candidates:
        return default
    if isinstance(candidates, str):
        candidates = [candidates]
    for c in candidates:
        if c in record:
            v = record[c]
            if v is None:
                continue
            if isinstance(v, str) and not v.strip():
                continue
            return v.strip() if isinstance(v, str) else v
    return default


def text_of(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, list):
        return "\n".join(text_of(x) for x in v if text_of(x))
    if isinstance(v, dict):
        return " ".join(text_of(x) for x in v.values() if text_of(x))
    return re.sub(r"[ \t ]+", " ", str(v)).strip()


def yn(v: Any) -> bool | None:
    s = str(v).strip().upper() if v is not None else ""
    if s in ("Y", "YES", "TRUE", "1", "예", "해당"):
        return True
    if s in ("N", "NO", "FALSE", "0", "아니오", "미해당"):
        return False
    return None


def to_int(v: Any) -> int | None:
    try:
        n = int(str(v).replace(",", "").strip())
        return n
    except (TypeError, ValueError):
        return None


def http_url(v: Any) -> str | None:
    s = str(v or "").strip()
    if not s:
        return None
    if re.match(r"^https?://", s, re.I):
        return s
    if re.match(r"^www\.", s, re.I) or re.match(r"^[\w.-]+\.(kr|com|net|org)(/|$)", s, re.I):
        return "https://" + s
    return None


def find_restrictions(text: str, table: dict, has_income_bands: bool) -> list[str]:
    """원문에서 제한 키워드를 찾는다. table = {표시키워드: [찾을 말들]}. 소득 구간이 구조화돼 있으면 '소득'은 넣지 않는다."""
    out = []
    for kw, words in table.items():
        if kw == "소득" and has_income_bands:
            continue
        if any(w in text for w in words):
            out.append(kw)
    return out


# ---------------------------------------------------------------- 응답 해석
def parse_payload(body: bytes | str, fmt: str = "auto") -> Any:
    text = body.decode("utf-8", errors="replace") if isinstance(body, bytes) else body
    t = text.lstrip("﻿ \r\n\t")
    if fmt == "json" or (fmt == "auto" and t[:1] in "{["):
        return json.loads(t)
    if fmt == "xml" or (fmt == "auto" and t[:1] == "<"):
        return ET.fromstring(t.encode("utf-8"))
    raise FetchError("응답 형식을 알 수 없어요(JSON/XML 아님): " + mask(t[:120]))


def _el_dict(el: ET.Element) -> dict:
    d: dict = {}
    for c in el:
        if len(c):
            val: Any = _el_dict(c)
        else:
            val = (c.text or "").strip()
        if c.tag in d:   # 같은 태그가 여러 번(예 신청방법 목록) → 리스트
            if not isinstance(d[c.tag], list):
                d[c.tag] = [d[c.tag]]
            d[c.tag].append(val)
        else:
            d[c.tag] = val
    return d


def check_api_error(payload: Any) -> None:
    """공공데이터포털식 오류 응답이면 FetchError."""
    if isinstance(payload, dict):
        code = payload.get("code")
        if isinstance(code, int) and code < 0:
            raise FetchError(mask(f"API 오류 code={code} msg={payload.get('msg')}"))
        hdr = (payload.get("response") or {}).get("header") if isinstance(payload.get("response"), dict) else None
        if isinstance(hdr, dict) and str(hdr.get("resultCode", "00")) not in ("0", "00", "000", "INFO-0"):
            raise FetchError(mask(f"API 오류 {hdr.get('resultCode')} {hdr.get('resultMsg')}"))
    elif isinstance(payload, ET.Element):
        for tag in ("resultCode", "returnReasonCode"):
            el = payload.find(".//" + tag)
            if el is not None and (el.text or "").strip() not in ("", "0", "00", "000", "INFO-0"):
                msg = ""
                for mt in ("resultMessage", "resultMsg", "returnAuthMsg", "errMsg"):
                    m_el = payload.find(".//" + mt)
                    if m_el is not None and (m_el.text or "").strip():
                        msg = m_el.text.strip()
                        break
                raise FetchError(mask(f"API 오류 {el.text} {msg}"))


def extract_items(payload: Any, item_keys: list[str]) -> tuple[list[dict], int | None]:
    """응답에서 항목 목록과 전체 건수를 꺼낸다. JSON(odcloud: data[]) · JSON(data.go.kr: response.body.items.item) · XML 모두."""
    if isinstance(payload, ET.Element):
        items: list[dict] = []
        for k in item_keys:
            found = payload.findall(".//" + k)
            if found:
                items = [_el_dict(e) for e in found]
                break
        tc = payload.find(".//totalCount")
        return items, to_int(tc.text) if tc is not None else None
    if isinstance(payload, list):
        return [x for x in payload if isinstance(x, dict)], None
    if isinstance(payload, dict):
        for k in item_keys:
            if isinstance(payload.get(k), list):
                return [x for x in payload[k] if isinstance(x, dict)], to_int(payload.get("totalCount") or payload.get("matchCount"))
        body = (payload.get("response") or {}).get("body") if isinstance(payload.get("response"), dict) else None
        if isinstance(body, dict):
            its = body.get("items")
            if isinstance(its, dict):
                its = its.get("item")
            if isinstance(its, dict):
                its = [its]
            return [x for x in (its or []) if isinstance(x, dict)], to_int(body.get("totalCount"))
    return [], None


# ---------------------------------------------------------------- HTTP
class Client:
    """공공데이터포털 호출기. opener(url)->bytes 와 sleep 을 바꿔 끼워 시험한다."""

    def __init__(self, key: str | None = None, opener: Callable[[str], bytes] | None = None,
                 sleep: Callable[[float], None] = time.sleep, log_dir: Path | None = None,
                 max_retries: int = 3, timeout: float = 30.0, today: str | None = None):
        self._key = key
        self._opener = opener
        self._sleep = sleep
        self.log_dir = log_dir if log_dir is not None else TOOLS / "logs"
        self.max_retries = max_retries
        self.timeout = timeout
        self.today = today or now_kst().date().isoformat()
        self.calls = 0
        self.truncated: dict[str, tuple[int, int | None]] = {}   # 쪽수 상한 때문에 다 못 받은 출처

    @property
    def key(self) -> str:
        if self._key is None:
            self._key = get_key()
        return self._key

    def _url(self, url: str, params: dict) -> str:
        q = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None}, safe="[]:")
        k = self.key
        # 포털이 주는 'Encoding' 키(이미 %인코딩됨)는 그대로, 'Decoding' 키는 인코딩해서 붙인다
        kq = k if "%" in k else urllib.parse.quote(k, safe="")
        return url + ("&" if "?" in url else "?") + "serviceKey=" + kq + ("&" + q if q else "")

    def _open(self, full: str) -> bytes:
        if self._opener:
            return self._opener(full)
        req = urllib.request.Request(full, headers={"User-Agent": "hk-data-pipeline/1", "Accept": "application/json, application/xml"})
        with urllib.request.urlopen(req, timeout=self.timeout) as r:   # noqa: S310 (고정된 공공 API 주소)
            return r.read()

    def _log_call(self, source: str) -> None:
        self.calls += 1
        try:
            self.log_dir.mkdir(parents=True, exist_ok=True)
            p = self.log_dir / f"calls-{self.today}.json"
            data = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
            data[source] = int(data.get(source, 0)) + 1
            data["_total"] = int(data.get("_total", 0)) + 1
            p.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        except OSError:
            pass   # 로그 실패로 수집을 멈추지 않는다

    def get(self, url: str, params: dict, source: str = "api") -> bytes:
        full = self._url(url, params)
        last = ""
        for attempt in range(self.max_retries + 1):
            self._log_call(source)
            try:
                return self._open(full)
            except urllib.error.HTTPError as e:
                last = f"HTTP {e.code}"
                if e.code != 429 and e.code < 500:
                    break   # 4xx(429 제외)는 다시 해도 같다
            except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
                last = f"네트워크 오류 {type(e).__name__}: {e}"
            if attempt < self.max_retries:
                self._sleep(2 ** attempt)   # 1, 2, 4초
        raise FetchError(mask(f"{source} 호출 실패({last}) {url}", self._key))

    def get_payload(self, url: str, params: dict, source: str, fmt: str = "auto") -> Any:
        payload = parse_payload(self.get(url, params, source), fmt)
        check_api_error(payload)
        return payload

    def paged(self, ep: dict, source: str, max_pages: int, extra: dict | None = None) -> list[dict]:
        """ep = 매핑 파일의 endpoint 설정 {url, params, page_param, size_param, size, item_keys, format}."""
        out: list[dict] = []
        size = int(ep.get("size", 100))
        for page in range(1, max_pages + 1):
            params = dict(ep.get("params") or {})
            params.update(extra or {})
            params[ep.get("page_param", "page")] = page
            params[ep.get("size_param", "perPage")] = size
            payload = self.get_payload(ep["url"], params, source, ep.get("format", "auto"))
            items, total = extract_items(payload, ep.get("item_keys", ["data", "item"]))
            out.extend(items)
            if not items or len(items) < size or (total is not None and len(out) >= total):
                return out
        if max_pages >= 20:   # 시험 삼아 조금만 받을 때(--max-pages 5)는 잘린 것으로 보지 않는다
            self.truncated[source] = (len(out), total)
        return out


# ---------------------------------------------------------------- Benefit 만들기(SPEC 1)
def make_benefit(source: str, raw_id: Any, name: str, agency: str, *, summary: str = "", target: str = "", criteria: str = "",
                 content: str = "", how: str = "", apply_url: Any = None, detail_url: Any = None, phone: Any = None,
                 online: bool = False, deadline: dict | None = None, sido: str | None = None, sigungu: str | None = None,
                 tags: dict | None = None, restrictions_table: dict | None = None, modified: Any = None,
                 detail_missing: bool = False, docs: Any = None) -> dict | None:
    """정규화된 Benefit. id·이름이 없으면 None(건너뜀). docs = 구비서류 원문(v2 선택 필드 docsText, 없으면 "")."""
    rid = str(raw_id or "").strip()
    nm = text_of(name)
    if not rid or not nm:
        return None
    t = {"ageMin": None, "ageMax": None, "gender": None, "incomeBands": [], "household": [], "status": []}
    t.update(tags or {})
    restr = find_restrictions(f"{target}\n{criteria}", restrictions_table or {}, bool(t["incomeBands"]))
    if detail_missing and not (target or criteria):
        restr.append("원문")   # 상세 원문을 못 받았으면 '자세한 조건은 원문에서 확인' (앱이 check 로 내림)
    summ = text_of(summary) or text_of(content)
    return {
        "id": f"{source}:{rid}", "source": source, "name": nm, "agency": text_of(agency),
        "summary": summ[:200], "targetText": text_of(target), "criteriaText": text_of(criteria),
        "contentText": text_of(content), "howText": text_of(how),
        "applyUrl": http_url(apply_url), "detailUrl": http_url(detail_url), "phone": text_of(phone) or None,
        "online": bool(online), "deadline": deadline or parse_deadline(None),
        "region": {"sido": sido, "sigungu": sigungu if sido else None},
        "tags": t, "textRestrictions": restr, "modified": parse_date(modified),
        "docsText": text_of(docs),
    }


def merge_reuse(fresh: list[dict], previous: list[dict] | None, reuse: list[str], source: str) -> list[dict]:
    """reuse 에 든 원본ID 는 이전 스냅샷의 정규화 결과로 바꿔 넣는다(순서는 이번 목록 그대로)."""
    if not reuse:
        return fresh
    prev = {b["id"]: b for b in (previous or []) if isinstance(b, dict) and b.get("source") == source and b.get("id")}
    keep = {f"{source}:{x}" for x in reuse}
    return [prev[b["id"]] if b["id"] in keep and b["id"] in prev else b for b in fresh]


# ---------------------------------------------------------------- 파일
def write_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default
