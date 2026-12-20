const CAT = {JAM: 'Stau', ROAD_WORK: 'Baustelle', ROAD_CLOSURE: 'Sperrung'}

export default async function handler(req, res) {
  const key = process.env.TOMTOM_KEY
  if (!key) return res.status(503).json({error: 'nokey'})
  const {from, to, when} = req.query
  if (!from || !to) return res.status(400).json({error: 'Start oder Ziel fehlt'})
  try {
    const geo = async (q) => {
      const r = await fetch(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(String(q))}.json?key=${key}&limit=1&language=de-DE`)
      if (!r.ok) throw new Error('Adresssuche: HTTP ' + r.status)
      const p = (await r.json()).results?.[0]
      return p ? {lat: p.position.lat, lon: p.position.lon, label: p.address.freeformAddress} : null
    }
    const [a, b] = await Promise.all([geo(from), geo(to)])
    if (!a || !b) return res.status(404).json({error: 'Adresse nicht gefunden'})
    let dep = when ? new Date(String(when)) : null
    if (!dep || isNaN(dep) || dep < new Date(Date.now() + 60000)) dep = null
    const u = `https://api.tomtom.com/routing/1/calculateRoute/${a.lat},${a.lon}:${b.lat},${b.lon}/json?key=${key}` +
      `&traffic=true&travelMode=car&computeTravelTimeFor=all&sectionType=traffic&routeRepresentation=polyline&language=de-DE` +
      (dep ? `&departAt=${encodeURIComponent(dep.toISOString())}` : '')
    const r = await fetch(u)
    if (!r.ok) return res.status(502).json({error: 'Routenberechnung: HTTP ' + r.status})
    const route = (await r.json()).routes?.[0]
    if (!route) return res.status(404).json({error: 'Keine Route gefunden'})
    const s = route.summary
    const pts = route.legs.flatMap(l => l.points)
    const cum = [0]
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], k = Math.PI / 180
      const x = Math.sin((q.latitude - p.latitude) * k / 2) ** 2 + Math.cos(p.latitude * k) * Math.cos(q.latitude * k) * Math.sin((q.longitude - p.longitude) * k / 2) ** 2
      cum.push(cum[i - 1] + 12742 * Math.asin(Math.sqrt(x)))
    }
    const jams = (route.sections || []).filter(x => x.sectionType === 'TRAFFIC' && (x.delayInSeconds || 0) >= 120).map(x => ({
      n: CAT[x.simpleCategory] || 'Verkehrsstörung',
      m: Math.round(x.delayInSeconds / 60),
      s: `nach ca. ${Math.round(cum[x.startPointIndex] || 0)} km` + (x.effectiveSpeedInKmh ? `, Ø ${x.effectiveSpeedInKmh} km/h` : ''),
      lat: pts[x.startPointIndex]?.latitude, lon: pts[x.startPointIndex]?.longitude,
    }))
    const step = Math.max(1, Math.ceil(pts.length / 400))
    const poly = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map(p => [+p.latitude.toFixed(5), +p.longitude.toFixed(5)])
    const delay = Math.max(0, (s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds) / 60)
    res.setHeader('Cache-Control', 's-maxage=120')
    res.json({
      a, b, km: s.lengthInMeters / 1000, freeH: s.noTrafficTravelTimeInSeconds / 3600, travelH: s.travelTimeInSeconds / 3600,
      delayMin: Math.round(delay), jams: jams.slice(0, 8), poly, departAt: dep ? dep.toISOString() : new Date().toISOString(), predicted: !!dep,
    })
  } catch (e) {
    res.status(502).json({error: String(e && e.message || e)})
  }
}
