# prod-booster

Aufgaben, Mahlzeiten und Einkaufslisten für einen Haushalt. Die App hat drei Bereiche, die getrennt geladen werden:

| Bereich | Adresse | Gerät | Zweck |
| --- | --- | --- | --- |
| Planung | `/planung/` | Desktop, Handy | Aufgaben, Mahlzeiten und Einkaufslisten anlegen und verschieben |
| Mobil | `/mobil/` | Handy | Einkaufsliste und Aufgaben abhaken |
| Info | `/info/` | Tablet | Dashboard, Tagesansicht der Mahlzeiten, Aufgaben |

Die Daten liegen in Supabase. Änderungen erscheinen sofort auf allen Geräten.

## Einrichten

1. Lege unter [supabase.com](https://supabase.com/dashboard) ein Projekt an.
2. Öffne dort den SQL Editor und führe die Dateien aus [`supabase/migrations`](supabase/migrations) der Reihe nach einmal aus.
3. Lege unter **Authentication > Users** mit **Add user** ein Konto an. Alle Geräte melden sich mit diesem einen Konto an.
   Jedes Konto sieht nur seine eigenen Daten. Neue Registrierungen kannst du in den Einstellungen von Authentication abschalten.
4. Kopiere `.env.example` nach `.env.local` und trage die Projekt-URL und den Publishable Key ein.
   Der Publishable Key darf öffentlich sein. Der Secret Key gehört nicht in diese App.

## Starten

Benötigt Node.js ab Version 22.18.

```sh
npm install
npm run dev              # http://localhost:5173
npm run dev -- --host    # auch für Handy und Tablet im selben WLAN
```

`npm run build` erzeugt in `dist/` reine statische Dateien. Sie laufen auf jedem statischen Hoster, auch in einem
Unterordner. Die beiden `VITE_…`-Variablen müssen beim Build gesetzt sein.

`npm test` prüft die Regeln für Zutaten und Automatik, `npm run typecheck` die Typen.

## Online

Jede Änderung auf `main` wird geprüft und über GitHub Pages veröffentlicht:
<https://runranger.github.io/prod-booster/>. Die Supabase-Adresse steht dafür in
[`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## Presets

Presets sind wiederverwendbare Mahlzeiten mit Zutaten. Du verwaltest sie in der Planung unter **Presets** und wählst sie
beim Anlegen einer Mahlzeit aus. Das Herz in der Planung und in der Tagesansicht im Info-Bereich merkt ein Gericht als
Preset. Ein zweiter Tipp entfernt es wieder. Zugeordnet wird über den Namen.

## Gerichte vorschlagen

Beim Anlegen und Bearbeiten einer Mahlzeit schlägt eine KI schnelle oder normale Gerichte vor. **Übernehmen** füllt nur das
Formular aus, gespeichert wird erst mit **Speichern**. Regeln, die immer gelten sollen, und die Portionen stehen in der
Planung unter **Einstellungen**.

Der Schlüssel liegt nur in Supabase, in der Funktion [`suggest-meals`](supabase/functions/suggest-meals). Sie antwortet nur
angemeldeten Nutzern und höchstens 20-mal am Tag für das ganze Projekt. Das Limit steht in der Funktion `claim_ai_request`
in `supabase/migrations`. An den Anbieter gehen nur Grundregeln, Wünsche, Portionen und Zubereitungszeit.

Einstellungen unter **Edge Functions > Secrets**:

| Name | Bedeutung |
| --- | --- |
| `AI_API_KEY` | Schlüssel des Anbieters. Pflicht. |
| `AI_PROVIDER` | `gemini` (Standard) oder `openai-compatible` für OpenAI, Mistral, OpenRouter und andere |
| `AI_MODEL` | Modell. Bei Gemini ist `gemini-3.8-flash` voreingestellt, sonst Pflicht. |
| `AI_BASE_URL` | Nur für `openai-compatible`, z. B. `https://api.mistral.ai/v1` |

## Darstellung

Hell oder dunkel folgt der Einstellung des Geräts. Der Knopf in jedem Bereich wechselt zwischen Automatisch, Hell und
Dunkel. Die Wahl steht im `localStorage` und gilt auf diesem Gerät für alle Bereiche.

## So verhält sich der Info-Bereich

- 30 Minuten vor einer Mahlzeit erscheint die Tagesansicht, egal welche Seite gerade offen ist.
- Eine Stunde nach Beginn der Mahlzeit kommt die zuletzt aufgerufene Seite zurück.
- Wer selbst navigiert, schaltet die Automatik bis zur nächsten Mahlzeit ab. Abgehakte Mahlzeiten lösen nicht aus.
- Die URL ändert sich nie. Die letzte Seite steht im `localStorage` und ist nach einem Neustart wieder da.
- Ein von Hand gewählter Tag springt am nächsten Kalendertag auf „heute“ zurück.

Beide Zeiten stehen in [`client/info/state.ts`](client/info/state.ts).

## Aufbau

- `client/planung`, `client/mobil`, `client/info`: je ein Bereich mit eigener HTML-Seite. Sie importieren nie voneinander; ein Test prüft das.
- `client/common`: Anmeldung, Supabase-Zugriff, Live-Abgleich und gemeinsame Bedienelemente.
- `shared`: Datumsrechnung und Zutaten ohne Abhängigkeit zum Browser.
- `supabase/migrations`: Datenbankschema.
