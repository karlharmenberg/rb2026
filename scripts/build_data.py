#!/usr/bin/env python3
"""
Extraherar sidvis text från samtliga nedladdade PDF-filer (parallellt via pdftotext),
tolkar alla Excel-filer (sifferunderlag, Utfall och prognoser samt Direktionens röstning)
och bygger statiska JSON-datafiler för den lokala webbsidan:
  - data/app-data.json        (möten, dokumentmetadata, röstning, prognosdiagram, synops)
  - data/search-index.json    (sidvis fulltext för omedelbar offline-sökning och Textvy)
  - data/excel/<doc_id>.json  (blad-för-blad-tabeller för interaktiv Excel-visare)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import openpyxl

REPO_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = REPO_ROOT / "data"
EXCEL_OUT_DIR = DATA_DIR / "excel"
MANIFEST_PATH = DATA_DIR / "manifest.json"
SYNOPSIS_PATH = DATA_DIR / "synopsis.json"

BOARD_MEMBERS = [
    "Erik Thedéen",
    "Aino Bunge",
    "Per Jansson",
    "Anna Seim",
    "Göran Hjelm",
]

PPR_LABELS = {
    "2025:4": "PPR dec 2025",
    "2026:1": "PPR mars 2026",
    "2026:2": "PPR juni 2026",
    "2026:3": "PPR sep 2026",
    "2026:4": "PPR dec 2026",
}

FORECAST_SERIES = [
    {
        "id": "SEQRATENAYNA",
        "key": "styrranta",
        "title": "Styrränta & räntebana",
        "unit": "Procent",
        "start_date": "2024-01-01",
        "freq": "quarterly",
    },
    {
        "id": "SEMCPIFNAYNA",
        "key": "kpif",
        "title": "KPIF-inflation",
        "unit": "Årlig procentuell förändring",
        "start_date": "2024-01-01",
        "freq": "monthly",
        "target": 2.0,
    },
    {
        "id": "SEMCPIFFEXYNA",
        "key": "kpif_xe",
        "title": "KPIF exklusive energi",
        "unit": "Årlig procentuell förändring",
        "start_date": "2024-01-01",
        "freq": "monthly",
        "target": 2.0,
    },
    {
        "id": "SEQGDPNAYCA",
        "key": "bnp",
        "title": "BNP-tillväxt (kalenderkorrigerad)",
        "unit": "Årlig procentuell förändring",
        "start_date": "2024-01-01",
        "freq": "quarterly",
    },
    {
        "id": "SEQLABUEASA",
        "key": "arbetsloshet",
        "title": "Arbetslöshet (säsongsrensad)",
        "unit": "Procent av arbetskraften",
        "start_date": "2024-01-01",
        "freq": "quarterly",
    },
]


def format_cell(val: Any) -> Any:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.strftime("%Y-%m-%d")
    if isinstance(val, date):
        return val.strftime("%Y-%m-%d")
    if isinstance(val, float):
        if val != val:  # NaN
            return None
        return round(val, 4)
    if isinstance(val, (int, bool)):
        return val
    return str(val).strip()


def reflow_pdf_page(text: str) -> str:
    """Rensar hårda radbrytningar inne i löpande stycken och mjukavstavningar för bättre Textvy och sökning."""
    cleaned = re.sub(r"[ \t]+\n", "\n", text)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    paragraphs = cleaned.split("\n\n")
    out = []
    for para in paragraphs:
        lines = [ln.strip() for ln in para.splitlines() if ln.strip()]
        if len(lines) <= 1:
            out.append("\n".join(lines))
            continue
        merged = [lines[0]]
        for ln in lines[1:]:
            prev = merged[-1]
            # Keep line breaks for bullets, section headers (§), board speaker headings, short titles, or tabular rows
            is_bullet = bool(re.match(r"^([•\-–—*]|\d+[.)]|§)", ln))
            is_speaker = bool(re.match(r"^(Riksbankschef|Förste vice riksbankschef|Vice riksbankschef)\s+", ln))
            is_prev_speaker = bool(re.match(r"^(Riksbankschef|Förste vice riksbankschef|Vice riksbankschef)\s+", prev))
            is_heading = len(prev) < 48 and not prev.endswith((".", ",", ";", ":"))
            is_table_like = bool(re.search(r"\d\s+\d", prev)) and len(prev) < 60
            if is_bullet or is_speaker or is_prev_speaker or is_heading or is_table_like:
                merged.append(ln)
            elif prev.endswith("-") and not prev.endswith(" -") and re.match(r"^[a-zåäö]", ln):
                # Rejoin Swedish hyphenated words across line wraps (e.g. inflations-\nutvecklingen)
                merged[-1] = prev[:-1] + ln
            else:
                merged[-1] = prev + " " + ln
        out.append("\n".join(merged))
    return "\n\n".join(out)


def extract_pdf(doc: dict, meeting_id: str | None) -> tuple[str, dict, dict]:
    """Returns (doc_id, doc_meta_updates, search_entry)."""
    pdf_path = REPO_ROOT / doc["local_path"]
    proc = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", str(pdf_path), "-"],
        capture_output=True,
        text=True,
        check=True,
    )
    raw = proc.stdout
    raw_pages = raw.split("\f")
    # pdftotext typically adds a trailing \f leaving an empty last element
    if raw_pages and raw_pages[-1].strip() == "":
        raw_pages = raw_pages[:-1]

    pages = []
    total_words = 0
    for idx, text in enumerate(raw_pages, start=1):
        cleaned = reflow_pdf_page(text)
        total_words += len(cleaned.split())
        pages.append({"page": idx, "text": cleaned})

    # Detect individual board member discussion headings in protokoll PDFs (after §3b / page >= 3)
    speaker_pages: dict[str, int] = {}
    if doc["category"] == "protokoll":
        for p in pages:
            if p["page"] < 3:
                continue
            lines = [ln.strip() for ln in p["text"].splitlines() if ln.strip()]
            for member in BOARD_MEMBERS:
                if member in speaker_pages:
                    continue
                # Handle occasional missing accent in official PDFs (e.g. "Erik Thedeen" in Jan 2026)
                member_pat = re.escape(member).replace("é", "[eé]")
                for ln in lines:
                    if re.match(
                        rf"^(Riksbankschef|Förste vice riksbankschef|Vice riksbankschef)\s+{member_pat}\b",
                        ln,
                    ) and len(ln) < 95:
                        speaker_pages[member] = p["page"]
                        break
        # Fallback: standalone name heading on page >= 4
        for member in BOARD_MEMBERS:
            if member not in speaker_pages:
                member_pat = re.escape(member).replace("é", "[eé]")
                for p in pages:
                    if p["page"] < 4:
                        continue
                    for ln in p["text"].splitlines():
                        s = ln.strip()
                        if re.search(member_pat, s) and len(s) < 70 and not s.startswith(("•", "-")):
                            speaker_pages[member] = p["page"]
                            break
                    if member in speaker_pages:
                        break

    meta_updates = {
        "page_count": len(pages),
        "word_count": total_words,
        "has_text": total_words > 0,
    }
    if speaker_pages:
        meta_updates["speaker_pages"] = speaker_pages

    search_entry = {
        "doc_id": doc["id"],
        "meeting_id": meeting_id,
        "category": doc["category"],
        "category_label": doc["category_label"],
        "title": doc["title"],
        "local_path": doc["local_path"],
        "page_count": len(pages),
        "pages": pages,
    }
    return doc["id"], meta_updates, search_entry


def parse_excel_workbook(doc: dict) -> tuple[str, dict, dict]:
    """Parses all sheets of an Excel workbook into a compact JSON preview payload."""
    xlsx_path = REPO_ROOT / doc["local_path"]
    wb = openpyxl.load_workbook(xlsx_path, data_only=True, read_only=True)
    sheets_out = []
    max_rows_per_sheet = 250
    max_cols_per_sheet = 30

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = []
        total_rows = 0
        max_nonempty_col = 0
        for row in ws.iter_rows(values_only=True):
            total_rows += 1
            sliced = [format_cell(c) for c in row[:max_cols_per_sheet]]
            # Trim trailing Nones
            while sliced and sliced[-1] is None:
                sliced.pop()
            if not sliced:
                continue
            if len(sliced) > max_nonempty_col:
                max_nonempty_col = len(sliced)
            if len(rows) < max_rows_per_sheet:
                rows.append(sliced)

        # Pad rows to uniform width
        for r in rows:
            if len(r) < max_nonempty_col:
                r.extend([None] * (max_nonempty_col - len(r)))

        # Extract human-friendly title if R2 has 'Rubrik'
        sheet_title = sheet_name
        for r in rows[:5]:
            if len(r) >= 2 and isinstance(r[0], str) and r[0].lower().startswith("rubrik") and r[1]:
                sheet_title = f"{sheet_name} — {r[1]}"
                break

        sheets_out.append(
            {
                "name": sheet_name,
                "label": sheet_title,
                "row_count": total_rows,
                "truncated": total_rows > max_rows_per_sheet,
                "col_count": max_nonempty_col,
                "rows": rows,
            }
        )
    wb.close()

    payload = {
        "doc_id": doc["id"],
        "title": doc["title"],
        "filename": doc["filename"],
        "local_path": doc["local_path"],
        "sheet_count": len(sheets_out),
        "sheets": sheets_out,
    }
    meta_updates = {
        "sheet_count": len(sheets_out),
        "excel_json_path": f"data/excel/{doc['id']}.json",
    }
    return doc["id"], meta_updates, payload


def parse_voting_2026(xlsx_path: Path) -> dict:
    """Extracts the 2026 Executive Board voting matrix from direktionens-rostning.xlsx."""
    wb = openpyxl.load_workbook(xlsx_path, data_only=True)
    ws = wb["2026"]

    # Row 5 holds meeting dates starting at col 6 (step 2: Styrräntan, Räntebanan*)
    meeting_cols = []
    for col in range(6, ws.max_column + 1, 2):
        dt = ws.cell(5, col).value
        if dt is None:
            continue
        date_str = format_cell(dt)
        meeting_cols.append({"col": col, "meeting_date": date_str})

    members = []
    summary_rows = {}
    for r in range(7, ws.max_row + 1):
        label = ws.cell(r, 1).value
        if not label:
            continue
        label_str = str(label).strip()
        if label_str.startswith("*"):
            summary_rows["footnote"] = label_str
            continue
        if label_str in BOARD_MEMBERS or (r <= 11 and ws.cell(r, 5).value is not None and label_str != "Ändring av Styrräntan"):
            votes = []
            for mc in meeting_cols:
                rate_vote = format_cell(ws.cell(r, mc["col"]).value)
                path_vote = format_cell(ws.cell(r, mc["col"] + 1).value)
                votes.append(
                    {
                        "meeting_date": mc["meeting_date"],
                        "rate_change": rate_vote,
                        "path_reservation": path_vote,
                    }
                )
            members.append(
                {
                    "name": label_str,
                    "cuts": format_cell(ws.cell(r, 2).value) or 0,
                    "holds": format_cell(ws.cell(r, 3).value) or 0,
                    "hikes": format_cell(ws.cell(r, 4).value) or 0,
                    "attendance": format_cell(ws.cell(r, 5).value) or 0,
                    "votes": votes,
                }
            )
        else:
            row_vals = [format_cell(ws.cell(r, mc["col"]).value) for mc in meeting_cols]
            summary_rows[label_str] = row_vals

    # Build meeting-indexed voting summary
    meetings_voting = []
    for i, mc in enumerate(meeting_cols):
        rate = summary_rows.get("Styrränta", [None] * len(meeting_cols))[i]
        change = summary_rows.get("Förändring av styrräntan", [None] * len(meeting_cols))[i]
        for_count = summary_rows.get("Antal FÖR beslutet", [None] * len(meeting_cols))[i]
        against_count = summary_rows.get("Antal MOT beslutet", [None] * len(meeting_cols))[i]
        path_res = summary_rows.get("Antal reservationer mot styrräntebanan", [None] * len(meeting_cols))[i]
        asset_res = summary_rows.get("Antal reservationer mot beslut rörande tillgångsportföljen", [None] * len(meeting_cols))[i]
        present = summary_rows.get("Antal närvarande direktionsledamöter", [None] * len(meeting_cols))[i]
        meetings_voting.append(
            {
                "meeting_date": mc["meeting_date"],
                "policy_rate": rate,
                "rate_change": change,
                "votes_for": for_count,
                "votes_against": against_count,
                "path_reservations": path_res,
                "asset_reservations": asset_res,
                "present": present,
                "held": rate is not None,
            }
        )

    wb.close()
    return {
        "year": 2026,
        "footnote": summary_rows.get("footnote", ""),
        "meetings": meetings_voting,
        "members": members,
    }


def parse_forecasts(manifest: dict) -> dict:
    """Extracts 2026 forecast vintages from the latest utfall-och-prognoser-*.xlsx."""
    candidates = []
    for m in manifest["meetings"]:
        for d in m["documents"]:
            if d["category"] == "utfall_prognoser":
                candidates.append((m["month_num"], REPO_ROOT / d["local_path"], d["id"], m["title"]))
    if not candidates:
        return {}

    candidates.sort(key=lambda x: x[0])
    _, latest_path, source_doc_id, source_meeting = candidates[-1]

    wb = openpyxl.load_workbook(latest_path, data_only=True, read_only=True)
    wanted_vintages = ["2025:4", "2026:1", "2026:2", "2026:3", "2026:4"]

    series_out = {}
    for spec in FORECAST_SERIES:
        sid = spec["id"]
        if sid not in wb.sheetnames:
            continue
        ws = wb[sid]
        rows = list(ws.iter_rows(values_only=True))
        if len(rows) < 12:
            continue

        ppr_row = rows[7]
        pub_row = rows[8]
        last_actual_row = rows[9]

        col_map = []
        for idx, ppr_code in enumerate(ppr_row):
            if idx == 0 or not ppr_code:
                continue
            code_str = str(ppr_code).strip()
            if code_str in wanted_vintages:
                col_map.append(
                    {
                        "col": idx,
                        "code": code_str,
                        "label": PPR_LABELS.get(code_str, f"PPR {code_str}"),
                        "published_date": format_cell(pub_row[idx]) if idx < len(pub_row) else None,
                        "last_actual_date": format_cell(last_actual_row[idx]) if idx < len(last_actual_row) else None,
                    }
                )
        # Sort chronologically: 2025:4 -> 2026:1 -> 2026:2 -> 2026:3 -> 2026:4
        col_map.sort(key=lambda x: x["code"])

        vintages = []
        for cm in col_map:
            pts = []
            for r in rows[11:]:
                if not r or r[0] is None:
                    continue
                dt_str = format_cell(r[0])
                if not dt_str or dt_str < spec["start_date"]:
                    continue
                val = format_cell(r[cm["col"]]) if cm["col"] < len(r) else None
                if val is not None:
                    is_forecast = bool(cm["last_actual_date"] and dt_str > cm["last_actual_date"])
                    pts.append({"date": dt_str, "value": val, "forecast": is_forecast})
            vintages.append(
                {
                    "code": cm["code"],
                    "label": cm["label"],
                    "published_date": cm["published_date"],
                    "last_actual_date": cm["last_actual_date"],
                    "points": pts,
                }
            )

        series_out[spec["key"]] = {
            "id": sid,
            "key": spec["key"],
            "title": spec["title"],
            "unit": spec["unit"],
            "freq": spec["freq"],
            "target": spec.get("target"),
            "vintages": vintages,
        }

    wb.close()
    return {
        "source_doc_id": source_doc_id,
        "source_meeting": source_meeting,
        "source_file": latest_path.name,
        "series": series_out,
    }


def main() -> int:
    if not MANIFEST_PATH.exists():
        print("Saknar data/manifest.json. Kör scripts/fetch_riksbank.py först.", file=sys.stderr)
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    EXCEL_OUT_DIR.mkdir(parents=True, exist_ok=True)

    pdf_tasks: list[tuple[dict, str | None]] = []
    excel_tasks: list[dict] = []

    for m in manifest["meetings"]:
        for d in m["documents"]:
            if d["extension"] == "pdf":
                pdf_tasks.append((d, m["id"]))
            elif d["extension"] in {"xlsx", "xls"}:
                excel_tasks.append(d)

    for d in manifest.get("shared_documents", []):
        if d["extension"] == "pdf":
            pdf_tasks.append((d, None))
        elif d["extension"] in {"xlsx", "xls"}:
            excel_tasks.append(d)

    print(f"Extraherar {len(pdf_tasks)} PDF-filer och tolkar {len(excel_tasks)} Excel-filer parallellt...")

    pdf_meta: dict[str, dict] = {}
    search_docs: list[dict] = []
    excel_meta: dict[str, dict] = {}

    with ThreadPoolExecutor(max_workers=8) as pool:
        pdf_futs = [pool.submit(extract_pdf, d, mid) for d, mid in pdf_tasks]
        xlsx_futs = [pool.submit(parse_excel_workbook, d) for d in excel_tasks]

        for fut in as_completed(pdf_futs):
            doc_id, updates, search_entry = fut.result()
            pdf_meta[doc_id] = updates
            search_docs.append(search_entry)

        for fut in as_completed(xlsx_futs):
            doc_id, updates, payload = fut.result()
            excel_meta[doc_id] = updates
            out_file = EXCEL_OUT_DIR / f"{doc_id}.json"
            out_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # Apply metadata updates back into manifest structure
    doc_order = {}
    idx_counter = 0
    for m in manifest["meetings"]:
        for d in m["documents"]:
            doc_order[d["id"]] = idx_counter
            idx_counter += 1
            if d["id"] in pdf_meta:
                d.update(pdf_meta[d["id"]])
            if d["id"] in excel_meta:
                d.update(excel_meta[d["id"]])

    for d in manifest.get("shared_documents", []):
        doc_order[d["id"]] = idx_counter
        idx_counter += 1
        if d["id"] in pdf_meta:
            d.update(pdf_meta[d["id"]])
        if d["id"] in excel_meta:
            d.update(excel_meta[d["id"]])

    search_docs.sort(key=lambda x: doc_order.get(x["doc_id"], 9999))

    # Parse voting 2026 & forecast trajectories
    rostning_path = REPO_ROOT / "dokument" / "gemensamt" / "direktionens-rostning.xlsx"
    voting_2026 = parse_voting_2026(rostning_path) if rostning_path.exists() else {}
    forecasts = parse_forecasts(manifest)

    # Load authored synopsis if present
    synopsis = {}
    if SYNOPSIS_PATH.exists():
        synopsis = json.loads(SYNOPSIS_PATH.read_text(encoding="utf-8"))

    # Attach meeting-level voting info + protokoll speaker_pages shortcut
    voting_by_date = {v["meeting_date"]: v for v in voting_2026.get("meetings", [])}
    for m in manifest["meetings"]:
        md = m.get("meeting_date")
        if md and md in voting_by_date:
            m["voting"] = voting_by_date[md]
        prot_doc = next((d for d in m["documents"] if d["category"] == "protokoll"), None)
        if prot_doc:
            m["protokoll_doc_id"] = prot_doc["id"]
            m["speaker_pages"] = prot_doc.get("speaker_pages", {})

    app_data = {
        "year": manifest["year"],
        "built_at": datetime.now(timezone.utc).isoformat(),
        "stats": {
            "meetings_held": len(manifest["meetings"]),
            "meetings_scheduled": 8,
            "total_documents": sum(len(m["documents"]) for m in manifest["meetings"]) + len(manifest.get("shared_documents", [])),
            "pdf_count": len(pdf_tasks),
            "excel_count": len(excel_tasks),
            "total_pages": sum(u["page_count"] for u in pdf_meta.values()),
            "total_words": sum(u["word_count"] for u in pdf_meta.values()),
        },
        "upcoming_meetings": manifest.get("upcoming_meetings", []),
        "meetings": manifest["meetings"],
        "shared_documents": manifest.get("shared_documents", []),
        "voting_2026": voting_2026,
        "forecasts": forecasts,
        "synopsis": synopsis,
    }

    (DATA_DIR / "app-data.json").write_text(
        json.dumps(app_data, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (DATA_DIR / "search-index.json").write_text(
        json.dumps({"documents": search_docs}, ensure_ascii=False), encoding="utf-8"
    )

    search_mb = (DATA_DIR / "search-index.json").stat().st_size / (1024 * 1024)
    app_kb = (DATA_DIR / "app-data.json").stat().st_size / 1024
    print(
        f"Klart! {app_data['stats']['pdf_count']} PDF-filer ({app_data['stats']['total_pages']} sidor, "
        f"{app_data['stats']['total_words']:,} ord) och {app_data['stats']['excel_count']} Excel-filer tolkade."
    )
    print(f"  data/app-data.json     : {app_kb:.1f} kB")
    print(f"  data/search-index.json : {search_mb:.2f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
