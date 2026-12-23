# Nemesis: Lockdown — Mapa Nazw Pomieszczeń (`RoomId`)

> Kanoniczna mapa identyfikatorów pomieszczeń dla `src/engine/` oraz kluczy tłumaczeń w `src/i18n/` (`polish.json` / `english.json`).
> Konwencja ID: `kebab-case` (spójna z `"isolation"` i `"storage"` w `src/engine/players.ts`).

---

## 1. Strefy zasilania (`PowerZoneId`)

| `PowerZoneId` | Nazwa PL    | Nazwa EN    | Uwagi dla silnika                     |
| ------------- | ----------- | ----------- | ------------------------------------- |
| `S-01`        | Sektor S-01 | Sector S-01 | Najniższy poziom / strefa zasilania 1 |
| `S-02`        | Sektor S-02 | Sector S-02 | Poziom środkowy / strefa zasilania 2  |
| `S-03`        | Sektor S-03 | Sector S-03 | Zawiera Zasilanie awaryjne            |
| `elevator`    | Winda       | Elevator    | Liczy się jako 4. strefa zasilania    |

---

## 2. Pomieszczenia specjalne i stałe na planszy (odkryte od startu)

Nie można w nich wykonać akcji „Przeszukanie”, ale przyjmują znaczniki pożaru i awarii (z wyjątkiem stref zewnętrznych).

| `RoomId`             | Nazwa PL                     | Nazwa EN            | Moduł w `src/engine/`                   | Kluczowa mechanika                                                                                                                 |
| -------------------- | ---------------------------- | ------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `isolation`          | Izolatka                     | Isolation Room      | `players.ts`, `timers.ts`, `endgame.ts` | Start ocalałych; zamykanie na białym polu czasu lub po Procedurze alarmowej; pasywka 6 kart (wyłączona przez awarię)               |
| `storage`            | Magazyn                      | Storage             | `players.ts`                            | Start pracowników bazy (`watchman`, `hacker`, `astrobiologist`, `cleaner`)                                                         |
| `backup-power`       | Zasilanie awaryjne           | Backup Power Supply | `power.ts`                              | Sektor `S-03`; przywracanie zasilania i przełączanie żetonu czasu na niebieską stronę                                              |
| `emergency-response` | Centrum szybkiego reagowania | Contingency Room    | `timers.ts`, `contingency.ts`           | Aktywacja Procedury alarmowej (`Math.floor(time / 2)` + otwarcie Izolatki) ALBO pobranie żetonu planu awaryjnego z puli neutralnej |
| `css-a`              | System wysyłki cargo A       | CSS Hatch A         | `css.ts`, `endgame.ts`                  | Wejście do kapsuły SWC A (gdy pod polem czasu leży żeton SWC)                                                                      |
| `css-b`              | System wysyłki cargo B       | CSS Hatch B         | `css.ts`, `endgame.ts`                  | Wejście do kapsuły SWC B                                                                                                           |
| `css-c`              | System wysyłki cargo C       | CSS Hatch C         | `css.ts`, `endgame.ts`                  | Wejście do kapsuły SWC C                                                                                                           |
| `main-gate`          | Brama główna / Pole wyjścia  | Main Gate / Exit    | `timers.ts`, `endgame.ts`               | Otwierana po śmierci 1. postaci lub czerwonej stronie Autodestrukcji; punkt startowy Łazika                                        |
| `bunker`             | Bunkier                      | Bunker              | `endgame.ts`                            | Bezpieczna lokalizacja końcowa (ucieczka naziemna)                                                                                 |

---

## 3. Pomieszczenia kluczowe dla mechanik aplikacji (kafelki „I” i „II”)

| `RoomId`            | Nazwa PL              | Nazwa EN            | Rewers | Moduł w `src/engine/`          | Kluczowa mechanika                                                                           |
| ------------------- | --------------------- | ------------------- | ------ | ------------------------------ | -------------------------------------------------------------------------------------------- |
| `nest`              | Gniazdo               | Nest                | `I`    | `lab.ts`                       | Zawsze na planszy; startowo 5 jaj                                                            |
| `comms-room`        | Pokój łączności       | Comms Room          | `I`    | `endgame.ts`                   | Zawsze na planszy; wysłanie sygnału (warunek części celów)                                   |
| `laboratory`        | Laboratorium          | Laboratory          | `I`    | `lab.ts`                       | Badanie jaj/zwłok/trucheł (obiekt jest odrzucany), podnoszenie Wiedzy i odkrywanie słabości  |
| `generator`         | Generator             | Generator           | `I`    | `power.ts`, `timers.ts`        | Włączanie zasilania; aktywacja lub przerwanie Autodestrukcji (przed czerwoną stroną)         |
| `archives`          | Archiwum              | Archives            | `I`    | `contingency.ts`, `players.ts` | Pozyskiwanie informacji o planach awaryjnych; aktywacja żetonu wiedzy gracza                 |
| `css-control`       | Centrum kontroli SWC  | CSS Control         | `I`    | `css.ts`                       | Podgląd i przesuwanie żetonów SWC o 1 pole na torze czasu                                    |
| `surgery`           | Gabinet chirurgiczny  | Surgery             | `I`    | `players.ts` (pomocnik)        | Zabieg chirurgiczny: usunięcie zarażonych kart i larwy, +1 powierzchowna rana, wymuszony pas |
| `medbay`            | Ambulatorium          | Infirmary / Medbay  | `I`    | `players.ts` (coop)            | Leczenie; w trybie kooperacyjnym _AutoDoc_ odradza postać ze zwłok                           |
| `contaminated-room` | Skażone pomieszczenie | Contaminated Room   | `II`   | `rules` (edge case)            | „Przeszukanie” nakłada śluz; nigdy nie przyjmuje znacznika awarii                            |
| `ventilation`       | Wentylacja            | Ventilation Control | `II`   | `rules` (edge case)            | Przerwana przy otwartych/zniszczonych drzwiach                                               |

---

## 4. Konwencja kluczy w `src/i18n/`

Dla wszystkich powyższych pomieszczeń stosuj spójną przestrzeń nazw:

- `rooms.<RoomId>.name` — np. `rooms.emergency-response.name` → `"Centrum szybkiego reagowania"` / `"Contingency Room"`
- `powerZones.<PowerZoneId>.name` — np. `powerZones.S-03.name` → `"Sektor S-03"` / `"Sector S-03"`
