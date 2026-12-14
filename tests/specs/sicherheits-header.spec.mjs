// Sicherheits-Header wie auf hafenmeister.jorven.de: tests/server.mjs setzt _site/_headers
// (tools/sicherheits-header.mjs). Alle anderen Browser-Tests laufen dadurch schon unter der CSP und
// scheitern bei jedem Verstoß (Konsolenfehler). Dieser Test prüft, dass die Header ankommen und dass
// die CSP wirklich sperrt, was sie sperren soll.
import { test, expect } from '../helpers.mjs';

// Header hängen nicht vom Gerät ab
test.skip(({ projekt }) => !['handy', 'pc'].includes(projekt), 'nur Handy und PC');

test('Spielseite kommt mit CSP und läuft ohne Verstoß', async ({ page, problems }) => {
  const verstoesse = [];
  await page.exposeFunction('meldeVerstoss', (t) => verstoesse.push(t));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation',
    (e) => window.meldeVerstoss(`${e.violatedDirective} ${e.blockedURI}`)));
  const antwort = await page.goto('./');
  const h = antwort.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['cross-origin-opener-policy']).toBe('same-origin');
  await page.waitForFunction(() => window.hafenmeister && window.hafenmeister.time > 0.5, null, { timeout: 45_000 });
  await page.waitForTimeout(1500);
  expect(verstoesse).toEqual([]);
  expect(problems).toEqual([]);
});

test('CSP sperrt Inline-Skripte ohne Hash', async ({ page }) => {
  await page.goto('./');
  const ergebnis = await page.evaluate(async () => {
    const gesperrt = [];
    document.addEventListener('securitypolicyviolation', (e) => gesperrt.push(e.violatedDirective));
    // Inline-Skript ohne Hash
    const s = document.createElement('script');
    s.textContent = 'window.__csp_lauf = true;';
    document.body.appendChild(s);
    // eval lässt sich hier nicht prüfen (page.evaluate läuft an der CSP vorbei); dass script-src
    // kein 'unsafe-eval' enthält, prüft tests/sicherheits-header.test.mjs.
    await new Promise((r) => setTimeout(r, 200));
    return { lief: window.__csp_lauf === true, gesperrt };
  });
  expect(ergebnis.lief, 'Inline-Skript ohne Hash darf nicht laufen').toBe(false);
  expect(ergebnis.gesperrt.some((d) => d.startsWith('script-src'))).toBe(true);
});

test('_headers selbst wird nicht ausgeliefert', async ({ request }) => {
  const r = await request.get('./_headers');
  expect(r.status()).toBe(404);
});
