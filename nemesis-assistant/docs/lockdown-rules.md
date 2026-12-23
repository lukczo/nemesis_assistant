# Nemesis: Lockdown — Referencja Zasad dla Implementacji

> Źródło prawdy dla logiki w `src/engine/`. Dokument zbiera twarde liczby, algorytmy i różnice względem bazowego _Nemesis_, na których łatwo o błędy implementacyjne.

---

## 1. Tor czasu, Zasilanie, Autodestrukcja i Procedura alarmowa

### Sektory i progi zasilania

- Baza dzieli się na 3 sektory (od strony toru czasu): `S-01`, `S-02`, `S-03`.
- **Czerwone progi zasilania** (1 symbol żetonu czasu): wywołują spadek zasilania **tylko**, gdy żeton czasu leży **czerwoną stroną** ku górze (zasilanie awaryjne nieaktywne). Przy niebieskiej stronie żetonu czasu czerwone progi są ignorowane.
- **Niebieskie progi zasilania** (2 symbole żetonu czasu): wywołują **bezwarunkowy** spadek zasilania niezależnie od strony żetonu czasu.
- **Zasilanie awaryjne** (sektor `S-03`): przywraca zasilanie wybranym sektorom, pozwala ponownie rozmieścić żetony zasilania i spowalnia spadek zasilania (odwrócenie żetonu czasu na niebieską stronę). Dodatkowe zasilanie można też włączyć w Generatorze.

### Efekty ciemności (sektor bez zasilania)

- **Spotkanie z nocnym łowcą:** na dobranym żetonie bierze się **dolną (większą) liczbę** zamiast górnej.
- **Karty ataku nocnych łowców i karty wydarzeń:** rozpatruje się dodatkowy efekt w ramce „w ciemności” (w ataku symbol nocnego łowcy nadal musi pasować do atakującego).

### Autodestrukcja

- Po aktywacji żeton autodestrukcji kładzie się **3 pola na prawo** od aktualnej pozycji żetonu czasu (między żetonami są dokładnie 2 puste pola).
- Odliczanie można przerwać w Generatorze, dopóki żeton autodestrukcji nie zostanie odwrócony czerwoną stroną ku górze (moment przełomowy: autodestrukcja nieunikniona).

### Procedura alarmowa (Centrum szybkiego reagowania)

- Pozycja żetonu na torze czasu: `Math.floor(aktualne_pole_czasu / 2)`.
- **Natychmiastowy efekt:** otwiera Izolatkę (postacie mogą się w niej zamykać, nawet jeśli żeton czasu nie stoi na białym polu).
- **Koniec gry:** gdy żeton czasu opuści pole z żetonem procedury alarmowej, gra natychmiast się kończy.
- Alternatywna akcja pomieszczenia (_Pozyskaj informacje_): dobierz 1 żeton planu awaryjnego z puli neutralnej.

### Przedwczesne zakończenie (brak aktywnych postaci w bazie)

- Jeśli ostatnia żyjąca postać w bazie (poza postaciami już zamkniętymi w Izolatce) umiera, zamyka się w Izolatce, ucieka do Bunkra albo ucieka w kapsule SWC:
  - aktywna autodestrukcja → przesuń żeton czasu na pole z żetonem autodestrukcji,
  - brak autodestrukcji → przesuń żeton czasu na ostatnie pole toru czasu.

---

## 2. Momenty przełomowe w grze

1. **Pierwsze spotkanie z nocnym łowcą:** gdy na planszy pojawi się pierwsza figurka nocnego łowcy dowolnego rodzaju (**jaja się nie liczą**), każdy gracz natychmiast wybiera 1 z 2 kart celów i odrzuca drugą zakrytą z gry; dopiero potem rozgrywa się spotkanie.
2. **Śmierć pierwszej postaci:** komputer natychmiast otwiera bramę główną (usuń żeton bramy głównej z planszy).
3. **Odblokowanie Izolatki.**
4. **Odwrócenie żetonu autodestrukcji czerwoną stroną ku górze** (autodestrukcja nieunikniona).

---

## 3. Ewakuacja: Kapsuły SWC i Bunkier

### Kapsuły SWC (System Wysyłki Cargo)

- **Warunek wejścia:** żeton czasu stoi na polu, pod którym leży dowolny żeton SWC, a pole danej kapsuły (`A`, `B` lub `C`) jest puste.
- **Po wejściu:** postać odrzuca wszystkie karty z ręki (automatyczny pas). Na postacie w kapsułach nie wpływają żadne efekty gry, chyba że zasada stanowi inaczej.
- **Rozpatrywanie żetonu SWC w fazie wydarzeń:**
  - `WYSTRZEL A` / `WYSTRZEL B` / `WYSTRZEL C` → ewakuuje się tylko postać w wskazanej kapsule (usuń figurkę z gry). Pozostałe postacie w innych kapsułach wracają do odpowiednich pomieszczeń SWC i otrzymują **1 głęboką ranę**.
  - `WYSTRZEL WSZYSTKIE` → wszystkie postacie w kapsułach ewakuują się.
  - `BRAK WYSTRZAŁU` → nikt się nie ewakuuje; wszystkie postacie w kapsułach wracają do odpowiednich pomieszczeń SWC i otrzymują **1 głęboką ranę**.

