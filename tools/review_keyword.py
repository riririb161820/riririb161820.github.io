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


def load_raw() -> dict:
    if not DATA.exists():
        return {}
    return json.loads(DATA.read_text(encoding="utf-8"))


def load() -> list[dict]:
    if not DATA.exists():
        return []
    return load_raw().get("entries", [])


def save(entries: list[dict], banner: dict | None = "keep") -> None:
    DATA.parent.mkdir(parents=True, exist_ok=True)
    if banner == "keep":
        banner = load_raw().get("banner")
    payload = {"_note": NOTE, "entries": entries}
    if banner:
        payload["banner"] = banner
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

    prev = next((e for e in entries if e["id"] == args.id), {})
    entries = [e for e in entries if e["id"] != args.id]
    entry = {
        "id": args.id,
        "label": args.label or prev.get("label") or args.id,
        "url": args.url,
        "hashes": hashes,
    }
    for k in ("title", "image", "date", "heading", "badge", "featured"):
        if prev.get(k) is not None:
            entry[k] = prev[k]
    entries.append(entry)
    save(entries)
    print(f"[+] {args.id}: 키워드 {len(hashes)}개 → {args.url}")
    for kw in args.keywords:
        print(f"      {kw}  →  {digest(kw)[:12]}…")
    return 0


def cmd_card(args: argparse.Namespace) -> int:
    """화면에 보이는 카드를 추가·수정한다. 키워드 없이도 카드만 둘 수 있다."""
    if args.image and not (ROOT / args.image.lstrip("/")).exists():
        print(f"[!] 이미지 파일이 없다: {args.image}", file=sys.stderr)
        return 1

    entries = load()
    prev = next((e for e in entries if e["id"] == args.id), {})
    entries = [e for e in entries if e["id"] != args.id]
    entry = {
        "id": args.id,
        "label": args.label or prev.get("label") or args.title or args.id,
        "url": args.url or prev.get("url"),
        "hashes": prev.get("hashes", []),
        "title": args.title or prev.get("title"),
        "image": args.image or prev.get("image"),
        "date": args.date or prev.get("date"),
    }
    # 큰 카드일 때만 쓰인다. 비워 두면 페이지 기본 문구(모음 / 진행 중)가 나온다.
    for k in ("heading", "badge"):
        value = getattr(args, k) or prev.get(k)
        if value:
            entry[k] = value
    if not entry["url"]:
        print("[!] --url 이 필요하다", file=sys.stderr)
        return 1
    if args.featured:
        for e in entries:
            e.pop("featured", None)   # featured 는 하나뿐이다
        entry["featured"] = True
    elif prev.get("featured") and not args.not_featured:
        entry["featured"] = True
    entries.append(entry)
    save(entries)
    print(f"[+] 카드 {args.id}: {entry['title']} → {entry['url']}")
    return 0


def cmd_banner(args: argparse.Namespace) -> int:
    """맨 위 띠(크리에이터샵 바로가기)를 바꾼다. --off 로 숨긴다."""
    entries = load()
    if args.off:
        save(entries, banner=None)
        print("[-] 띠 숨김")
        return 0
    cur = load_raw().get("banner") or {}
    banner = {
        "text": "" if args.no_text else (args.text or cur.get("text") or ""),
        "url": args.url or cur.get("url"),
    }
    if not banner["url"]:
        print("[!] --url 이 필요하다", file=sys.stderr)
        return 1
    save(entries, banner=banner)
    print(f"[+] 띠: {banner['text'] or '(문구 없음)'} → {banner['url']}")
    return 0


def cmd_order(args: argparse.Namespace) -> int:
    """카드 노출 순서를 id 나열 순으로 바꾼다(빠진 id는 뒤에 그대로 남는다)."""
    entries = load()
    by_id = {e["id"]: e for e in entries}
    missing = [i for i in args.ids if i not in by_id]
    if missing:
        print(f"[!] 없는 id: {', '.join(missing)}", file=sys.stderr)
        return 1
    rest = [e for e in entries if e["id"] not in args.ids]
    save([by_id[i] for i in args.ids] + rest)
    print("[+] 순서 변경:", " → ".join(args.ids))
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
        tag = "★카드" if e.get("featured") else ("　카드" if e.get("title") else "　게이트")
        print(f"{e['id']:<18} {tag} 키워드 {len(e.get('hashes', [])):>2}개  {e.get('title') or e['label']}")
        print(f"{'':<18} → {e['url']}")
        if e.get("image"):
            print(f"{'':<18}   이미지 {e['image']}")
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

    p_cd = sub.add_parser("card", help="화면에 보이는 카드 추가·수정")
    p_cd.add_argument("--id", required=True)
    p_cd.add_argument("--title", help="카드에 보일 제목")
    p_cd.add_argument("--url", help="누르면 갈 주소")
    p_cd.add_argument("--image", help="저장소 기준 경로 (예: assets/img/review/foo.webp)")
    p_cd.add_argument("--date", help="카드에 보일 날짜 표기 (예: 11월 30일)")
    p_cd.add_argument("--heading", help="큰 카드 위 제목 (예: 방금 본 영상에 나온 제품이에요)")
    p_cd.add_argument("--badge", help="큰 카드 배지 (예: 협찬 제품). 기본은 '진행 중'")
    p_cd.add_argument("--label", help="관리용 이름")
    p_cd.add_argument("--featured", action="store_true", help="맨 위 큰 카드로")
    p_cd.add_argument("--not-featured", dest="not_featured", action="store_true")
    p_cd.set_defaults(func=cmd_card)

    p_bn = sub.add_parser("banner", help="맨 위 크리에이터샵 띠 문구·주소")
    p_bn.add_argument("--text", help="띠에 보일 한 줄 (예: 지금은 크리스마스 기획전)")
    p_bn.add_argument("--url", help="띠를 누르면 갈 주소")
    p_bn.add_argument("--no-text", dest="no_text", action="store_true",
                      help="샵 카드는 두고 기획전 문구 줄만 지우기")
    p_bn.add_argument("--off", action="store_true", help="띠 숨기기")
    p_bn.set_defaults(func=cmd_banner)

    p_or = sub.add_parser("order", help="카드 순서 변경")
    p_or.add_argument("ids", nargs="+")
    p_or.set_defaults(func=cmd_order)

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
