# Nemesis: Lockdown — Algorytmy Zakończenia Gry i Ostatecznego Skanowania

> Referencja dla kreatora zakończenia gry (`src/engine/endgame.ts`).

---

## 1. Warunki wyzwolenia końca gry (`checkEndGameTrigger`)

Gra kończy się natychmiast, gdy zajdzie dowolny z poniższych warunków:

1. **Tor czasu dotarł do końca:**
   - żeton czasu wszedł na ostatnie pole toru czasu, **ALBO**
   - żeton czasu **opuścił** pole z żetonem procedury alarmowej.
   - _Skutek:_ zespół szybkiego reagowania eliminuje wszystkich ludzi w bazie — każda postać w bazie **poza** postaciami zamkniętymi w Izolatce ginie (niezależnie od obowiązującego planu awaryjnego).
2. **Zniszczenie bazy (Autodestrukcja):**
   - żeton czasu wszedł na pole z **czerwonym** żetonem autodestrukcji (lub żeton autodestrukcji był na ostatnim polu toru czasu podczas sprawdzania końca gry).
   - _Skutek:_ baza ulega zniszczeniu — wszystkie postacie w bazie (w tym zamknięte w Izolatce) oraz nocni łowcy giną.
3. **Brak aktywnych postaci w bazie (przedwczesny koniec):**
   - ostatnia żyjąca postać w bazie (nie licząc postaci już zamkniętych w Izolatce) umiera, zamyka się w Izolatce, ucieka do Bunkra lub ucieka w kapsule SWC.
   - _Skutek:_
     - jeśli autodestrukcja jest aktywna → przesuń żeton czasu na pole z żetonem autodestrukcji i rozpatrz zniszczenie bazy,
     - jeśli autodestrukcja jest nieaktywna → przesuń żeton czasu na ostatnie pole toru czasu i rozpatrz koniec toru czasu.

---

## 2. Kolejność sprawdzania zwycięstwa (Kreator Zakończenia Gry)

Każdy gracz musi spełnić **wszystkie 3 warunki**, aby wygrać:

1. **Przeżycie** (bezpieczna lokalizacja + przetrwanie planu awaryjnego),
2. **Pomyślne Ostateczne Skanowanie**,
3. **Realizacja wybranej karty celu**.

### Krok 1: Obowiązujący plan awaryjny

- Odsłoń zakryty żeton obowiązującego planu awaryjnego (leżący za torem czasu).
- Rozpatrz jego efekt dla ocalałych postaci w zależności od ich lokalizacji końcowej:
  - `isolation` (Izolatka — tylko jeśli baza nie została zniszczona),
  - `css` (kapsuła SWC),
  - `bunker` (Bunkier).
- Postacie wyeliminowane przez plan awaryjny natychmiast przegrywają (pomijają kolejne kroki).

### Krok 2: Ostateczne Skanowanie (dla każdego żywego gracza)

```ts
type FinalScanInput = {
  hasLarvaOnBoard: boolean;
  /** Wszystkie karty gracza: ręka + stos akcji + stos odrzuconych */
  hasInfectedContaminationCard: boolean;
  /** Czy wśród 4 dobranych kart po przetasowaniu wszystkich kart jest dowolna karta skażenia (zarażona LUB nie) */
  drewAnyContaminationInTop4: boolean;
};

type FinalScanResult = "survived" | "died_step_b";

function resolveFinalScan(input: FinalScanInput): FinalScanResult {
  // 1. Larwa na planszy postaci -> pomiń Krok A, przejdź od razu do Kroku B
  if (input.hasLarvaOnBoard) {
    return input.drewAnyContaminationInTop4 ? "died_step_b" : "survived";
  }

  // 2. Krok A: skanowanie wszystkich kart (ręka + stos akcji + odrzucone)
  // Jeśli brak jakiejkolwiek ZARAŻONEJ karty skażenia -> postać przeżywa
  if (!input.hasInfectedContaminationCard) {
    return "survived";
  }

  // 3. Krok B: przetasuj WSZYSTKIE karty akcji i skażenia gracza, dobierz 4 wierzchnie.
  // Obecność choćby 1 karty skażenia (ZARAŻONEJ LUB NIEZARAŻONEJ) oznacza śmierć.
  return input.drewAnyContaminationInTop4 ? "died_step_b" : "survived";
}
```

### Krok 3: Weryfikacja celów

- Sprawdzana wyłącznie dla postaci, które przeżyły Kroki 1 i 2.

- Kluczowe reguły weryfikacji wybranych celów:

- „Twoja postać przeżyje jako jedyna”: żadna inna postać nie może przeżyć po Kroku 2.

- „Nikt z ocalałych z Nemesis nie może przeżyć”: dotyczy klas survivor, rabbit, medic oraz wszystkich postaci z bazowego Nemesis i dodatku Pokłosie.

- „Wysłanie sygnału”: wymaga znacznika wysłanego sygnału (akcja pomieszczenia w Pokoju łączności).

- „Odkrycie słabości”: liczy się wyłącznie to, czy dana karta słabości jest odkryta na koniec gry (nie ma znaczenia, kto ją przebadał).
