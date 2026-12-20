export default async function handler(req, res) {
  const key = process.env.TOMTOM_KEY
  if (!key) return res.status(503).end()
  const z = parseInt(req.query.z, 10), x = parseInt(req.query.x, 10), y = parseInt(req.query.y, 10)
  if (![z, x, y].every(Number.isInteger) || z < 0 || z > 18) return res.status(400).end()
  const r = await fetch(`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/${z}/${x}/${y}.png?key=${key}&tileSize=256`)
  if (!r.ok) return res.status(r.status).end()
  res.setHeader('Content-Type', 'image/png')
  res.setHeader('Cache-Control', 'public, s-maxage=120, max-age=60')
  res.send(Buffer.from(await r.arrayBuffer()))
}
