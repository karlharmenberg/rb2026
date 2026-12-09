#!/usr/bin/env python3
"""
Hämtar samtliga svenska penningpolitiska dokument för 2026 från riksbank.se:
- Penningpolitiska beslut (beslutsdokument)
- Pressmeddelanden
- Penningpolitiska rapporter och penningpolitiska uppdateringar
- Protokoll från de penningpolitiska mötena
- Bilder från pressträffarna
- Sifferunderlag och Utfall och prognoser (Excel)
- Fördjupningar / analyser och eventuella Staff memos kopplade till mötena
- Direktionens röstning (gemensam Excel-fil)

Skriptet är idempotent och kan köras igen när decembermötet 2026 publiceras.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

BASE_URL = "https://www.riksbank.se"
YEAR = 2026
# Official Riksbank calendar: meeting on 15 Dec, decision release on 16 Dec.
# https://www.riksbank.se/sv/press-och-publicerat/kalender/kalender-2026/?month=12
DECEMBER_MEETING_ID = "2026-12-december"
DECEMBER_MEETING_DATE = "2026-12-15"
INDEX_BESLUT_URL = f"{BASE_URL}/sv/penningpolitik/penningpolitisk-rapport/?year={YEAR}"
INDEX_FORDJUPNINGAR_URL = f"{BASE_URL}/sv/penningpolitik/penningpolitisk-rapport/fordjupningar-i-de-penningpolitiska-rapporterna/?year={YEAR}"
INDEX_PROTOKOLL_URL = f"{BASE_URL}/sv/penningpolitik/penningpolitisk-rapport/penningpolitiska-protokoll/?year={YEAR}"
INDEX_BESLUTSDOC_URL = f"{BASE_URL}/sv/penningpolitik/penningpolitisk-rapport/penningpolitiska-beslutsdokument/?year={YEAR}"
INDEX_RAPPORTER_URL = f"{BASE_URL}/sv/penningpolitik/penningpolitisk-rapport/penningpolitiska-rapporter-och-uppdateringar/?year={YEAR}"
ROSTNING_PAGE_URL = f"{BASE_URL}/sv/penningpolitik/vagen-till-ett-penningpolitiskt-beslut/direktionens-rostning/"

MONTH_MAP = {
    "januari": ("01", "Januari"),
    "februari": ("02", "Februari"),
    "mars": ("03", "Mars"),
    "april": ("04", "April"),
    "maj": ("05", "Maj"),
    "juni": ("06", "Juni"),
    "juli": ("07", "Juli"),
    "augusti": ("08", "Augusti"),
    "september": ("09", "September"),
    "oktober": ("10", "Oktober"),
    "november": ("11", "November"),
    "december": ("12", "December"),
}

CATEGORY_META = {
    "beslut": {"label": "Penningpolitiskt beslut", "order": 1},
    "pressmeddelande": {"label": "Pressmeddelande", "order": 2},
    "protokoll": {"label": "Protokoll", "order": 3},
    "rapport": {"label": "Penningpolitisk rapport", "order": 4},
    "uppdatering": {"label": "Penningpolitisk uppdatering", "order": 4},
    "presstraff": {"label": "Bilder från pressträffen", "order": 5},
    "fordjupning": {"label": "Fördjupning & analys", "order": 6},
    "sifferunderlag": {"label": "Sifferunderlag (Excel)", "order": 7},
    "utfall_prognoser": {"label": "Utfall och prognoser (Excel)", "order": 8},
    "rostning": {"label": "Direktionens röstning (Excel)", "order": 9},
    "ovrigt": {"label": "Övrigt dokument", "order": 10},
}

REPO_ROOT = Path(__file__).resolve().parent.parent
DOKUMENT_DIR = REPO_ROOT / "dokument"
DATA_DIR = REPO_ROOT / "data"

SESSION = requests.Session()
SESSION.headers.update(
    {
        "User-Agent": "rb2026-archive/1.0 (+local monetary policy review)",
        "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.5",
    }
)


def fetch_soup(url: str) -> BeautifulSoup:
    resp = SESSION.get(url, timeout=30)
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "lxml")


def main_container(soup: BeautifulSoup):
    main = soup.find("main") or soup
    # Remove side/breadcrumb nav elements so we don't scrape unrelated global links
    for nav in main.find_all("nav"):
        nav.decompose()
    return main


def clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def clean_doc_title(text: str) -> str:
    t = clean_text(text)
    t = re.sub(r"^Läs mer:\s*", "", t, flags=re.IGNORECASE)
    t = re.sub(r"\s*\(?\s*(pdf|xlsx|xls|pptx)\s*\|?\s*[\d.,]+\s*(kB|MB|B)\s*\)?$", "", t, flags=re.IGNORECASE)
    t = re.sub(r"\s+(pdf|xlsx|xls)\s+[\d.,]+\s*(kB|MB)$", "", t, flags=re.IGNORECASE)
    t = re.sub(r"^\d{4}-\d{2}-\d{2}\s+", "", t)
    return t.strip(" -–—:")


def classify_document(url: str, title: str) -> str:
    u = url.lower()
    t = title.lower()
    if "direktionens-rostning" in u or "direktionens röstning" in t:
        return "rostning"
    if "/protokoll/" in u or "protokoll" in t:
        return "protokoll"
    if "/penningpolitiskt-beslutsdokument/" in u or "beslut om styrränt" in t or "beslut-om-styrrant" in u or ("penningpolitiskt-beslut-" in u and u.endswith(".pdf")):
        return "beslut"
    if "/pressmeddelanden/" in u or "pressmeddelande" in t or "/prm-" in u:
        return "pressmeddelande"
    if "penningpolitisk-rapport" in u or "penningpolitisk rapport" in t:
        if "sifferunderlag" in u or "sifferunderlag" in t:
            return "sifferunderlag"
        if "/fordjupningar/" in u or "analys i penningpolitisk rapport" in t:
            return "fordjupning"
        return "rapport"
    if "penningpolitisk-uppdatering" in u or "penningpolitisk uppdatering" in t:
        if "sifferunderlag" in u or "sifferunderlag" in t:
            return "sifferunderlag"
        return "uppdatering"
    if "sifferunderlag" in u or "sifferunderlag" in t:
        return "sifferunderlag"
    if "utfall-och-prognoser" in u or "utfall och prognoser" in t:
        return "utfall_prognoser"
    if "bilder-fran-presstraffen" in u or "bilder från pressträffen" in t:
        return "presstraff"
    if "/fordjupningar/" in u or "/staff-memo/" in u or "fördjupning" in t or "staff memo" in t:
        return "fordjupning"
    return "ovrigt"


def infer_month_from_text_or_url(text: str, url: str) -> str | None:
    combined = f"{text} {url}".lower()
    for month_sv in MONTH_MAP:
        if month_sv in combined:
            return month_sv
    # Fallback on YYMMDD in URL like /260924/
    m = re.search(r"/26(\d{2})\d{2}/", url)
    if m:
        num = m.group(1)
        for month_sv, (mnum, _) in MONTH_MAP.items():
            if mnum == num:
                return month_sv
    return None


def discover_meetings() -> list[dict]:
    soup = fetch_soup(INDEX_BESLUT_URL)
    main = main_container(soup)
    meetings_by_slug: dict[str, dict] = {}

    for a in main.find_all("a", href=True):
        href = a["href"]
        m = re.search(rf"/sv/penningpolitik/penningpolitisk-rapport/{YEAR}/penningpolitiskt-beslut-([a-z]+)-{YEAR}/?", href)
        if not m:
            continue
        month_sv = m.group(1)
        if month_sv not in MONTH_MAP:
            continue
        month_num, month_label = MONTH_MAP[month_sv]
        slug = f"{YEAR}-{month_num}-{month_sv}"
        full_url = urljoin(BASE_URL, href)
        link_text = clean_text(a.get_text(" "))
        date_m = re.search(r"(\d{4}-\d{2}-\d{2})", link_text)
        pub_date = date_m.group(1) if date_m else None

        if slug not in meetings_by_slug:
            meetings_by_slug[slug] = {
                "id": slug,
                "year": YEAR,
                "month_num": int(month_num),
                "month_sv": month_sv,
                "month_label": month_label,
                "title": f"{month_label} {YEAR}",
                "published_date": pub_date,
                "meeting_date": DECEMBER_MEETING_DATE if slug == DECEMBER_MEETING_ID else None,
                "page_url": full_url,
                "press_release_page_url": None,
                "meeting_type": None,
                "documents": [],
            }

    return sorted(meetings_by_slug.values(), key=lambda x: x["month_num"])


def parse_swedish_date(text: str) -> str | None:
    m = re.search(r"(\d{1,2})\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\s+(2026)", text.lower())
    if not m:
        return None
    day = int(m.group(1))
    month_num = MONTH_MAP[m.group(2)][0]
    return f"{m.group(3)}-{month_num}-{day:02d}"


def discover_meeting_documents(meeting: dict) -> tuple[list[dict], list[dict]]:
    """Returns (meeting_docs, shared_docs) discovered from the meeting page."""
    soup = fetch_soup(meeting["page_url"])
    main = main_container(soup)

    # Extract page summary text for headline & dates
    h1 = main.find("h1")
    if h1:
        meeting["page_heading"] = clean_text(h1.get_text())

    docs_by_url: dict[str, dict] = {}
    shared_docs: list[dict] = []

    for a in main.find_all("a", href=True):
        href = a["href"]
        full_url = urljoin(BASE_URL, href)
        raw_text = clean_text(a.get_text(" "))

        if "/pressmeddelanden/2026/" in href and not href.lower().endswith(".pdf"):
            meeting["press_release_page_url"] = full_url
            continue

        parsed = urlparse(full_url)
        ext = Path(parsed.path).suffix.lower()
        if ext not in {".pdf", ".xlsx", ".xls", ".pptx"}:
            continue

        # Only include files for 2026 or shared direktionens-rostning
        if str(YEAR) not in full_url and "direktionens-rostning" not in full_url.lower():
            continue

        cat = classify_document(full_url, raw_text)
        title = clean_doc_title(raw_text) or Path(parsed.path).name
        date_m = re.search(r"(\d{4}-\d{2}-\d{2})", raw_text)
        doc_pub_date = date_m.group(1) if date_m else meeting["published_date"]

        if cat == "protokoll":
            md = parse_swedish_date(raw_text) or parse_swedish_date(full_url.replace("-", " "))
            if md:
                meeting["meeting_date"] = md

        entry = {
            "category": cat,
            "category_label": CATEGORY_META[cat]["label"],
            "category_order": CATEGORY_META[cat]["order"],
            "title": title,
            "url": full_url,
            "filename": Path(parsed.path).name,
            "extension": ext.lstrip("."),
            "published_date": doc_pub_date,
        }

        if cat == "rostning":
            shared_docs.append(entry)
        else:
            # Prefer longer/more descriptive title if URL appears twice on the page
            if full_url not in docs_by_url or len(entry["title"]) > len(docs_by_url[full_url]["title"]):
                docs_by_url[full_url] = entry

    docs = list(docs_by_url.values())
    has_rapport = any(d["category"] == "rapport" for d in docs)
    meeting["meeting_type"] = "rapport" if has_rapport else "uppdatering"
    return docs, shared_docs


def discover_extra_from_index(url: str, default_cat: str | None = None) -> list[tuple[str | None, dict]]:
    soup = fetch_soup(url)
    main = main_container(soup)
    found: list[tuple[str | None, dict]] = []
    seen = set()

    for a in main.find_all("a", href=True):
        href = a["href"]
        full_url = urljoin(BASE_URL, href)
        if full_url in seen:
            continue
        parsed = urlparse(full_url)
        ext = Path(parsed.path).suffix.lower()
        if ext not in {".pdf", ".xlsx", ".xls"}:
            continue
        if str(YEAR) not in full_url:
            continue
        seen.add(full_url)

        raw_text = clean_text(a.get_text(" "))
        cat = default_cat or classify_document(full_url, raw_text)
        title = clean_doc_title(raw_text) or Path(parsed.path).name
        date_m = re.search(r"(\d{4}-\d{2}-\d{2})", raw_text)
        doc_pub_date = date_m.group(1) if date_m else None
        month_sv = infer_month_from_text_or_url(raw_text, full_url)

        found.append(
            (
                month_sv,
                {
                    "category": cat,
                    "category_label": CATEGORY_META[cat]["label"],
                    "category_order": CATEGORY_META[cat]["order"],
                    "title": title,
                    "url": full_url,
                    "filename": Path(parsed.path).name,
                    "extension": ext.lstrip("."),
                    "published_date": doc_pub_date,
                },
            )
        )
    return found


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: Path, force: bool = False) -> tuple[bool, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and not force and dest.stat().st_size > 0:
        return False, dest.stat().st_size
    resp = SESSION.get(url, timeout=60, stream=True)
    resp.raise_for_status()
    tmp = dest.with_suffix(dest.suffix + ".part")
    with tmp.open("wb") as f:
        for chunk in resp.iter_content(chunk_size=65536):
            if chunk:
                f.write(chunk)
    tmp.replace(dest)
    return True, dest.stat().st_size


def main() -> int:
    parser = argparse.ArgumentParser(description="Ladda ner Riksbankens penningpolitiska dokument för 2026.")
    parser.add_argument("--force", action="store_true", help="Ladda ner alla filer igen även om de redan finns lokalt.")
    parser.add_argument("--refresh-shared", action="store_true", help="Uppdatera gemensamma filer (t.ex. direktionens-rostning.xlsx).")
    args = parser.parse_args()

    print(f"Söker efter penningpolitiska möten för {YEAR} på riksbank.se...")
    meetings = discover_meetings()
    if not meetings:
        print("Hittade inga möten för 2026!", file=sys.stderr)
        return 1

    print(f"Hittade {len(meetings)} publicerade möten: {', '.join(m['title'] for m in meetings)}")

    shared_by_url: dict[str, dict] = {}
    meetings_by_month: dict[str, dict] = {}

    for m in meetings:
        meetings_by_month[m["month_sv"]] = m
        docs, shared = discover_meeting_documents(m)
        m["_docs_by_url"] = {d["url"]: d for d in docs}
        for s in shared:
            shared_by_url[s["url"]] = s

    # Cross-check index pages for fördjupningar, protokoll, beslutsdokument, rapporter
    extra_sources = [
        (INDEX_FORDJUPNINGAR_URL, "fordjupning"),
        (INDEX_PROTOKOLL_URL, "protokoll"),
        (INDEX_BESLUTSDOC_URL, "beslut"),
        (INDEX_RAPPORTER_URL, None),
    ]
    for src_url, default_cat in extra_sources:
        for month_sv, doc in discover_extra_from_index(src_url, default_cat):
            if month_sv and month_sv in meetings_by_month:
                m = meetings_by_month[month_sv]
                if doc["url"] not in m["_docs_by_url"]:
                    m["_docs_by_url"][doc["url"]] = doc
                else:
                    # Capture exact protokoll publication date from index if available
                    existing = m["_docs_by_url"][doc["url"]]
                    if doc["published_date"] and (existing["category"] == "protokoll" or not existing["published_date"]):
                        existing["published_date"] = doc["published_date"]

    # Ensure direktionens-rostning.xlsx is present
    if not shared_by_url:
        rsoup = fetch_soup(ROSTNING_PAGE_URL)
        for a in main_container(rsoup).find_all("a", href=True):
            if "direktionens-rostning" in a["href"].lower():
                u = urljoin(BASE_URL, a["href"])
                shared_by_url[u] = {
                    "category": "rostning",
                    "category_label": CATEGORY_META["rostning"]["label"],
                    "category_order": CATEGORY_META["rostning"]["order"],
                    "title": "Direktionens röstning 1999 och framåt",
                    "url": u,
                    "filename": Path(urlparse(u).path).name,
                    "extension": Path(urlparse(u).path).suffix.lstrip("."),
                    "published_date": None,
                }

    total_downloaded = 0
    total_skipped = 0
    total_bytes = 0

    # Download per-meeting documents
    for m in meetings:
        folder = DOKUMENT_DIR / m["id"]
        docs = sorted(
            m.pop("_docs_by_url").values(),
            key=lambda d: (d["category_order"], d["title"]),
        )
        final_docs = []
        print(f"\n[{m['title']}] ({len(docs)} dokument)")
        for d in docs:
            dest = folder / d["filename"]
            downloaded, size = download_file(d["url"], dest, force=args.force)
            status = "NY" if downloaded else "OK"
            if downloaded:
                total_downloaded += 1
            else:
                total_skipped += 1
            total_bytes += size
            rel_path = dest.relative_to(REPO_ROOT).as_posix()
            d["local_path"] = rel_path
            d["size_bytes"] = size
            d["sha256"] = sha256_file(dest)
            d["id"] = f"{m['id']}__{Path(d['filename']).stem}"
            final_docs.append(d)
            print(f"  [{status}] {d['category']:16s} {size/1024:7.1f} kB  {d['filename']}")
        m["documents"] = final_docs

    # Download shared documents
    shared_final = []
    if shared_by_url:
        print("\n[Gemensamma dokument]")
        for s in shared_by_url.values():
            dest = DOKUMENT_DIR / "gemensamt" / s["filename"]
            downloaded, size = download_file(
                s["url"], dest, force=(args.force or args.refresh_shared or True)
            )
            status = "UPPDATERAD" if downloaded else "OK"
            total_bytes += size
            s["local_path"] = dest.relative_to(REPO_ROOT).as_posix()
            s["size_bytes"] = size
            s["sha256"] = sha256_file(dest)
            s["id"] = f"gemensamt__{Path(s['filename']).stem}"
            shared_final.append(s)
            print(f"  [{status}] {s['category']:16s} {size/1024:7.1f} kB  {s['filename']}")

    manifest = {
        "year": YEAR,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": BASE_URL,
        "upcoming_meetings": [
            {
                "id": DECEMBER_MEETING_ID,
                "title": "December 2026",
                "meeting_date": DECEMBER_MEETING_DATE,
                "published_date": "2026-12-16",
                "meeting_type": "rapport",
                "note": "Planerat penningpolitiskt möte (besked och penningpolitisk rapport publiceras 16 december 2026). Kör ./scripts/update.sh efter publicering.",
            }
        ]
        if not any(m["month_num"] == 12 for m in meetings)
        else [],
        "meetings": meetings,
        "shared_documents": shared_final,
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path = DATA_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"\nKlart! {len(meetings)} möten, {sum(len(m['documents']) for m in meetings) + len(shared_final)} filer "
        f"({total_bytes / (1024*1024):.1f} MB totalt; {total_downloaded} nya, {total_skipped} redan nedladdade)."
    )
    print(f"Manifest sparat till: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
