# Life Asymmetry Calculator

Prosty, lokalny kalkulator asymetrii decyzji pomagający ocenić potencjalny zysk, ryzyko straty, twarde limity bezpieczeństwa, koszt alternatywny oraz próg zmiany wniosku — w pełnych złotówkach (`zł`).

## Stos technologiczny

- **UI:** Vite + React + TypeScript
- **Silnik obliczeniowy:** czysty TypeScript + `big.js` (bez zależności od DOM)
- **Testy:** Vitest

## Szybki start

```bash
npm install
npm run dev        # lokalny serwer deweloperski
npm test           # testy silnika (T1–T9 i niezmienniki)
npm run build      # statyczny build produkcyjny (dist/)
```

## Struktura projektu

```text
├── AGENTS.md              # Reguły pracy nad kodem
├── docs/
│   └── SPEC_MVP.md        # Jedna zwięzła specyfikacja v1 (reguły, kontrakt, testy)
├── src/
│   ├── engine/            # Czysta logika obliczeń, limitów, progów i symulacji
│   ├── examples/          # Gotowe, edytowalne przykłady syntetyczne
│   └── ui/                # Jednoekranowy interfejs split-view
└── tests/                 # Testy automatyczne Vitest
```

## Publikacja (Cloudflare Pages i GitHub Pages)

Aplikacja jest w 100% statycznym buildem (katalog `dist/`), bez backendu i bez wymagań serwerowych.

- **Polecenie builda:** `npm test && npm run typecheck && npm run build`
- **Katalog wyjściowy:** `dist`
- **Ścieżka bazowa (`VITE_BASE_PATH`):**
  - domyślnie `./` — ten sam build działa zarówno pod subdomeną, jak i w podkatalogu (np. `/<nazwa-repo>/` na GitHub Pages),
  - dla dedykowanej subdomeny można ustawić `VITE_BASE_PATH=/`.
- **Cloudflare Pages:** połącz repozytorium, ustaw polecenie builda powyżej, katalog `dist` (opcjonalnie `VITE_BASE_PATH=/`); nagłówki bezpieczeństwa i CSP są dostarczane automatycznie z `public/_headers`.
- **GitHub Pages:** gotowy workflow `.github/workflows/deploy-pages.yml` buduje i publikuje aplikację po wypchnięciu zmian na gałąź `main` (w ustawieniach repozytorium włącz *Settings → Pages → Source: GitHub Actions*).

## Prywatność i zastrzeżenie

- Wszystkie obliczenia działają **w 100% lokalnie w przeglądarce (in-memory)** — bez backendu, kont, analityki, plików cookie i zapisu w `localStorage`.
- Aplikacja porządkuje założenia użytkownika i nie stanowi porady finansowej, prawnej ani medycznej.
