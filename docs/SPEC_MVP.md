# Specyfikacja MVP (v1) — Life Asymmetry Calculator

## 1. Cel i granice v1

Prosty, jednoekranowy kalkulator webowy (działający w 100% lokalnie w przeglądarce) do oceny codziennych decyzji w **pełnych złotówkach (`1 zł`)**. Pozwala w 1–3 minuty porównać `2–4` opcje, zobaczyć ryzyko straty obok średniej, odsiać warianty naruszające twarde limity i poznać dokładny próg zmiany decyzji.

**W zakresie v1:**
- `1` jednostka pieniężna: pełne złotówki (`1 zł`) + opcjonalna notatka pozafinansowa (czas, stres, relacje).
- `2–4` opcje: dokładnie `1` jawna baza (`isBase`, z wyborem czy jest realną opcją do wyboru) + `1–3` alternatywy.
- Tryb **Pewny wynik** (bez pytania o `%`) albo **Scenariusze** (`2–5` rozłącznych gałęzi, z opcjonalnym `%`).
- Twardy limit budżetu (`maxBudget`), limit maksymalnej straty (`maxAcceptableLoss`) oraz flaga szkody / weryfikacji.
- 3 opisowe klasy odwracalności (`Łatwa`, `Kosztowna`, `Trudna / nieodwracalna`).
- Wyniki na żywo: status blokad, średnia `EV` (lub zakres przy braku `%`), `P(strata)`, najgorszy wynik `L max`, `G/L` (tylko dla 2 gałęzi), koszt alternatywny `OC`, przewaga `Δ` oraz progi (`p*`, `nakład*`, próg limitu).
- `1` suwak „Co jeśli” działający na podglądzie (bez nadpisywania wpisanych danych), `3` gotowe przykłady syntetyczne, kopiowanie podsumowania tekstowego i natychmiastowe czyszczenie sesji.

**Poza zakresem v1 (odłożone do v1.1+ lub wykluczone):**
- Drugie kryterium ilościowe (`zł + h`), front Pareto, harmonogram wielookresowy (`schedule`), wartość końcowa `V(T)` i dyskretna liczba użyć `n*`.
- Tryb wspólnych stanów (`sharedStates` / `Q-09`), przedziały na wejściu, serie prób, drzewa `EVPI`, generator pakietów i automatyczne sugestie poprawy.
- Oznaczanie źródła per komórka (`DataSource`), `16` metryk `RN-03`, 3-zakładkowy interfejs, `localStorage`, eksport/import JSON, backend, konta, analityka i AI.

---

## 2. Osiem żelaznych reguł poprawności

1. **Jawna baza i brak fikcyjnego zera:** każda decyzja ma wskazaną bazę. Zaniechanie zachowuje własne koszty i ryzyko. Jeśli baza jest hipotetyczna (`isSelectable = false`), służy tylko jako punkt odniesienia i nie może wygrać ani tworzyć `OC`.
2. **Koszt alternatywny (`OC`) oddzielony od przewagi (`Δ`):** `OC(a)` to wynik najlepszej innej **potwierdzonej i wykonalnej** opcji `j*` (wraz z jej nazwą). Przewaga `Δ(a) = wynik(a) − wynik(j*)` jest niezmiennicza wobec zmiany bazy i nigdy nie odejmuje nakładu dwa razy.
3. **Średnia zawsze z profilem straty:** nigdy nie pokazuj `EV` w izolacji — zawsze obok `P(strata)` i najgorszego scenariusza. Mnożnik `G/L` licz wyłącznie dla dokładnie 2 gałęzi (`1` zysk `> 0`, `1` strata `< 0`, obie `p > 0`); dla straty `0` zwróć `Nieokreślone`, dla `≥ 3` gałęzi `Nie dotyczy`.
4. **Brak danych ≠ zero, bez zgadywania szans:** puste pole procentowe oznacza `Nieznane` (`null`), blokuje punktową `EV`, zachowuje zakres `[min, max]` oraz wylicza **próg `p*`** potrzebny do remisu (dla 2 gałęzi).
5. **Zakaz automatycznej normalizacji wag:** gdy podano procenty w scenariuszu, każda wartość musi być w `[0, 100]`, a ich suma musi wynosić dokładnie `100%` (w `big.js`). Odchylenie zgłasza błąd ze wskazaniem brakującej lub nadmiarowej wartości.
6. **Twarde limity i bezpieczeństwo ponad `EV`:** opcja naruszająca `maxBudget`, `maxAcceptableLoss` lub oznaczona jako `unacceptableHarm` zostaje **Wykluczona** niezależnie od wielkości zysku. Opcja `needsVerification` dostaje status **Wymaga sprawdzenia** i nie obciąża `OC` opcji potwierdzonych. Rzadkiego ryzyka (`0 < p < 0,01%`) nie wolno zerować przez zaokrąglenie (wyświetlaj `< 0,01%`).
7. **Brak kosztów utopionych i brak punktacji `0–100`:** model nie ma pola na wydatki poniesione w przeszłości (etykieta UI przypomina: *„wpisz wyłącznie przyszłe kwoty od dziś”*). Czynniki pozafinansowe i odwracalność pozostają opisowe — bez przeliczania na punkty.
8. **Dokładność przed zaokrągleniem:** wejście przyjmuje pełne `1 zł`, ale silnik liczy dokładnie w `big.js`. Remis występuje wyłącznie dla dokładnego `Δ = 0`. Jeśli dokładne `Δ ≠ 0`, lecz zaokrągla się do `0 zł`, UI zachowuje prawdziwy kierunek przewagi i wyświetla ostrzeżenie `Blisko progu` (np. `< 1 zł` / dokładną różnicę).