### Bunkier i Łazik

- Żeton łazika zaczyna obok pola wyjścia.
- Łazik można zdalnie sprowadzić do bazy lub odesłać akcją komputera.

---

## 4. Kolonia, Szmery, Drzwi i Ruch nocnych łowców

### Kolonia nocnych łowców (Faza wydarzeń — krok 10)

Po dobraniu 1 żetonu z woreczka:

- **Larwa:** usuń żeton z woreczka (odłóż obok planszy), dołóż do kolonii 1 żeton **dorosłego osobnika**.
- **Pełzacz:** usuń żeton z woreczka, dołóż do kolonii 1 żeton **reproduktora**.

### Szmery i efekt „Niebezpieczeństwo”

- **Brak rzutu na szmery:** wejście do pomieszczenia, w którym znajduje się już inna postać lub nocny łowca.
- **Drzwi vs szmery:** znacznik szmerów w korytarzu z zamkniętymi drzwiami obejmuje **cały** korytarz. Podczas spotkań drzwi są ignorowane.
- **Korytarze techniczne:** znacznik szmerów na polu korytarzy technicznych działa tak, jakby znajdował się w **każdym** wejściu do korytarzy technicznych na planszy.
- **Niebezpieczeństwo:** nie wykonuje się rzutu na szmery.
  - Jeśli w sąsiednich pomieszczeniach są nocni łowcy niezaangażowani w walkę → przesuń **wszystkich** do tego pomieszczenia (jeśli korytarz ma zamknięte drzwi, łowca niszczy drzwi zamiast wejść).
  - Jeśli nie ma takich łowców → umieść znacznik szmerów w każdym pustym (bez znacznika) korytarzu prowadzącym do tego pomieszczenia, wliczając korytarze techniczne (jeśli jest wejście).
- **Znacznik śluzu:** zastępuje brak szmeru/ciszę efektem „niebezpieczeństwa”.

### Ruch nocnych łowców i drzwi

- **Brak spotkania przy ruchu:** nocny łowca wchodzący z sąsiedniego pomieszczenia do pomieszczenia z postacią **nie wywołuje spotkania**.
- **Nieodkryte pomieszczenie:** wejście łowcy nie odkrywa kafelka pomieszczenia ani żetonu eksploracji.
- **Wejście do korytarza technicznego:** usuń figurkę łowcy z planszy i dołóż do kolonii losowy żeton tego samego rodzaju.
- **Zamknięte drzwi:** łowca nie przechodzi, tylko niszczy drzwi (leżący żeton; zniszczonych drzwi nie można ponownie zamknąć). Jeśli kilku łowców wychodzi jednocześnie tym samym korytarzem z zamkniętymi drzwiami, niszczą je i **wszyscy** zostają w pomieszczeniu.
- **Limit figurek dorosłych (8):** gdy trzeba umieścić dorosłego osobnika, a wszystkie 8 figurek jest na planszy, wszystkie dorosłe niezaangażowane w walkę wycofują się (figurki schodzą z planszy, ich żetony wracają do kolonii).
- **Limit żetonów drzwi:** przy braku wolnych żetonów gracz przenosi dowolny żeton niezniszczonych drzwi z planszy.

---

## 5. Spotkanie i Walka

### Przebieg spotkania

1. Odrzuć wszystkie znaczniki szmerów ze wszystkich korytarzy prowadzących do pomieszczenia (w tym z pola korytarzy technicznych, jeśli w pomieszczeniu jest wejście).
2. Dobierz 1 żeton nocnego łowcy z kolonii (górna liczba = sektor z zasilaniem, dolna = ciemność).

**Pusty żeton:** umieść znaczniki szmerów we wszystkich korytarzach prowadzących do pomieszczenia i włóż pusty żeton z powrotem do worka. Jeśli był to jedyny żeton w worku, dołóż z zapasu 1 żeton dorosłego osobnika, o ile jest dostępny. Rozstrzygnięcie kończy spotkanie.

### Kość walki (akcja strzału)

| Wynik na kości          | Efekt                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| Pudło                   | Chybiasz                                                                                   |
| Symbol larwy / pełzacza | **1 obrażenie**, tylko jeśli celem jest `larwa` lub `pełzacz` (inaczej pudło)              |
| Symbol dorosłego        | **1 obrażenie**, jeśli celem jest `larwa`, `pełzacz` lub `dorosły osobnik` (inaczej pudło) |
| 1 trafienie             | **1 obrażenie** (dowolny cel)                                                              |
| 2 trafienia             | **2 obrażenia** (dowolny cel)                                                              |

### Sprawdzenie obrażeń (wytrzymałość łowcy)

