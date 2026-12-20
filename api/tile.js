// Kacheln von TomTom über den Server, damit der Key nicht im Browser landet
const SRC = {
  flow: (z, x, y, k) => `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png?key=${k}&tileSize=256`,
  map: (z, x, y, k) => `https://api.tomtom.com/map/1/tile/basic/main/${z}/${x}/${y}.png?key=${k}&tileSize=256&language=de-DE`,
}
export default async function handler(req, res) {
  const key = process.env.TOMTOM_KEY
  if (!key) return res.status(503).end()
  const l = SRC[req.query.l] ? req.query.l : 'flow'
  const z = parseInt(req.query.z, 10), x = parseInt(req.query.x, 10), y = parseInt(req.query.y, 10)
  if (![z, x, y].every(Number.isInteger) || z < 0 || z > 18) return res.status(400).end()
  const r = await fetch(SRC[l](z, x, y, key))
  if (!r.ok) return res.status(r.status).end()
  res.setHeader('Content-Type', 'image/png')
  res.setHeader('Cache-Control', l === 'map' ? 'public, s-maxage=604800, max-age=86400' : 'public, s-maxage=120, max-age=60')
  res.send(Buffer.from(await r.arrayBuffer()))
}
