// api/rates.js — Proxy serverless Vercel
// Récupère rateprobability.com CÔTÉ SERVEUR (pas de CORS, pas de blocage navigateur),
// parse le tableau "Upcoming Meetings" et renvoie du JSON propre.
//
// Endpoint déployé : https://<ton-projet>.vercel.app/api/rates
//
// Le parsing est POSITIONNEL (on repère la table par son en-tête, puis on lit
// les cellules dans l'ordre des colonnes). C'est volontairement insensible aux
// noms de classes CSS, donc plus résistant aux petits changements de design.

const cheerio = require("cheerio");

const SOURCE = "https://rateprobability.com/";

// Colonnes attendues, dans l'ordre :
// Next Meeting | Bank | Policy Rate | Probability | Hike/Cut | Δ vs Current (bps) | Implied Outcome

module.exports = async (req, res) => {
  // CORS ouvert : permet de l'appeler depuis n'importe quel front (y compris un artifact)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  // Le site se met à jour quelques fois par jour : cache CDN 15 min + revalidation.
  res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=3600");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  try {
    const html = await fetchHtml(SOURCE);
    const meetings = parseMeetings(html);

  if (!meetings.length) {
    res.status(502).json({
      ok: false,
      error:
        "Aucune ligne extraite — soit le site a changé de structure, soit il a renvoyé une page anti-bot. Voir README (option Playwright).",
      sourceLength: html.length,
    });
    return;
  }

  res.status(200).json({
    ok: true,
    source: SOURCE,
    fetchedAt: new Date().toISOString(),
    count: meetings.length,
    meetings,
  });
  } catch (e) {
    res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};

async function fetchHtml(url) {
  // En-têtes "navigateur réel" pour maximiser les chances de passer la détection de bots.
const r = await fetch(url, {
  headers: {
    "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Accept:
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,fr;q=0.8",
    Referer: "https://www.google.com/",
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "cross-site",
    "Sec-Fetch-User": "?1",
  },
});
  if (!r.ok) throw new Error("HTTP " + r.status + " depuis la source");
  return await r.text();
}

function clean(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

// Extrait le premier nombre (signé/décimal) d'une chaîne -> Number | null
function num(s) {
  if (s == null) return null;
  const m = String(s).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

function parseMeetings(html) {
  const $ = cheerio.load(html);

// 1) Trouver la bonne table : celle dont l'en-tête contient "Implied Outcome"
// (ou à défaut "Next Meeting").
let target = null;
  $("table").each((_, t) => {
    if (target) return;
    const head = clean($(t).find("thead").text()).toLowerCase();
    if (head.includes("implied outcome") || head.includes("next meeting")) {
      target = t;
    }
  });
  // Fallback : si aucune thead ne matche, prendre la table avec le plus de lignes.
if (!target) {
  let best = -1;
  $("table").each((_, t) => {
    const n = $(t).find("tbody tr").length;
    if (n > best) {
      best = n;
      target = t;
    }
  });
}
  if (!target) return [];

const out = [];
  $(target)
  .find("tbody tr")
  .each((_, tr) => {
    const cells = $(tr)
    .find("td,th")
    .toArray()
    .map((c) => clean($(c).text()));
    if (cells.length < 6) return;

        const [date, bank, policyRate, probability, hikeCut, deltaBps, impliedOutcome] =
          cells;

        const iso = (() => {
          const d = new Date(date);
          return isNaN(d) ? null : d.toISOString().slice(0, 10);
        })();

        out.push({
          date,
          dateISO: iso,
          bank,
          policyRate,
          probability,
          probabilityPct: num(probability),
          direction: clean(hikeCut).toLowerCase(),
          deltaBps: num(deltaBps),
          impliedOutcome: clean(impliedOutcome).toUpperCase(),
        });
  });

return out;
}

// Exports pour tests unitaires (n'affecte pas le handler Vercel par défaut).
module.exports.parseMeetings = parseMeetings;
module.exports.num = num;