- Po zadaniu $\ge 1$ obrażenia dobierz 1 kartę ataku nocnego łowcy i sprawdź **wyłącznie** wartość na symbolu krwi (lewy górny róg).
- Jeśli `liczba_znaczników_obrażeń >= wartość_krwi`, łowca ginie.

### Atak nocnego łowcy (zaskoczenie, faza wydarzeń, ucieczka)

1. **Wybór celu:** postać w tym samym pomieszczeniu z **najmniejszą liczbą kart akcji na ręce** (remis = kolejność graczy).
   - Wyjątki: atak z zaskoczenia → inicjator spotkania; ucieczka → postać uciekająca.
2. **Karta ataku:** jeśli symbol na karcie odpowiada rodzajowi atakującego łowcy, rozpatrz efekt (+ efekt „w ciemności”, jeśli postać jest w ciemności). Jeśli symbol nie pasuje → atak chybia.
3. Podczas ataku **ignoruje się** symbol krwi w lewym górnym rogu karty.

### Niszczenie jaj

- Można użyć akcji strzału lub walki wręcz (postać **nie** musi być zaangażowana w walkę).
- Każde zadane obrażenie niszczy 1 jajo.
- Walka wręcz przeciwko jajom **nie** wymaga dobierania karty skażenia.

---

## 6. Laboratorium, Wiedza i Słabości

- **Obiekty badań:** żetony jaj (z Gniazda — pomieszczenie „I”), żetony zwłok postaci, żetony trucheł.
- **Kluczowa różnica vs bazowy _Nemesis_:** po przebadaniu obiekt jest **odrzucany** (nie kładzie się go na planszy laboratorium).
- **Progi Wiedzy (tor 1–8):** odkryte karty słabości aktywują się po osiągnięciu poziomów wiedzy **3**, **5** oraz **8**.
- **Warunek celu:** liczy się wyłącznie to, czy dana słabość jest odkryta na koniec gry (nie ma znaczenia, kto ją przebadał).

---

## 7. Akcje, Pomieszczenia i Przypadki Brzegowe (Edge Cases)

- **Karty skażenia:** znajdują się w stosie kart akcji, ale **nie są kartami akcji** — nie mogą opłacać kosztu żadnej akcji.
- **Blokady akcji pomieszczeń:** akcji pomieszczenia nie można wykonać, gdy postać jest **zaangażowana w walkę** lub w pomieszczeniu leży **znacznik awarii**.
- **Komputer:** znacznik awarii całkowicie wyłącza komputer w pomieszczeniu (traktuje się kafelek, jakby nie miał symbolu komputera).
- **Pomieszczenia specjalne:** są odkryte od startu gry, nie można w nich użyć karty „Przeszukanie”, ale mogą przyjmować znaczniki pożaru i awarii.
- **Skażone pomieszczenie:** użycie „Przeszukania” nakłada znacznik śluzu; w tym pomieszczeniu **nigdy** nie można umieścić znacznika awarii.
- **Gabinet chirurgiczny (_Zabieg chirurgiczny_):**
  1. Przeskanuj wszystkie karty skażenia (ręka + stos akcji + odrzucone) i usuń wszystkie **zarażone**.
  2. Usuń larwę z planszy postaci (jeśli obecna).
  3. Postać otrzymuje **1 powierzchowną ranę** i gracz **automatycznie pasuje**.
  4. Potasuj wszystkie swoje karty (ręka + odrzucone + stos) w nowy stos kart akcji.
- **Samoróbki:** nie można stworzyć samoróbki, jeśli jej karta nie jest dostępna, nawet przy posiadaniu komponentów.
- **Tryb kooperacyjny — Ambulatorium (_AutoDoc_):** dostarczenie żetonu zwłok do działającego Ambulatorium (brak awarii i brak nocnego łowcy) odradza postać na początku rundy (wszystkie powierzchowne rany usunięte, wszystkie głębokie rany stają się opatrzone).

---

## 8. Moduły opcjonalne (jeśli planowane w przyszłości)

### Powierzchnia Marsa (alternatywna strona planszy)

- Rzut na szmery na powierzchni wykonuje się kością powierzchni Marsa (`k12`).
- **Skrzyżowania:** nie przyjmują znaczników awarii ani pożaru; łączą się ścieżkami (bez numerów, bez znaczników szmerów); każde skrzyżowanie uznaje się za połączone ze wszystkimi obszarami.
- **Obszary:** działają jak korytarze techniczne połączone z 1 budynkiem (obszar `3` nie łączy się z żadnym budynkiem). Efekty odnoszące się wprost do „korytarzy technicznych” **nie** działają na obszary.

### Gra z Intruzami z bazowego _Nemesis_

- Usuń z puli karty słabości _Wrażliwość na ogień_ i _Wrażliwość na fosforany_.
- W Gnieździe kładzie się 5 żetonów jaj; pierwsza karta słabości jest zakryta.
- Odkryta karta słabości intruza działa dla wszystkich graczy **niezależnie od poziomu wiedzy**.
