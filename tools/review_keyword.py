#!/usr/bin/env python3
"""/review 브릿지 페이지의 키워드를 추가·확인한다.

키워드는 평문으로 저장하지 않는다. 정규화한 뒤 SHA-256 해시만 데이터 파일에
남기고, 브라우저가 입력값을 같은 방식으로 해시해 대조한다(가벼운 잠금).
소스를 뜯어보는 사람을 막지는 못하지만, 눈에 띄게 노출되지는 않는다.

정규화 규칙(페이지의 JS와 반드시 같아야 한다):
    NFC 정규화 → 모든 공백 제거 → 소문자

사용법:
    # 한 목적지에 키워드 여러 개 (둘 중 아무거나 입력하면 통과)
    python3 tools/review_keyword.py add --id christmas-tree \
        --label "크리스마스 트리" \
        --url "https://example.com/..." \
        크리스마스 트리

    python3 tools/review_keyword.py list           # 등록된 항목 보기(키워드는 안 보임)
    python3 tools/review_keyword.py check 크리스마스   # 이 키워드가 어디로 가는지 확인
    python3 tools/review_keyword.py remove --id christmas-tree
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
import unicodedata
from pathlib import Path

import json

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "_data" / "review-keywords.json"

NOTE = (
    "tools/review_keyword.py가 관리한다. 평문 키워드는 두지 않고 "
    "정규화(NFC·공백제거·소문자) 후 SHA-256 해시만 남긴다. 손으로 고치지 말 것."
)


def normalize(keyword: str) -> str:
    """페이지 JS의 normalize()와 같은 결과를 내야 한다."""
    text = unicodedata.normalize("NFC", keyword)
    text = re.sub(r"\s+", "", text)
    return text.lower()


def digest(keyword: str) -> str:
    return hashlib.sha256(normalize(keyword).encode("utf-8")).hexdigest()


def load() -> list[dict]:
    if not DATA.exists():
        return []
    raw = json.loads(DATA.read_text(encoding="utf-8"))
    return raw.get("entries", [])


def save(entries: list[dict]) -> None:
    DATA.parent.mkdir(parents=True, exist_ok=True)
    payload = {"_note": NOTE, "entries": entries}
    DATA.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def cmd_add(args: argparse.Namespace) -> int:
    if not args.keywords:
        print("[!] 키워드를 하나 이상 넘겨라", file=sys.stderr)
        return 2
    for kw in args.keywords:
        if not normalize(kw):
            print(f"[!] 빈 키워드: {kw!r}", file=sys.stderr)
            return 2

    entries = load()
    hashes = [digest(k) for k in args.keywords]

    # 다른 항목이 같은 키워드를 이미 쓰고 있으면 목적지가 갈리므로 막는다.
    for entry in entries:
        if entry["id"] == args.id:
            continue
        clash = set(hashes) & set(entry.get("hashes", []))
        if clash:
            print(f"[!] 이미 '{entry['id']}'가 쓰는 키워드가 섞여 있다", file=sys.stderr)
            return 1

    entries = [e for e in entries if e["id"] != args.id]
    entries.append(
        {
            "id": args.id,
            "label": args.label or args.id,
            "url": args.url,
            "hashes": hashes,
        }
    )
    save(entries)
    print(f"[+] {args.id}: 키워드 {len(hashes)}개 → {args.url}")
    for kw in args.keywords:
        print(f"      {kw}  →  {digest(kw)[:12]}…")
    return 0


def cmd_remove(args: argparse.Namespace) -> int:
    entries = load()
    kept = [e for e in entries if e["id"] != args.id]
    if len(kept) == len(entries):
        print(f"[!] 그런 id 없음: {args.id}", file=sys.stderr)
        return 1
    save(kept)
    print(f"[-] {args.id} 삭제")
    return 0


def cmd_list(_: argparse.Namespace) -> int:
    entries = load()
    if not entries:
        print("등록된 키워드 없음")
        return 0
    for e in entries:
        print(f"{e['id']:<24} 키워드 {len(e.get('hashes', [])):>2}개  {e['label']}")
        print(f"{'':<24} → {e['url']}")
    return 0


def cmd_check(args: argparse.Namespace) -> int:
    target = digest(args.keyword)
    for e in load():
        if target in e.get("hashes", []):
            print(f"[OK] '{args.keyword}' → {e['id']} → {e['url']}")
            return 0
    print(f"[X] '{args.keyword}' 는 등록되지 않았다")
    return 1


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_add = sub.add_parser("add", help="키워드 묶음을 한 목적지에 등록(같은 id면 덮어씀)")
    p_add.add_argument(
        "--id",
        required=True,
        help="영문 소문자-하이픈 식별자. 페이지 소스와 GoatCounter 경로에 그대로 "
        "노출되므로 키워드를 유추할 수 없는 이름으로 짓는다(예: 2026-12-shop). "
        "'christmas-tree'처럼 키워드를 번역·음차한 이름은 잠금이 풀린 것과 같다.",
    )
    p_add.add_argument("--label", help="관리용 이름. 데이터 파일에만 남고 페이지로는 나가지 않는다")
    p_add.add_argument("--url", required=True, help="통과 시 이동할 주소")
    p_add.add_argument("keywords", nargs="+", help="허용할 키워드들")
    p_add.set_defaults(func=cmd_add)

    p_rm = sub.add_parser("remove", help="id로 삭제")
    p_rm.add_argument("--id", required=True)
    p_rm.set_defaults(func=cmd_remove)

    sub.add_parser("list", help="등록 현황").set_defaults(func=cmd_list)

    p_ck = sub.add_parser("check", help="키워드가 어디로 가는지 확인")
    p_ck.add_argument("keyword")
    p_ck.set_defaults(func=cmd_check)

    args = ap.parse_args()
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
