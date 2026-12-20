// Leitet auf die bahn.de-Verbindungssuche weiter. bahn.de braucht dafür die
// internen Orts-IDs (soid/zoid), sonst bleibt die Suche leer. Die IDs holen wir
// über die Ortssuche von bahn.de.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

export async function findPlace(q) {
  const u = `https://www.bahn.de/web/api/reiseloesung/orte?suchbegriff=${encodeURIComponent(q)}&typ=ALL&limit=5`
  const r = await fetch(u, {headers: {'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'de'}})
  if (!r.ok) throw new Error(`orte ${r.status}`)
  const list = await r.json()
  const p = list[0]
  if (!p) throw new Error(`kein Ort für ${q}`)
  return {name: p.name, id: p.id, eva: p.extId, type: p.type}
}

export function bahnUrl(a, b, when) {
  const ST = p => (p.type === 'ST' ? 'ST' : 'ADR')
  const q = new URLSearchParams({
    sts: 'true', so: a.name, zo: b.name, kl: '2', r: '13:16:KLASSENLOS:1',
    soid: a.id, zoid: b.id, sot: ST(a), zot: ST(b), soei: a.eva || '', zoei: b.eva || '',
    hd: when, hza: 'D', hz: '[]', ar: 'false', s: 'true', d: 'false',
    vm: '00,01,02,03,04,05,06,07,08,09', fm: 'false', bp: 'false', dlt: 'false', dltv: 'false',
  })
  return 'https://www.bahn.de/buchung/fahrplan/suche#' + q.toString().replace(/\+/g, '%20')
}

export default async function handler(req, res) {
  const {from, to, t} = req.query
  const when = (t || new Date().toISOString()).slice(0, 19)
  const fallback = `https://www.bahn.de/buchung/fahrplan/suche#sts=true&so=${encodeURIComponent(from || '')}&zo=${encodeURIComponent(to || '')}&hd=${encodeURIComponent(when)}`
  try {
    const [a, b] = await Promise.all([findPlace(from), findPlace(to)])
    if (req.query.debug) return res.json({a, b, url: bahnUrl(a, b, when)})
    res.setHeader('Cache-Control', 'no-store')
    res.redirect(302, bahnUrl(a, b, when))
  } catch (e) {
    if (req.query.debug) return res.status(502).json({error: String(e.message || e)})
    res.redirect(302, fallback)
  }
}
