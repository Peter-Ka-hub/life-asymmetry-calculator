# Zasady pracy — Life Asymmetry Calculator

- Odpowiadaj po polsku. Nazwy plików, katalogów i identyfikatorów w kodzie zapisuj po angielsku.
- Jedynym źródłem wymagań dla `v1` jest `docs/SPEC_MVP.md`. Stosuj KISS i YAGNI — nie dodawaj funkcji spoza sekcji zakresu `v1` (np. `localStorage`, wielokryterialności, harmonogramów, backendu ani telemetrii).
- Trzymaj całą logikę obliczeniową w czystym TypeScript w `src/engine/` (bez zależności od Reacta i DOM) z użyciem `big.js` dla dokładnej arytmetyki dziesiętnej.
- Porównania, ranking, status limitów i znak przewagi wyznaczaj zawsze na niezaokrąglonych wartościach `big.js`; zaokrąglaj do pełnych `1 zł` wyłącznie w warstwie prezentacji.
- Każdą zmianę w `src/engine/` pokrywaj testami `Vitest` w `tests/` (przypadki `T1–T9` i niezmienniki `INV`). Nigdy nie wyłączaj ani nie osłabiaj testów.
- Używaj wyłącznie danych syntetycznych. Nie zapisuj prywatnych opisów decyzji, nie wysyłaj danych do sieci i nie dodawaj pamięci trwałej bez wyraźnej zgody właściciela.
- Przed zakończeniem zadania uruchom `npm test`, `npm run typecheck` (lub `tsc --noEmit`) oraz `npm run build` i podaj wynik.
- Nie wykonuj commitów, push, publikacji ani zmian w usługach zewnętrznych bez wyraźnego polecenia.
