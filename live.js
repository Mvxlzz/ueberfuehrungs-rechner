// Live-Daten: Bahn (db-vendo-client) und Verkehr (TomTom) über die eigenen /api-Funktionen
{
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const iso = local => new Date(local).toISOString()
const tm = s => s ? new Date(s).toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'}) : '–'
const hmm = min => Math.floor(min / 60) + ':' + String(Math.round(min % 60)).padStart(2, '0')
window.LIVE = window.LIVE || {}
let S = null, busy = false, status = 'Tipp auf den Knopf für echte Route und Verkehr von TomTom.', map = null, layers = null, flow = null

const getJSON = async url => {
  const r = await fetch(url)
  let j = null
  try { j = await r.json() } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(j && j.error || 'HTTP ' + r.status), {status: r.status, code: j && j.error})
  return j
}

async function load() {
  if (!S || busy) return
  busy = true; status = 'Lade Live-Daten …'; paint()
  const q = (a, b, t) => `from=${encodeURIComponent(a)}&to=${encodeURIComponent(b)}&when=${encodeURIComponent(iso(t))}`
  const msg = []
  try {
    const ro = await getJSON('/api/route?' + q(S.fn, S.tn, S.tD))
    window.LIVE.route = {...ro, key: S.fn + '|' + S.tn, when: new Date(ro.departAt).toLocaleString('de-DE', {weekday: 'short', hour: '2-digit', minute: '2-digit'})}
    msg.push(`Verkehr: ${ro.predicted ? 'Prognose für deine Abfahrt' : 'aktuelle Lage'} von TomTom`)
  } catch (e) {
    window.LIVE.route = null
    msg.push(e.code === 'nokey' ? 'TomTom-Key fehlt noch, deshalb weiter Stauprognose' : 'Verkehr: ' + e.message)
  }
  status = msg.join(' · ') + ` · Stand ${new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})}`
  busy = false
  window.RECHNER.calc()
}

function paint() {
  const box = document.getElementById('livebox')
  if (box) box.innerHTML = `<button type="button" id="liveBtn" ${busy ? 'disabled' : ''}>${busy ? 'Lädt …' : 'Live-Daten laden'}</button><p class="note">${esc(status)}</p>`
}

function drawLeaflet() {
  if (!window.L || !S) return
  const svg = document.getElementById('map')
  let el = document.getElementById('lmap')
  if (!el) {
    el = document.createElement('div'); el.id = 'lmap'; svg.after(el); svg.style.display = 'none'
    map = L.map(el, {zoomControl: true, attributionControl: true})
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 18, attribution: '© OpenStreetMap'}).addTo(map)
    layers = L.layerGroup().addTo(map)
  }
  layers.clearLayers()
  const LR = window.LIVE.route && window.LIVE.route.key === S.fn + '|' + S.tn ? window.LIVE.route : null
  if (LR && !flow) flow = L.tileLayer('/api/tile?z={z}&x={x}&y={y}', {maxZoom: 18, opacity: .8, attribution: 'Verkehr © TomTom'}).addTo(map)
  const ll = p => p && [p[1], p[2]]
  const pts = []
  const line = (a, color, dash, w) => { const p = a.filter(Boolean); if (p.length > 1) { L.polyline(p, {color, weight: w, dashArray: dash}).addTo(layers); pts.push(...p) } }
  if (S.home && S.fr) line([ll(S.home), LR ? [LR.a.lat, LR.a.lon] : ll(S.fr)], '#00745f', '8 8', 3)
  if (S.to && S.home) line([LR ? [LR.b.lat, LR.b.lon] : ll(S.to), ll(S.home)], '#ff6f59', '8 8', 3)
  if (LR) line(LR.poly, '#00463c', null, 6)
  else if (S.fr && S.to) line(S.rt.pts.map(ll), '#00463c', null, 6)
  const mk = (p, t, c) => p && L.circleMarker(p, {radius: 8, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1}).bindTooltip(t, {permanent: true, direction: 'right', offset: [8, 0]}).addTo(layers)
  mk(ll(S.home), 'Start und Ende', '#10201d')
  mk(LR ? [LR.a.lat, LR.a.lon] : ll(S.fr), 'Abholung', '#00745f')
  mk(LR ? [LR.b.lat, LR.b.lon] : ll(S.to), 'Abgabe', '#ff6f59')
  if (LR) for (const j of LR.jams) if (j.lat) L.circleMarker([j.lat, j.lon], {radius: 7, color: '#ff6f59', fillColor: '#ff6f59', fillOpacity: .6}).bindTooltip(`${j.n}: +${j.m} min (${j.s})`).addTo(layers)
  if (pts.length) map.fitBounds(L.latLngBounds(pts), {padding: [30, 30]})
  setTimeout(() => map.invalidateSize(), 50)
}

window.onCalc = s => { S = s; paint(); drawLeaflet() }
document.addEventListener('click', e => {
  if (e.target.closest('#liveBtn')) { load(); return }
  const b = e.target.closest('[data-pick]')
  if (b) {
    const [k, h, c] = b.dataset.pick.split('|')
    window.RECHNER.ov[k].h = h; window.RECHNER.ov[k].c = c
    window.RECHNER.calc()
  }
})
if (window.RECHNER) window.RECHNER.calc()
}
