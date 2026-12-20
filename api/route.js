const CAT = {JAM: 'Stau', ROAD_WORK: 'Baustelle', ROAD_CLOSURE: 'Sperrung'}

const hav = (p, q) => {
  const k = Math.PI / 180
  const x = Math.sin((q.latitude - p.latitude) * k / 2) ** 2 + Math.cos(p.latitude * k) * Math.cos(q.latitude * k) * Math.sin((q.longitude - p.longitude) * k / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(x))
}

function shape(route) {
  const s = route.summary
  const pts = route.legs.flatMap(l => l.points)
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]))
  const step = Math.max(1, Math.ceil(pts.length / 500))
  const keep = []
  pts.forEach((p, i) => { if (i % step === 0 || i === pts.length - 1) keep.push(i) })
  const toK = i => { let lo = 0; while (lo < keep.length - 1 && keep[lo + 1] <= i) lo++; return lo }
  const poly = keep.map(i => [+pts[i].latitude.toFixed(5), +pts[i].longitude.toFixed(5)])
  const jams = (route.sections || []).filter(x => x.sectionType === 'TRAFFIC').map(x => ({
    n: CAT[x.simpleCategory] || 'Verkehrsstörung',
    cat: x.simpleCategory || 'OTHER',
    mag: x.magnitudeOfDelay ?? 0,
    m: Math.round((x.delayInSeconds || 0) / 60),
    s: `nach ca. ${Math.round(cum[x.startPointIndex] || 0)} km` + (x.effectiveSpeedInKmh ? `, Ø ${x.effectiveSpeedInKmh} km/h` : ''),
    lat: pts[x.startPointIndex]?.latitude, lon: pts[x.startPointIndex]?.longitude,
    i0: toK(x.startPointIndex), i1: Math.min(keep.length - 1, toK(x.endPointIndex) + 1),
  }))
  return {
    km: s.lengthInMeters / 1000, freeH: s.noTrafficTravelTimeInSeconds / 3600, travelH: s.travelTimeInSeconds / 3600,
    delayMin: Math.round(Math.max(0, (s.travelTimeInSeconds - s.noTrafficTravelTimeInSeconds) / 60)),
    jams: jams.filter(j => j.m >= 1 || j.cat === 'ROAD_CLOSURE').slice(0, 20), poly,
  }
}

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
      `&traffic=true&travelMode=car&computeTravelTimeFor=all&sectionType=traffic&routeRepresentation=polyline&maxAlternatives=2&language=de-DE` +
      (dep ? `&departAt=${encodeURIComponent(dep.toISOString())}` : '')
    const r = await fetch(u)
    if (!r.ok) return res.status(502).json({error: 'Routenberechnung: HTTP ' + r.status})
    const routes = ((await r.json()).routes || []).map(shape)
    if (!routes.length) return res.status(404).json({error: 'Keine Route gefunden'})
    res.setHeader('Cache-Control', 's-maxage=120')
    res.json({a, b, routes, ...routes[0], sel: 0, departAt: dep ? dep.toISOString() : new Date().toISOString(), predicted: !!dep})
  } catch (e) {
    res.status(502).json({error: String(e && e.message || e)})
  }
}
