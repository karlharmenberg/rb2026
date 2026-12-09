# Riksbankens penningpolitik 2026 (`rb2026`)

Ett lokalt, fristående git-arkiv och interaktivt läsgränssnitt för genomgång av Sveriges Riksbankens penningpolitiska beslut under **2026**.

## Vad som ingår

- **Komplett svenskt dokumentarkiv (`dokument/`)** för samtliga hittills publicerade penningpolitiska möten 2026 (januari, mars, maj, juni, augusti, september och november):
  - Penningpolitiska beslut (*beslutsdokument*)
  - Pressmeddelanden
  - Penningpolitiska protokoll
  - Penningpolitiska rapporter (mars, juni, september) och Penningpolitiska uppdateringar (januari, maj, augusti, november)
  - Bilder från pressträffarna
  - Fördjupningar / analyser samt Staff memo (juni 2026)
  - Excel-underlag: *Sifferunderlag*, *Utfall och prognoser* samt *Direktionens röstning 1999–2026*
- **Svensk synops & direktionsanalys (`SYNOPSIS.md` och `data/synopsis.json`)**: översikt av året, möte-för-möte-genomgång och ledamotsprofiler inklusive både formell röstning och protokollsnyanser.
- **Lokal offline-webbsida (`index.html`, `assets/`)**:
  - Split-pane-navigering per möte och dokumenttyp + snabbväxlingslist för varje mötes dokument
  - Inbäddad **PDF-vy**, sökbar **Textvy** och **Delad vy (PDF + Text)** med direkthopp till varje direktionsledamots anförande i protokollen
  - Omedelbar **fulltextsökning** (`/` eller `⌘K`) över samtliga 41 PDF-dokument (591 sidor)
  - Inbyggd **Excel-visare** för *Sifferunderlag*, *Utfall och prognoser* och *Direktionens röstning*
  - Interaktiva **SVG-diagram** för styrränta/räntebana, KPIF, KPIF exkl. energi, BNP och arbetslöshet mellan rapportårgångarna
  - Interaktiv **röstningsmatris** för direktionen där varje cell hoppar direkt till ledamotens sida i protokollet

## Kom igång

- **Webbsida (GitHub Pages):** https://karlharmenberg.github.io/rb2026/
- **Lokalt (helt offline):** Starta den lokala webbservern (inga externa beroenden):

```bash
./serve.sh
```

Öppna sedan **[http://localhost:8026/](http://localhost:8026/)** i din webbläsare (ange valfri port som argument, t.ex. `./serve.sh 8080`).

## Uppdatera med decembermötet 2026

Årets sista penningpolitiska möte hålls den **15 december 2026** (besked och penningpolitisk rapport publiceras **16 december 2026**). När dokumenten har publicerats på `riksbank.se` kör du:

```bash
./scripts/update.sh
```

Skriptet upptäcker automatiskt nya 2026-möten och dokument på `riksbank.se`, laddar ner dem till `dokument/`, extraherar ny PDF-text, tolkar uppdaterade Excel-prognoser och röstningsdata samt bygger om `data/app-data.json`, `data/search-index.json` och `data/excel/*.json`.

## Katalogstruktur

```text
rb2026/
├── index.html               # Startfil för den lokala webbsidan
├── serve.sh                 # Startar lokal Python HTTP-server
├── SYNOPSIS.md              # Fristående svensk synops av 2026 års beslut och protokoll
├── assets/
│   ├── styles.css           # Nordiskt redaktionellt ljust tema (offline)
│   └── app.js               # Läsare, fulltextsökning, SVG-diagram, Excel-visare
├── dokument/
│   ├── gemensamt/           # direktionens-rostning.xlsx
│   └── 2026-01-januari/ ... # Nedladdade officiella PDF- och Excel-filer per möte
├── data/
│   ├── manifest.json        # Nedladdningsmanifest (URL:er, storlekar, SHA-256)
│   ├── synopsis.json        # Strukturerad svensk synops som matas in i webbsidan
│   ├── app-data.json        # Byggd metadata, röstning, prognosserier & synops
│   ├── search-index.json    # Sidvis extraherad fulltext för offline-sökning
│   └── excel/               # Tolkade kalkylblad i JSON-format
└── scripts/
    ├── fetch_riksbank.py    # Reproducerbart hämtningsskript mot riksbank.se
    ├── build_data.py        # Parallell PDF-extraktion och Excel-tolkning
    └── update.sh            # Kör fetch_riksbank.py + build_data.py i ett steg
```
