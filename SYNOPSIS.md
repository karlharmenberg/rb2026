# Synops: Riksbankens penningpolitik 2026

> **Avstämning:** 8 december 2026 — omfattar årets samtliga **7 hittills genomförda och publicerade penningpolitiska möten** (januari–november 2026). Årets åttonde och sista möte hålls den **15 december 2026** (besked och Penningpolitisk rapport publiceras **16 december 2026**). Samtliga primärdokument finns lokalt i [`dokument/`](dokument/) och kan läsas och sökas i den lokala webbsidan via `./serve.sh`.

---

## 1. Året i korthet

Penningpolitiken under 2026 har genomgått en dramatisk omsvängning från oro för för låg inflation i januari till en kraftig åtstramningssignal under hösten och årets första räntehöjning i november:

1. **Januari — nedåtrisker och stark krona:** Året inleddes med styrräntan på **1,75 %** (oförändrad sedan september 2025). Amerikanska tullhot kopplade till Grönland pressade dollarn, kronan stärktes kraftigt och inflationen överraskade nedåt — till den grad att **Per Jansson** öppet övervägde att rösta för en räntesänkning i mars.
2. **28 februari — krigsutbrott i Mellanöstern och stopp i Hormuzsundet:** USA:s och Israels luftangrepp mot Iran samt efterföljande stängning av sjöfarten genom Hormuzsundet ritade om spelplanen. Brentoljan passerade 100 USD/fat, europeiska gaspriser tredubblades under året, frakt- och insatsvarupriser steg snabbt (svenska importpriser närmare +15 % fram till hösten) och kronan tappade merparten av fjolårets förstärkning.
3. **Tillfälliga finanspolitiska åtgärder skapade två parallella inflationsbilder:** Under 2026 trycktes den uppmätta KPIF-inflationen ned med som mest ca **1,5 procentenheter** av tre tillfälliga finanspolitiska åtgärder: halverad livsmedelsmoms (12 % → 6 % från 1 april 2026 till slutet av 2027), sänkt drivmedelsskatt och rabatterad kollektivtrafik. I april föll KPIF exkl. energi till **0,0 %**, medan KPIF rensat för de tillfälliga åtgärderna steg från **2,2 %** i juli–augusti till **3,0 %** i september — samtidigt som utfasningen väntas lyfta uppmätt inflation över 2,5 % under 2028.
4. **Stegvis omläggning från maj till november:** I **maj** avstod direktionen från framåtblickande räntevägledning för första gången sedan uppdateringarna infördes 2024. I **juni** höjdes räntebanan marginellt. I **september** — när både stark Q2-BNP (+3,3 % å/å, helårsprognos höjd till 2,8 %), nya krigsstörningar, kronförsvagning och räntehöjningar från både ECB och Federal Reserve sammanföll — lyftes räntebanan med nära 0,50 procentenheter (topp på **2,43 %** Q1 2028). I **november** levererades årets första höjning med **+0,25 procentenheter till 2,00 %**.

---

## 2. Sammanfattande översiktstabell (möten, beslut & prognoser)

| Möte | Mötesdatum | Besked | Typ | Styrränta | Ändring | Röstetal (för–mot) | Reservationer | Huvudbudskap / räntebana |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **Januari** | 2026-01-28 | 2026-01-29 | Uppdatering | 1,75 % | ±0,00 pe | 4–0 | 0 | Oförändrad en tid framöver (dec 2025-banan står sig). |
| **Mars** | 2026-03-18 | 2026-03-19 | **Rapport (2026:1)** | 1,75 % | ±0,00 pe | 5–0 | 0 | Räntebana oförändrad (1,77 % Q4 -26; 1,94 % Q4 -27); hög osäkerhet efter krigsutbrottet. |
| **Maj** | 2026-05-06 | 2026-05-07 | Uppdatering | 1,75 % | ±0,00 pe | 5–0 | 0 | **Ingen framåtblickande vägledning** (första gången sedan 2024); beredskap att höja snabbt. |
| **Juni** | 2026-06-16 | 2026-06-17 | **Rapport (2026:2)** | 1,75 % | ±0,00 pe | 5–0 | 0 | Räntebana svagt upp (1,82 % Q4 -26; 2,00 % Q4 -27); ökad sannolikhet för höjning i år. |
| **Augusti** | 2026-08-19 | 2026-08-20 | Uppdatering | 1,75 % | ±0,00 pe | 5–0 | 0 | Höjningssannolikhet senare i år kvarstår; starkare Q2-BNP, utebliven fred i Mellanöstern. |
| **September** | 2026-09-23 | 2026-09-24 | **Rapport (2026:3)** | 1,75 % | ±0,00 pe | 5–0 | 0 | **Kraftigt höjd räntebana** (1,85 % Q4 -26; 2,42 % Q4 -27; topp 2,43 % Q1 -28). |
| **November** | 2026-11-03 | 2026-11-04 | Uppdatering | **2,00 %** | **+0,25 pe** | 5–0 | 0 | Första höjningen (gäller 11 nov); septemberbanan står sig – fler höjningar sannolika. |
| *December* | *2026-12-15* | *2026-12-16* | *Rapport (2026:4)* | *Ej beslutat* | *—* | *—* | *—* | *Kommande möte. Kör `./scripts/update.sh` efter publicering.* |

