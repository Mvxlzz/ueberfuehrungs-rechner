// Echte Zugverbindungen (mit Zugnummer) über die Verbindungssuche von bahn.de.
import {findPlace, bahnUrl} from './bahn.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const hm = s => s ? s.slice(11, 16) : ''

export default async function handler(req, res) {
  const {from, to, t, dt} = req.query
  if (!from || !to) return res.status(400).json({error: 'Start oder Ziel fehlt'})
  const when = (t || new Date().toISOString()).slice(0, 19)
  try {
    const [a, b] = await Promise.all([findPlace(from), findPlace(to)])
    const body = {
      abfahrtsHalt: a.id, ankunftsHalt: b.id, anfrageZeitpunkt: when, ankunftSuche: 'ABFAHRT',
      klasse: 'KLASSE_2',
      produktgattungen: ['ICE', 'EC_IC', 'IR', 'REGIONAL', 'SBAHN', 'BUS', 'SCHIFF', 'UBAHN', 'TRAM', 'ANRUFPFLICHTIG'],
      reisende: [{typ: 'ERWACHSENER', ermaessigungen: [{art: 'KEINE_ERMAESSIGUNG', klasse: 'KLASSENLOS'}], alter: [], anzahl: 1}],
      schnelleVerbindungen: true, sitzplatzOnly: false, bikeCarriage: false, reservierungsKontingenteVorhanden: false,
      nurDeutschlandTicketVerbindungen: dt === '1', deutschlandTicketVorhanden: true,
    }
    const r = await fetch('https://www.bahn.de/web/api/angebote/fahrplan', {
      method: 'POST',
      headers: {'User-Agent': UA, 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json', 'Accept-Language': 'de', Origin: 'https://www.bahn.de', Referer: 'https://www.bahn.de/buchung/fahrplan/suche'},
      body: JSON.stringify(body),
    })
    if (!r.ok) throw new Error(`fahrplan ${r.status}: ${(await r.text()).slice(0, 200)}`)
    const j = await r.json()
    if (req.query.raw) { const v = j.verbindungen?.[0]; return res.json({keys: Object.keys(v || {}), abschnitt: v?.verbindungsAbschnitte?.[0] && Object.fromEntries(Object.entries(v.verbindungsAbschnitte[0]).filter(([k]) => k !== 'halte')), v: Object.fromEntries(Object.entries(v || {}).filter(([k]) => k !== 'verbindungsAbschnitte')) }) }
    const conns = (j.verbindungen || []).slice(0, 6).map(v => {
      const legs = (v.verbindungsAbschnitte || []).filter(s => s.verkehrsmittel?.typ !== 'WALK' && s.verkehrsmittel?.name).map(s => ({
        zug: s.verkehrsmittel.name, von: s.abfahrtsOrt, nach: s.ankunftsOrt,
        ab: hm(s.ezAbfahrtsZeitpunkt || s.abfahrtsZeitpunkt), an: hm(s.ezAnkunftsZeitpunkt || s.ankunftsZeitpunkt),
        abPlan: hm(s.abfahrtsZeitpunkt), anPlan: hm(s.ankunftsZeitpunkt),
      }))
      const first = v.verbindungsAbschnitte?.[0], last = v.verbindungsAbschnitte?.at(-1)
      const t0 = first?.abfahrtsZeitpunkt, t1 = last?.ankunftsZeitpunkt
      return {
        ab: hm(t0), an: hm(t1), abDatum: t0?.slice(0, 10), anDatum: t1?.slice(0, 10),
        dauerMin: t0 && t1 ? Math.round((new Date(t1) - new Date(t0)) / 60000) : null,
        umstiege: v.umstiegsAnzahl ?? Math.max(0, legs.length - 1),
        preis: v.angebotsPreis?.betrag ?? null, legs,
      }
    })
    res.setHeader('Cache-Control', 'public, s-maxage=300')
    res.json({von: a.name, nach: b.name, url: bahnUrl(a, b, when), conns})
  } catch (e) {
    res.status(502).json({error: String(e.message || e)})
  }
}
