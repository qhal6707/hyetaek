"""승인 뒤에만 실행: audience_next.py(2026-12-29 새 분류 규칙)를 audience.py 로 바꾸고 data/benefits.json 에 다시 매긴다.
올리는 일은 하지 않는다. 다만 바꾼 뒤에는 매일 06:30 자동 갱신이 새 규칙의 자료를 공개한다."""
import json, os
from pathlib import Path

T = Path(__file__).resolve().parent
if (T / "audience_next.py").is_file():
    os.replace(T / "audience_next.py", T / "audience.py")
    t = (T / "test_audience_next.py").read_text(encoding="utf-8").replace("import audience_next as A", "import audience as A")
    (T / "test_audience.py").write_text(t, encoding="utf-8")
    (T / "test_audience_next.py").unlink()
import audience
p = T.parent / "data" / "benefits.json"
items = json.loads(p.read_text(encoding="utf-8"))
print("손으로 넣은 것", audience.add_manual(items))
items.sort(key=lambda x: x["id"])
print(audience.fill_kind(items))
p.write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