*Not: Vid marsmötet beslutade direktionen dessutom enhälligt (5–0) att sänka påslaget i den kompletterande likviditetsfaciliteten från +0,75 till +0,30 procentenheter över styrräntan och ta bort taket på 60 % för säkerställda obligationer.*

### Nyckelprognoser från *Utfall och prognoser* (PPR 2025:4 → 2026:3)

| Variabel | PPR dec 2025 (2025:4) | PPR mars 2026 (2026:1) | PPR juni 2026 (2026:2) | PPR sep 2026 (2026:3) |
| :--- | :---: | :---: | :---: | :---: |
| **Styrränta Q4 2026** | 1,77 % | 1,77 % | 1,82 % | **1,85 %** *(utfall nov: 2,00 %)* |
| **Styrränta Q4 2027** | 1,94 % | 1,94 % | 2,00 % | **2,42 %** |
| **Styrränta Q4 2028** | 2,12 % | 2,12 % | 2,13 % | **2,40 %** |
| **BNP 2026 (kalenderkorr.)** | 2,9 % | 2,5 % | 2,2 % | **2,8 %** |
| **Arbetslöshet Q4 2026** | 8,37 % | 8,33 % | 8,41 % | **8,49 %** |

---

## 3. Direktionens röstning, reservationer & protokollsnyanser

### Formell röstningsmatris 2026 (källa: `direktionens-rostning.xlsx`)

| Ledamot | Jan (28/1) | Mar (18/3) | Maj (6/5) | Jun (16/6) | Aug (19/8) | Sep (23/9) | Nov (3/11) | Formella reservationer |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Erik Thedéen** *(ordf.)* | 0,00 *(s. 14)* | 0,00 *(s. 18)* | 0,00 *(s. 16)* | 0,00 *(s. 17)* | 0,00 *(s. 16)* | 0,00 *(s. 19)* | **+0,25** *(s. 18)* | 0 |
| **Anna Seim** *(vice)* | 0,00 *(s. 10)* | 0,00 *(s. 10)* | 0,00 *(s. 6)* | 0,00 *(s. 15)* | 0,00 *(s. 6)* | 0,00 *(s. 17)* | **+0,25** *(s. 13)* | 0 |
| **Aino Bunge** *(1:e vice)* | 0,00 *(s. 12)* | 0,00 *(s. 15)* | 0,00 *(s. 11)* | 0,00 *(s. 9)* | 0,00 *(s. 8)* | 0,00 *(s. 10)* | **+0,25** *(s. 15)* | 0 |
| **Per Jansson** *(vice)* | 0,00 *(s. 6)* | 0,00 *(s. 7)* | 0,00 *(s. 14)* | 0,00 *(s. 12)* | 0,00 *(s. 13)* | 0,00 *(s. 13)* | **+0,25** *(s. 6)* | 0 |
| **Göran Hjelm** *(vice)* | *Ej tillträdd* | 0,00 *(s. 12)* | 0,00 *(s. 8)* | 0,00 *(s. 6)* | 0,00 *(s. 10)* | 0,00 *(s. 6)* | **+0,25** *(s. 10)* | 0 |

*(Sidhänvisningar inom parentes anger var respektive ledamots anförande börjar i mötets protokoll.)*

### Ståndpunktsprofiler och viktiga skiljelinjer under ytan

Trots **total formell enighet (0 reservationer mot beslut, räntebana eller balansräkning)** framträder tydliga profiler och sakskillnader i protokollen:

