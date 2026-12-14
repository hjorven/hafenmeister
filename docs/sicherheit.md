# Sicherheit: GitHub Actions und Sicherheits-Header

Stand: 14.11.2026. Status: gebaut (Audit C07, Paket P08-Rest).

## Regeln für alle Workflows in `.github/workflows/`

1. **Keine Rechte auf Workflow-Ebene.** Jeder Workflow beginnt mit `permissions: {}`. Jeder Job nennt selbst, was er braucht:
   - `pages.yml`: Build nur `contents: read`; nur der Deploy-Job hat `pages: write` und `id-token: write`.
   - `roadmap.yml`: der eine Job hat `contents: write`, weil er die Übersicht auf `main` committet.
   - `tests.yml`, `secret-scan.yml`: nur `contents: read`; der Sammel-Check `spiel` hat gar keine Rechte.
2. **Actions auf Commit-SHAs gepinnt**, die Version steht als Kommentar dahinter, zum Beispiel
   `actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0`. Ein Tag wie `@v4` kann nachträglich umgehängt werden, ein SHA nicht.
3. **`persist-credentials: false`** beim Checkout überall, wo nicht gepusht wird. Nur `roadmap.yml` behält das Token, weil es pusht.
4. **`timeout-minutes`** an jedem Job.
5. **Keine `${{ ... }}`-Ausdrücke aus fremden Eingaben** (PR-Titel, Branch-Namen, Kommentare) direkt in `run:`. Heute stehen dort nur feste Matrix-Werte und Job-Ergebnisse.

## Neue Action oder neue Version einbinden

SHA zu einem Tag holen (bei annotierten Tags zeigt `^{}` auf den Commit):

```bash
git ls-remote https://github.com/actions/checkout 'refs/tags/v4.4.0' 'refs/tags/v4.4.0^{}'
```

Die letzte Zeile ist der Commit. Eintragen als `uses: <owner>/<name>@<SHA> # <Tag>`.

Dependabot (`.github/dependabot.yml`) schlägt einmal im Monat einen gesammelten PR mit neuen SHAs für Minor- und Patch-Versionen vor. Major-Sprünge (zum Beispiel `checkout` v4 auf v5) macht ein Thread bewusst von Hand und prüft danach Pages und Roadmap-Action.

## Secret-Scan

`secret-scan.yml` lädt `gitleaks` in fester Version, prüft die SHA-256-Summe und durchsucht die ganze Git-Historie: bei jedem Pull Request, bei jedem Push auf `main`, montags früh und per Hand. (Pages läuft seit 14.11.2026 gebündelt mit 10 Minuten Sammelpause nach Merges und alle 30 Minuten, die Roadmap-Übersicht alle 30 Minuten, Tests nur bei Pull Requests und nachts, siehe [veroeffentlichen.md](veroeffentlichen.md) und [tests.md](tests.md).) Gefundene Werte erscheinen im Log geschwärzt.

Bei einem Fund:

1. Echter Schlüssel: sofort beim Anbieter sperren und neu ausstellen. Aus der Historie löschen allein reicht nicht, der Wert ist schon öffentlich.
2. Falscher Alarm (zum Beispiel Testdaten): den `Fingerprint` aus dem Log als eigene Zeile in `.gitleaksignore` im Hauptordner eintragen.

gitleaks auf eine neue Version heben: Version und Summe aus `gitleaks_<version>_checksums.txt` des Releases in `GITLEAKS_VERSION` und `GITLEAKS_SHA256` eintragen.

## Sicherheits-Header der Spielseite (CSP)

Stand: 14.12.2026. Status: gebaut.

**Wo gelten sie?** Das Spiel wird an zwei Stellen ausgeliefert:

| Adresse | Technik | Eigene Header |
|---|---|---|
| https://hafenmeister.jorven.de | Cloudflare Worker mit statischen Dateien (`wrangler.jsonc`, Workers Builds bei jedem Push auf `main`) | ja, über `_site/_headers` |
| https://hjorven.github.io/hafenmeister/ | GitHub Pages (`pages.yml`) | nein, GitHub Pages kann keine Header setzen |

**Woher kommen sie?** `tools/build-pages.sh` ruft `node tools/sicherheits-header.mjs _site` auf und schreibt `_site/_headers`. Cloudflare liest die Datei und setzt die Header auf jede Antwort, ausgeliefert wird sie nicht. Die Datei liegt nicht im Repo, sie entsteht bei jedem Bau neu.

**Content-Security-Policy:** nur eigene Dateien (`default-src 'self'`). Inline-Skripte (die Importmaps der Seiten, das Startskript der Pixel-Fassung) bekommen keinen Freibrief, sondern ihren SHA-256-Wert, der bei jedem Bau neu berechnet wird. Eine geänderte Importmap bricht die CSP also nicht. Ausnahmen mit Grund stehen als Kommentar in `tools/sicherheits-header.mjs`:

- `style-src 'unsafe-inline'`: viele Module setzen Stile zur Laufzeit (style-Attribute, `<style>` mit `textContent`). Stile führen keinen Code aus.
- `img-src`, `connect-src` und `media-src` mit `data:` und `blob:`: Symbole als data:-SVG, Fotos und Postkarten als data:-JPEG, Fotomodus und Wochenhafen holen Bilder per `fetch` als Blob, Spielstand-Export als Blob.
- `frame-ancestors 'none'`: niemand darf das Spiel in einen Rahmen laden.

Dazu kommen `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Resource-Policy: same-site` (andere Seiten unter jorven.de dürfen Bilder einbinden).

**Was die Zone jorven.de schon setzt** (Cloudflare-Dashboard, Transform Rule "Baseline security headers" und HSTS, Stand 14.12.2026): `Strict-Transport-Security` (1 Jahr, mit Subdomains), `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy: geolocation=(), camera=(), microphone=(), interest-cohort=()`. Diese Regel überschreibt gleichnamige Header aus `_headers`; die Werte sind gleich gewählt.

**Prüfen:** `tests/server.mjs` setzt dieselben Header wie Cloudflare. Damit läuft jeder Browser-Test unter der echten CSP, ein Verstoß erscheint als Konsolenfehler und lässt den Test scheitern. Eigene Prüfungen: `tests/sicherheits-header.test.mjs` (ohne Browser) und `tests/specs/sicherheits-header.spec.mjs`. Zum Vergleich ohne Header: `HM_OHNE_HEADER=1`.

Header auf der echten Seite ansehen:

```bash
curl -sI https://hafenmeister.jorven.de/ | grep -iE 'content-security|x-content|referrer|cross-origin|x-frame|strict-transport|permissions'
```

**Neue Quelle nötig?** Zum Beispiel eine fremde Adresse für `fetch`: in `csp()` in `tools/sicherheits-header.mjs` die passende Zeile erweitern, mit Grund als Kommentar. Nie `'unsafe-inline'` oder `'unsafe-eval'` in `script-src`; der Test verbietet das.

## Nicht in diesem Paket

`SECURITY.md` mit Meldeweg (sobald das Spiel öffentlich genutzt wird) und das Sicherheitsreview vor dem Online-Start (C08, P58) bleiben offen, siehe [roadmap.md](roadmap.md).
