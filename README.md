# prod-booster

Aufgaben, Mahlzeiten und Einkaufslisten für einen Haushalt. Die App hat drei Bereiche, die getrennt geladen werden:

| Bereich | Adresse | Gerät | Zweck |
| --- | --- | --- | --- |
| Planung | `/planung/` | Desktop, Handy | Aufgaben, Mahlzeiten, Einkaufslisten und Bestand pflegen |
| Mobil | `/mobil/` | Handy | Einkaufsliste und Aufgaben abhaken, Bestand pflegen |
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

## Bestand

Der Bestand steht in Planung und Mobil und lässt sich dort jederzeit von Hand ändern. Artikel kommen auf drei Wegen dazu:
von Hand, aus einem Kassenbon (Foto, Screenshot oder PDF) oder aus einem Foto vom Vorrat. Erkannte Artikel lassen sich vor
dem Übernehmen ändern und abwählen. Ein Kassenbon zählt Mengen dazu, ein Foto ersetzt sie; beides ist umstellbar.

- Wer eine Mahlzeit im Info-Bereich abhakt, zieht ihre Zutaten vom Bestand ab. Zurücknehmen gibt sie wieder dazu.
- Ist danach etwas aufgebraucht oder die Menge nicht vergleichbar, fragt der Info-Bereich nach: **Ist leer** oder **Noch da**.
- Neue Einkaufslisten schlagen nur vor, was fehlt. Eine geöffnete Liste in der Planung zeigt, was für die nächsten 7 Tage
  weder im Bestand noch auf der Liste steht. **Habe ich** trägt eine Zutat in den Bestand ein.
- Eine neue Liste bietet an, was auf früheren Listen offen geblieben ist. Ausgewähltes wandert von dort auf die neue Liste.
  Vorausgewählt ist alles außer Listen, deren Einkaufsaufgabe noch ansteht.
- Verrechnet wird über den Namen und die Einheit. g und kg sowie ml, cl und l werden umgerechnet, Packungen und Gramm nicht.

### Haltbarkeit

Beim Erfassen bekommt jeder Artikel ein grobes MHD. Ein auf dem Foto lesbares Datum gilt, sonst wird geschätzt; Schätzungen
sind mit „ca.“ gekennzeichnet und lassen sich überschreiben. Lang Haltbares bleibt ohne Datum. Hat ein Artikel mehrere
Packungen, zählt das früheste Datum. Die Schätzwerte für Eingaben von Hand stehen in [`shared/expiry.ts`](shared/expiry.ts).

Der Mahlzeiten-Dialog zeigt, was am gewählten Tag noch gut ist und in den vier Tagen danach abläuft. Presets, die davon etwas
verbrauchen, stehen oben. Vorschläge verwenden es bevorzugt; das Häkchen dort schaltet das für dieses Gerät ab. Was früher
geplante, noch nicht abgehakte Mahlzeiten verbrauchen, ist schon abgezogen: Bleibt ein Rest, zählt nur der. Lässt sich die
Menge nicht verrechnen, gilt der Artikel als verbraucht.

## Tage streichen

Das × an einem Tag in der Wochenansicht streicht ihn, das + holt ihn zurück. Einträge bleiben gespeichert. Mahlzeiten
gestrichener Tage zählen nicht für Einkaufslisten und erscheinen nicht im Info-Bereich.

## Offene Aufgaben

Was an früheren Tagen offen geblieben ist, steht in Mobil und Info zusätzlich bei **Heute**, mit dem Hinweis „offen seit …“.
Der geplante Tag ändert sich dadurch nicht. Abgehakt verschwindet die Aufgabe aus **Heute** und bleibt an ihrem Tag erledigt.

## Gerichte vorschlagen

Beim Anlegen und Bearbeiten einer Mahlzeit schlägt eine KI schnelle oder normale Gerichte vor. **Übernehmen** füllt nur das
Formular aus, gespeichert wird erst mit **Speichern**. Regeln, die immer gelten sollen, und die Portionen stehen in der
Planung unter **Einstellungen**.

Zu jedem Vorschlag gehört eine kurze Kochanleitung. Sie wird mit der Mahlzeit und mit dem Preset gespeichert und öffnet sich
als Popup, in der Planung und in der Tagesansicht im Info-Bereich. In der Planung lässt sie sich ändern oder selbst schreiben.

## KI einrichten

Der Schlüssel liegt nur in Supabase, für die Funktionen [`suggest-meals`](supabase/functions/suggest-meals) und
[`scan-stock`](supabase/functions/scan-stock). Sie antworten nur angemeldeten Nutzern und zusammen höchstens 20-mal am Tag für
das ganze Projekt. Das Limit steht in der Datenbankfunktion `ai_daily_limit`. Den Verbrauch zeigt die Planung unter
**Einstellungen**.

An den Anbieter gehen bei Vorschlägen nur Grundregeln, Wünsche, Portionen, Zubereitungszeit
und, wenn eingeschaltet, bald ablaufende Artikel. Beim Auslesen gehen die
Bilder oder PDFs und die Namen der Artikel im Bestand dorthin. Die App speichert die Bilder nicht.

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
- Zur eingetragenen Uhrzeit läutet es eine Minute lang. Das Popup schaltet den Ton aus.
- Wer selbst navigiert, schaltet die Automatik bis zur nächsten Mahlzeit ab. Abgehakte Mahlzeiten lösen nicht aus.
- Die URL ändert sich nie. Die letzte Seite steht im `localStorage` und ist nach einem Neustart wieder da.
- Ein von Hand gewählter Tag springt am nächsten Kalendertag auf „heute“ zurück.
- Nach 5 Minuten ohne Eingabe lädt die Seite neu und zeigt wieder dieselbe Ansicht. Ohne Verbindung oder bei offenem Popup
  wartet sie weitere 5 Minuten.

Die Zeiten stehen in [`client/info/state.ts`](client/info/state.ts), [`client/info/alarm.ts`](client/info/alarm.ts) und
[`client/info/reload.ts`](client/info/reload.ts).

Browser sperren Ton, bis jemand einmal auf die Seite getippt hat. Auf einem Gerät im Dauerbetrieb, etwa einem Raspberry Pi,
hebt der Chromium-Schalter `--autoplay-policy=no-user-gesture-required` das auf.

## Aufbau

- `client/planung`, `client/mobil`, `client/info`: je ein Bereich mit eigener HTML-Seite. Sie importieren nie voneinander; ein Test prüft das.
- `client/common`: Anmeldung, Supabase-Zugriff, Live-Abgleich und gemeinsame Bedienelemente.
- `shared`: Datumsrechnung und Zutaten ohne Abhängigkeit zum Browser.
- `supabase/migrations`: Datenbankschema.
