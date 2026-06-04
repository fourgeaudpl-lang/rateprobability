# Rate Probability · Monitor

Interface qui lit **rateprobability.com** (trajectoires de taux directeurs implicites :
Fed, BCE, BoJ, BoE, BoC, RBA) via un **proxy serverless** + un **dashboard** terminal.

## Pourquoi un proxy ?
Le navigateur seul ne peut pas lire le site (CORS + détection de bots). Le proxy
récupère le HTML **côté serveur**, le parse, et renvoie du JSON propre que le
dashboard consomme. Les données sont rendues dans le HTML du site (pas d'API
JSON), donc le proxy parse le tableau « Upcoming Meetings ».

## Structure
```
rateprobability/
├─ index.html        ← le dashboard (ouvrable seul, marche en démo)
├─ api/rates.js      ← le proxy serverless (l'endpoint /api/rates)
├─ package.json      ← dépendance cheerio
└─ README.md
```

## Déploiement (Vercel — 3 min)
1. Pousser ce dossier sur un repo GitHub.
2. Sur vercel.com → **New Project** → importer le repo → **Deploy**.
   Vercel détecte `api/rates.js` comme fonction serverless automatiquement.
3. Ton endpoint : `https://<ton-projet>.vercel.app/api/rates`
4. Teste-le dans le navigateur : il doit renvoyer `{ "ok": true, "meetings": [...] }`.

### Alternative locale
```bash
npm install
npx vercel dev          # sert le proxy + le front sur http://localhost:3000
```

## Brancher le dashboard
Deux options :
- **À chaud** : ouvre `index.html`, colle l'URL `/api/rates` dans le champ *Proxy* → *Connecter*.
- **En dur** : édite la constante `PROXY_URL` en haut du `<script>` dans `index.html`.

Sans proxy, le dashboard affiche un **snapshot de démo** (capturé le 4 juin 2026) —
il n'est jamais vide. En LIVE, auto-refresh toutes les 15 min (`REFRESH_MIN`).

## Si le proxy renvoie une erreur (anti-bot renforcé)
Un `fetch` simple suffit dans la plupart des cas (en-têtes navigateur déjà inclus).
Si le site renvoie une page de challenge JS, passe à un navigateur headless :

```js
// api/rates.js — remplacer fetchHtml par Playwright
const { chromium } = require("playwright-core");
const chromiumBin = require("@sparticuz/chromium");
async function fetchHtml(url){
  const browser = await chromium.launch({ args: chromiumBin.args, executablePath: await chromiumBin.executablePath() });
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  const html = await page.content();
  await browser.close();
  return html;
}
```
Dépendances : `playwright-core` + `@sparticuz/chromium`. Plus lourd, mais passe les
challenges. (Le parser `parseMeetings` reste identique.)

## Note
Informatif uniquement. Données market-implied (OIS), pas de live tick-by-tick,
maj quelques fois/jour côté source. Ne constitue pas un conseil en investissement.
Respecte les CGU et le robots.txt de la source ; cadence de requêtes raisonnable
(le cache CDN de 15 min y aide).