* **Anna Seim (konsekvent mest hökaktig sedan mars):** Efter lättade inflationsfarhågor i januari svängde Seim snabbt vid krigsutbrottet. I mars övervägde hon att lägga in höjningssannolikhet i närtid (s. 10), i maj argumenterade hon för att Riksbanken kan behöva agera *innan* tydliga bevis syns i inkommande data (s. 7), i september avslöjade hon att hon ”brottats” med att inte höja redan då och förvarnade om november (s. 19), och i november försvarade hon en tidig normalisering med hänvisning till inflationens regressiva effekter på låginkomsttagare (s. 13–15).
* **Erik Thedéen (pragmatisk vaksamhet och tydlig kursändring):** Hög tröskel för sänkningar i januari (s. 15–16), tidig skepsis mot att ”se igenom” långvariga utbudsstörningar i mars (”beredskap att gira är hög”, s. 20), och skarp varning i juni för att rensad KPIF redan låg på 2,4 % medan omvärldens centralbanker höjde (s. 17–19). I augusti slog han fast att ”nästa steg blir att minska segelytan” (s. 19) och i september pekade han ut november (s. 21). I november betonade han tvåsidig osäkerhet kring septemberbanan (s. 18–20).
* **Per Jansson (störst svängning under året — från sänkningsöppning till öppen för decemberhöjning):** I januari övervägde han en formell reservation mot kommunikationen och höll dörren öppen för sänkning i mars (s. 7–10). Irankriget och kronfallet vände hans syn, men genom våren och sommaren var han mest uttryckligen skeptisk mot ”försäkringshöjningar” (juni s. 12–15, augusti s. 13–16) och föredrog i stället kraftigare steg om ett allvarligt inflationsproblem väl uppstår. I september stödde han fullt ut den brantare banan och i november tolkade han vägledningen som totalt ”knappt två ytterligare höjningar” – vilket enligt honom inte utesluter en höjning redan i **december** (s. 9–10).
* **Aino Bunge (balanserad gradualist med fokus på hushåll och finansiell stabilitet):** I maj ställde hon sig rakt emot Anna Seims förebyggande linje (”ganska lite att vinna på att agera ’i förebyggande syfte’”, s. 12). Genomgående ”prövande ansats” steg för steg: välkomnade den starkare konjunkturen men lyfte upprepade gånger räntekänsliga hushåll, oktoberfallet i hushållsförtroendet (november s. 17), tydlig förankring av KPIF = 2 % inför avtalsrörelsen (juni s. 11) samt risker i AI-värderingar, private credit och statsskulder (”en riktigt besk cocktail”, november s. 17–18).
* **Göran Hjelm (principiell ram och mest försiktig kring räntebanans höjd):** Tillträdde inför marsmötet och framhöll att stark trovärdighet och lediga resurser ger utrymme att se igenom kortvariga utbudschocker. I juni menade han att marsbanan i grunden stod sig om fredsöppningen höll (s. 8–9), i september gjorde han årets mest uttryckliga nyansmarkering mot räntebanan (”något hög givet utvecklingen i prognosen”, s. 8–9), och i november betonade han att optionsvärdet att avvakta arbetsmarknaden hade vägt över utan utbudsstörningarna – med bedömningen att bara **”ytterligare en höjning”** är sannolik (s. 12–13).

---

## 4. Möte för möte (januari–november 2026)

### Januari 2026 *(möte 28 jan, besked 29 jan — Uppdatering)*
* **Beslut:** Oförändrad 1,75 % (4–0). Vägledningen från december 2025 kvarstod.
* **Läge & drivkrafter:** Kraftig geopolitisk oro (USA:s Grönlandsanspråk och tullhot), dollarfall och markant kronförstärkning (~3 % över prognos i KIX), överraskande låg decemberinflation (KPIF 2,1 %, exkl. energi 2,3 %) men något starkare svensk tillväxt.
* **I protokollet:** Per Jansson övervägde en reservation mot oförändrad vägledning och öppnade för sänkning i mars (s. 9). Erik Thedéen krävde svaghet i *både* konjunktur och inflationstryck för att sänka (s. 15–16).

### Mars 2026 *(möte 18 mar, besked 19 mar — Penningpolitisk rapport 2026:1)*
* **Beslut:** Oförändrad 1,75 % (5–0; Göran Hjelms första möte) + ändring i likviditetsfaciliteten (+0,75 → +0,30 pe).
* **Läge & drivkrafter:** USA/Israel-angreppet mot Iran den 28 februari och stängningen av Hormuzsundet lyfte Brentoljan över 100 USD/fat och reverserade kronans uppgång. Låg utgångsinflation i februari (1,7 % / 1,4 % exkl. energi) gav visst rådrum; räntebanan lämnades identisk med december 2025 med två skarpa alternativscenarier.
* **Fördjupning:** *Stigande energipriser ger högre inflation i år* — räkneexempel med olja på 130 USD/fat höjer KPIF med ca +1 pe direkt i år; matmomssänkningen sänker KPIF med ca −0,8 pe april 2026–mars 2027.