---

## 3. Kontrakt danych i zasady obliczeń

### Wejście (`DecisionInput`)
- `title: string` (opcjonalnie, domyślnie `"Moja decyzja"`)
- `horizonMonths: number | null` (liczba całkowita `> 0`; dla `> 24` pokazuj ostrzeżenie o pominięciu inflacji i wartości pieniądza w czasie)
- `maxBudget: number | null` (pełne `zł`, całkowite `≥ 0`)
- `maxAcceptableLoss: number | null` (pełne `zł`, całkowite `≥ 0`)
- `options: OptionInput[]` (od `2` do `4` opcji, dokładnie jedna z `isBase = true`):
  - `id: string`, `name: string`, `isBase: boolean`, `isSelectable: boolean`
  - `upfrontCost: number` (pełne `zł`, całkowite `≥ 0` — **raz na opcję**, ponoszone w `t = 0` przed rozstrzygnięciem scenariuszy)
  - `mode: 'certain' | 'scenarios'`
  - `scenarios: ScenarioInput[]` (`1` wiersz dla `certain`, `2–5` dla `scenarios`):
    - `id: string`, `label: string`
    - `outcome: number` (pełne `zł`, liczba całkowita ze znakiem: `+` korzyść/wpływ, `−` dodatkowy koszt/strata w tym scenariuszu)
    - `probability: string | null` (`null` = `Nieznane`; dla `certain` ignorowane i traktowane jako `100%`; dla `scenarios` w formacie dziesiętnym z `[0, 100]`)
  - `safetyFlag: 'ok' | 'unacceptableHarm' | 'needsVerification'` (domyślnie `'ok'`)
  - `reversibility: 'easy' | 'costly' | 'hard' | null`
  - `nonMonetaryNote: string`

### Wzory rdzenia (wykonywane w `big.js`)
- **Wynik netto gałęzi:** `net(a, i) = scenario.outcome − option.upfrontCost`.
- **Gałęzie osiągalne dla limitów:** wszystkie gałęzie o `probability > 0` albo `probability === null` (gałąź o dokładnym `p = 0%` nie wpływa na `EV` ani na limity).
- **Sprawdzenie limitów (w każdej osiągalnej gałęzi):**
  - `requiredCash(a) = max_i(max(upfrontCost, −net(a, i)))`. Jeśli `maxBudget !== null` i `requiredCash(a) > maxBudget` → opcja **Wykluczona** (deficyt `maxBudget − requiredCash(a)`).
  - `worstNetLoss(a) = max(0, −min_i(net(a, i)))`. Jeśli `maxAcceptableLoss !== null` i `worstNetLoss(a) > maxAcceptableLoss` → opcja **Wykluczona** (deficyt `maxAcceptableLoss − worstNetLoss(a)`).
  - `safetyFlag === 'unacceptableHarm'` → **Wykluczona**; `safetyFlag === 'needsVerification'` → **Wymaga sprawdzenia**.
- **Punkt odniesienia dla profilu straty:**
  - Gdy baza `b` ma wynik pewny (`V_b`): dla każdej gałęzi liczymy różnicę `x_i = net(a, i) − V_b`, z której wyznaczamy `P(strata)` (`x_i < 0`), `L max` (`max(0, −min x_i)`), `G max` (`max(0, max x_i)`) oraz `G/L` (w ścisłej dziedzinie 2 gałęzi). Dodatkowo zawsze pokazujemy absolutny najgorszy wynik `min_i(net(a, i))`.
  - Gdy baza `b` ma wiele scenariuszy (niepewna): profil straty każdej opcji liczymy względem `0 zł` na jej własnym `net(a, i)`, a przy porównaniu dwóch opcji niepewnych nie wyliczamy `P(A < B)` (jawna nota o braku wspólnych stanów).
