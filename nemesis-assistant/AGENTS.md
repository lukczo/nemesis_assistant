# Instrukcje dla agentów

## Cel i stack projektu

- PWA: stołowy asystent do gry planszowej _Nemesis: Lockdown_.
- Stack: React 18, TypeScript 5 (`strict`), Vite 4, CSS Modules,
  `i18next` (polski i angielski) oraz Vitest.
- Aplikacja obsługuje ukryty stan, losowania, tory i księgowość fazy wydarzeń.
- Fizyczna plansza odpowiada za ruch figurek i karty na ręce graczy.

## Referencja zasad gry (`docs/`)

Nie opieraj się na pamięci o podstawowym _Nemesis_ — przed implementacją lub zmianą logiki w `src/engine/` sprawdź odpowiedni plik:

- `docs/lockdown-rules.md` — twarde liczby, tory, zasilanie, walka, kolonia, SWC i przypadki brzegowe.
- `docs/algorithm.md` — warunki końca gry, Kreator Zakończenia Gry i algorytm Ostatecznego Skanowania.
- `docs/room-names-map.md` — kanoniczne `RoomId` / `PowerZoneId` i klucze `i18n`.

## Granice architektury (twarde reguły)

### `src/engine/`

- Umieszczaj tu czystą logikę zasad gry w TypeScript.
- Nie importuj Reacta, hooków, DOM ani store'a.
- Wszystkie funkcje przejść muszą być niemutujące (immutable).
- Funkcje losujące przyjmują opcjonalny parametr
  `rng: () => number = Math.random`, aby umożliwić deterministyczne testy.

### `src/store/`

- Łączy silnik z interfejsem użytkownika.
- Odpowiada za persystencję w `localStorage` i historię Undo.

### `src/components/`

- Zawiera wyłącznie warstwę prezentacji i interakcji.
- Nie zaszywaj reguł gry w komponentach.

### `src/i18n/`

- Każdy nowy tekst UI dodawaj jednocześnie do `polish.json` i `english.json`.
- Nie hardcoduj tekstów w JSX.

## Workflow i bramki weryfikacji

- Dla każdej nowej mechaniki w `src/engine/` najpierw napisz testy
  jednostkowe w `src/engine/__tests__/`, a dopiero potem podłącz UI.
- Przed zakończeniem każdego zadania uruchom:
  - `npm run lint` — wymagane zero ostrzeżeń;
  - `npm test`;
  - `npm run build`.
- Zgłoś nieudane lub niemożliwe do uruchomienia kontrole wraz z przyczyną.

## Glosariusz zasad _Nemesis: Lockdown_

Nie myl tych zasad z zasadami bazowego _Nemesis_.

### Postacie — 6 klas

- Wartownik: `watchman`.
- Haker: `hacker`.
- Królik doświadczalny: `rabbit`.
- Astrobiołożka: `astrobiologist`.
- Ocalała: `survivor`.
- Sprzątacz: `cleaner`.

### Worek kolonii na starcie

- 1 pusty żeton, 4 larwy, 1 pełzacz, 1 królowa i 3 dorosłe osobniki.
- Dodatkowo po 1 dorosłym osobniku za każdego gracza.

### Tor czasu i zasilanie

- Żeton czasu startuje na polu `15`, czerwoną (nieaktywną) stroną ku górze.
- Są 4 strefy zasilania: `S-01`, `S-02`, `S-03` oraz Winda jako 4. sektor.
- Czerwone progi działają tylko przy nieaktywnym zasilaniu awaryjnym
  (czerwony żeton czasu); niebieskie progi działają zawsze.

### Laboratorium

- Na starcie w Gnieździe jest 5 jaj oraz są 3 karty słabości.
- Pierwsza karta od lewej jest odkryta od początku, ale wymaga Wiedzy >= 3.

### Autodestrukcja i Procedura alarmowa

- Autodestrukcja startuje 3 pola w prawo od żetonu czasu, żółtą stroną ku górze.
- Po osiągnięciu kolejnych 3 pól żeton zmienia stronę na czerwoną,
  a Brama główna zostaje otwarta.
- Procedura alarmowa trafia na pole `Math.floor(currentTimeField / 2)`
  i natychmiast otwiera Izolatkę.