### Maj 2026 *(möte 6 maj, besked 7 maj — Uppdatering)*
* **Beslut:** Oförändrad 1,75 % (5–0). **Framåtblickande vägledning slopades helt** för första gången sedan uppdateringarna infördes 2024.
* **Läge & drivkrafter:** Utdragen Hormuzblockad lyfte omvärldsinflationen (euroområdet 3,0 %, USA 3,3 %) och globala insatsvarupriser (urea, nafta, helium), samtidigt som svensk Snabb-KPI i april föll till 0,8 % (0,0 % exkl. energi) till följd av matmomssänkningen.
* **I protokollet:** Direkt konfrontation i synsätt mellan Anna Seim (kan behöva agera före tydliga bevis i data, s. 7) och Aino Bunge (lite att vinna på att agera i förebyggande syfte, s. 12).

### Juni 2026 *(möte 16 jun, besked 17 jun — Penningpolitisk rapport 2026:2)*
* **Beslut:** Oförändrad 1,75 % (5–0), men årets **första uppjustering av räntebanan** (1,82 % Q4 2026; 2,00 % Q4 2027).
* **Läge & drivkrafter:** ECB, Norges Bank och BoJ hade redan höjt. Tre tillfälliga finanspolitiska åtgärder (matmoms, drivmedelsskatt, kollektivtrafik) sänkte KPIF med upp till 1,5 pe i Q3 (rensad KPIF 2,4 % i maj). En skör USA–Iran-avsiktsförklaring kom efter räknestopp (11 juni).
* **Fördjupningar & Staff memo:** (1) *Ekonomiska effekter av utbudsstörningar* (sektorcentralitet och substituerbarhet); (2) *Kriget i Mellanösterns effekter på svensk inflation* (indirekta effekter upp till ~0,4 pe i prognosen 2027); (3) *Staff memo: Effekterna av oljeprischocker på svensk ekonomi* (A. Czarnota: +10 % oljepris ger +0,4 % konsumentpriser och +0,2 pe arbetslöshet även i Sverige).

### Augusti 2026 *(möte 19 aug, besked 20 aug — Uppdatering)*
* **Beslut:** Oförändrad 1,75 % (5–0). Junibanans höjningssannolikhet för hösten stod kvar.
* **Läge & drivkrafter:** Fredsöppningen från juni var överspelad, europeisk torka pressade energipriser och preliminär svensk Q2-BNP överraskade starkt (+1,4 % kv/kv, +2,8 % å/å). Rensad KPIF låg på 2,2 % i juli (exkl. energi 1,6 %), delvis drivet av resepriser.
* **I protokollet:** Thedéen signalerade öppet höjningsriktning (”Nästa steg blir att minska segelytan”, s. 19) medan Hjelm och Jansson manade till fortsatt tålamod.

### September 2026 *(möte 23 sep, besked 24 sep — Penningpolitisk rapport 2026:3)*
* **Beslut:** Oförändrad 1,75 % (5–0), men **kraftigt höjd räntebana** (+knappt 0,50 pe H2 2027, topp **2,43 %** Q1 2028).
* **Läge & drivkrafter:** Trippelchock: (1) bekräftad stark svensk tillväxt (Q2 +3,3 % å/å; BNP 2026 upp till 2,8 % och slutet BNP-gap 2027), (2) nya angrepp mot saudisk exportinfrastruktur/Bab el-Mandeb samt höjningar från både ECB och Fed, (3) fortsatt kronförsvagning (KIX-prognos 2027 upp till 121,0).
* **I protokollet:** Anna Seim (s. 19) och Erik Thedéen (s. 21) signalerade tydligt en höjning redan i november; Göran Hjelm markerade att räntebanan var ”något hög” (s. 8–9).
* **Fördjupningar:** (1) *Faktorer bakom den senaste tidens uppgång i långräntor* (statsfinansiellt utbud, balansräkningar och lånefinansierade AI-investeringar); (2) *Extremväders effekt på inflationen* (begränsad direkt effekt på svensk KPIF, främst importvaror som kaffe/kakao).

### November 2026 *(möte 3 nov, besked 4 nov — Uppdatering)*
* **Beslut:** **Styrräntan höjd med +0,25 pe till 2,00 %** (5–0, gäller fr.o.m. 11 november). Septemberbanan stod fast.
* **Läge & drivkrafter:** Preliminär Q3-BNP (+0,4 % kv/kv) och sysselsättning bekräftade återhämtningen (även om hushållsförtroendet föll skarpt i oktober), samtidigt som olje-, gas- och importpriser (+15 % sedan krigsutbrottet) pressade upp kostnadstrycket och rensad KPIF steg till **3,0 %** i september (uppmätt 1,5 %; rensad exkl. energi 1,6 %).
* **I protokollet:** Tydlig spännvidd inför decembermötet: Per Jansson uteslöt inte ännu en höjning redan i december (”knappt två ytterligare höjningar”, s. 9–10), Aino Bunge betonade stark villkorlighet och hushållsrisker (s. 17–18), medan Göran Hjelm bedömde endast ”ytterligare en höjning” som sannolik (s. 13).