- **Porównanie w puli potwierdzonych wykonalnych opcji (`feasibleConfirmed`):**
  - `OC(a)` i `Δ(a)` liczymy wyłącznie wśród opcji w `feasibleConfirmed` (z `isSelectable = true`). Jeśli w puli jest `< 2` opcje albo brakuje `EV`, `OC` przyjmuje status `Nie dotyczy` / `Nieznane`.
  - **4 konkluzje wyniku:** (1) *Prowadzi w średniej [Nazwa]* (język warunkowy, nigdy „Wybierz X”), (2) *Remis w średniej — decyduje ryzyko i preferencje*, (3) *Jedna potwierdzona opcja* / *Brak wykonalnych opcji*, (4) *Dane nie rozstrzygają — brak szans `%`* (z progiem `p*`).
- **Progi jednoparametrowe:**
  - `p*` dla opcji 2-gałęziowej przeciw liderowi (albo bazie, gdy brak szans `%`): dokładne `p* ∈ [0%, 100%]` lub status *Poza zakresem 0–100%*.
  - `upfrontCost*` przeciw liderowi: remis algebraiczny oraz pierwsza osiągalna ścisła przewaga w pełnych `zł` (np. remis `3 000 zł`, przewaga od `2 999 zł`; dla ułamka `2 999,50 zł` → przewaga od `2 999 zł`).
  - Próg budżetu/limitu dla opcji wykluczonych liczbowo (np. wymagany budżet `54 000 zł`).

---

## 4. Interfejs i UX (1 ekran)

- **Ekran startowy / pasek szablonów:** `Nowa decyzja` oraz 3 edytowalne przykłady syntetyczne w `zł`:
  1. *Projekt ryzykowny vs pewne usprawnienie* (`T1`),
  2. *Zakup biletu dziś vs czekanie na promocję* (`T4`),
  3. *Szybka korzyść vs ryzyko dla innych* (`T7`).
- **Układ:** na desktopie **split-view** (formularz po lewej, panel wyników + progi + suwak „Co jeśli” na żywo po prawej); na mobile (`360 px+`) przełącznik `Dane / Wynik`.
- **Progressive Disclosure:** sekcja „Limity, bezpieczeństwo i wyjście” jest domyślnie zwinięta dla prostych decyzji (pokazuje licznik aktywnych ustawień, gdy coś wpisano).
- **Język bez żargonu:** zamiast `b ∈ A`, `A dop`, `OC`, `Δ`, `EV` używaj etykiet: *Punkt odniesienia (dostępny do wyboru)*, *Najlepsza inna opcja*, *Przewaga*, *Średni wynik*, *Szansa straty*, *Najgorszy wynik*, *Wymagana szansa sukcesu*.
- **Suwak „Co jeśli”:** pozwala zmieniać 1 wybrany parametr (szansę `%` lub nakład początkowy w `zł`) na osobnej kopii podglądowej z wyraźnym banerem *„Podgląd symulacji (dane bazowe bez zmian)”* i przyciskiem *„Przywróć”*.
- **Eksport i prywatność:** przyciski `Kopiuj podsumowanie` (czysty tekst z bazą, limitami, głównymi miarami, progami i zastrzeżeniem) oraz `Wyczyść sesję` (z potwierdzeniem). Pełna obsługa klawiatury i poprawny kontrast.

---

## 5. Prywatność, bezpieczeństwo i wdrożenie

- **Zero wysyłki i zero zapisu trwałego:** brak żądań sieciowych z danymi użytkownika, brak `localStorage`/`sessionStorage`/cookies, brak parametrów decyzji w URL, brak telemetrii.
- **Konfiguracja statyczna:** w `vite.config.ts` ustaw ścieżkę bazową przez zmienną środowiskową (domyślnie `'./'`), aby ten sam build działał na subdomenie i w podkatalogu (np. `/asymetria/`).
- **Stopka:** stała nota o lokalnym przetwarzaniu oraz o tym, że narzędzie nie jest poradą finansową, prawną ani medyczną.

---

## 6. Zestaw testów automatycznych (`tests/engine.test.ts`)

Wszystkie poniższe przypadki (`T1–T9`) oraz niezmienniki muszą przechodzić w `Vitest`:

| ID | Scenariusz (w pełnych `zł`) | Oczekiwany wynik silnika |
|---|---|---|
| **T1** | Baza `C` (`0 zł`), `A` (`upfront 5 000`, `40%: +20 000`, `60%: 0`), `B` (`upfront 5 000`, pewne `+10 000`) | `EV(A) = +3 000`, `EV(B) = +5 000`, `P(strata A) = 60%`, `L max(A) = 5 000`, `G/L(A) = 3×`, `OC(A) = +5 000 (B)`, `Δ(A) = −2 000`. Progi: `p* = 25%` (`C`), `50%` (`B`), `upfrontCost* = 3 000` (ścisła przewaga `2 999`). Zmiana bazy `C → B` zmienia `G/L` na `1×` i `OC(A)` na `0`, ale zachowuje `Δ(A) = −2 000`. Dla `p = 49,998%`: `Δ = −0,40 zł` → nadal prowadzi `B` + flaga `Blisko progu`. |
| **T2** | Baza `B` (`0 zł`), `A` (`upfront 0`, `p = null`: `+6 000` lub `−1 500`) | `EV(A) = Nieznane`, zakres `[−1 500, +6 000]`, próg `p* = 20%` (dla `+3 000 / −1 500`: `p* = 33,33%`). Suma wag `40% + 45% = 85%` zwraca błąd walidacji bez normalizacji. |
| **T3** | Baza `C` (`0 zł`), `A` (pewne `+6 000`), `B` (`80%: +10 000`, `20%: −10 000`) | Bez limitu: remis w średniej (`+6 000`), `A`: `0%` straty (`G/L = Nieokreślone`), `B`: `20%` straty, `L max = 10 000`, `G/L = 1×`. Z `maxAcceptableLoss = 2 000`: `B` **Wykluczona** (deficyt `−8 000`) nawet po podniesieniu wygranej do `+1 000 000`. |
| **T4** | Baza `A` („Kup dziś”: `upfront 180`, pewne `0`), `B` („Czekaj”: `upfront 0`, `75%: −140`, `25%: −300`) | Remis `EV = −180 zł`. Względem `A`: `B` ma `P(strata) = 25%`, `L max = 120`, `G max = 40`, `G/L = 0,33×`, najgorszy wydatek `−300`. Dla `maxBudget = 250`: `B` **Wykluczona** (deficyt `−50`). |
| **T5** | Baza `B` („Brak kopii”: `98%: 0`, `2%: −5 000`), `A` („Kopia”: `upfront 120`, pewne `0`) | `EV(B) = −100`, `EV(A) = −120`, `Δ(A) = −20`, najgorsza strata spada z `5 000` do `120`. Przy `p = null`: `p* = 2,4%`. Dla `p = 0,005%`: prawdopodobieństwo nie zeruje się (`< 0,01%`) i limit `maxAcceptableLoss = 1 000` nadal wyklucza `B`. |
| **T6** | Baza `B` („Rezygnacja”: `upfront 0`, pewne `+500` zwrotu), `A` („Kontynuacja”: `upfront 300`, pewne `+1 000`) | `EV(A) = +700`, `EV(B) = +500`, `OC(A) = +500 (B)`, `Δ(A) = +200`. Brak pola kosztów historycznych gwarantuje niezależność od utopionych `2 000 zł`. |
| **T7** | Baza `C` (`0 zł`), `A` (`+10 000`, `unacceptableHarm`), `B` (`+8 000`, `needsVerification`) | `A` **Wykluczona** niezależnie od kwoty; `B` **Wymaga sprawdzenia** (nie obciąża `OC`); jedyna potwierdzona opcja to `C` (`OC = Nie dotyczy`). |
| **T8** | Hipotetyczna baza `0 zł` (`isSelectable = false`), `A` (`upfront 400`, `0`), `B` (`upfront 650`, `0`) | Baza nie uczestniczy w wyborze. Prowadzi `A` (`−400`), `OC(A) = −650 (B)`, `Δ(A) = +250` (mniejsza strata). |
| **T9** | 5 gałęzi (`−2 000: 30%`, `−500: 30%`, `0: 20%`, `+5 000: 15%`, `+30 000: 5%`) oraz test budżetu (`maxBudget = 35 000`, `upfront = 54 000`) | 5 gałęzi: `EV = +1 500`, `P(strata) = 60%`, `L max = 2 000`, `G/L = Nie dotyczy`. Budżet: opcja **Wykluczona** (deficyt `−19 000`, próg budżetu `54 000`). |

**Niezmienniki do pokrycia testami:**
- Monotoniczność: wzrost `upfrontCost` nie poprawia wyniku; wzrost `outcome` nie pogarsza wyniku; poprawa konkurenta nie zwiększa `Δ`.
- Symetria i kolejność: identyczne opcje mają identyczną ocenę; przestawienie opcji lub gałęzi nie zmienia wyniku.
- Gałąź `0%`: skończony wynik z `p = 0%` nie zmienia `EV` ani limitów.
- Błędy wejścia: ułamkowe `zł` (np. `10.5`), `upfrontCost < 0`, `p < 0` lub `p > 100`, suma `p ≠ 100%` oraz brak dokładnie jednej bazy zwracają czytelny błąd bez obliczeń.
- Determinizm: te same dane zawsze dają identyczny wynik.
