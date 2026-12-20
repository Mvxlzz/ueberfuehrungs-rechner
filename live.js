// Live-Daten: echte Route mit Verkehr und Alternativen von TomTom über /api/route
{
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const iso = local => new Date(local).toISOString()
const dur = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min' }
window.LIVE = window.LIVE || {}
let S = null, busy = false, status = 'Route wird automatisch geladen, sobald Abhol- und Zielort erkannt sind.'
let map = null, layers = null, flow = null, data = null, lastKey = '', timer = null, fitKey = ''

const getJSON = async url => {
  const r = await fetch(url)
  let j = null
  try { j = await r.json() } catch (e) {}
  if (!r.ok) throw Object.assign(new Error(j && j.error || 'HTTP ' + r.status), {code: j && j.error})
  return j
}

// gewählte Route in den Rechner übernehmen
function useRoute(i) {
  if (!data) return
  const r = data.routes[i] || data.routes[0]
  data.sel = data.routes.indexOf(r)
  window.LIVE.route = {
    ...r, a: data.a, b: data.b, key: S.fn + '|' + S.tn,
    jams: r.jams.filter(j => j.m >= 2),
    when: new Date(data.departAt).toLocaleString('de-DE', {weekday: 'short', hour: '2-digit', minute: '2-digit'}),
  }
  window.RECHNER.calc()
}

async function load(force) {
  if (!S || !S.fr || !S.to) return
  const key = S.fn + '|' + S.tn + '|' + S.tD.slice(0, 13)
  if (!force && key === lastKey) return
  lastKey = key; busy = true; status = 'Lade Route und Verkehr …'; paint()
  try {
    data = await getJSON(`/api/route?from=${encodeURIComponent(S.fn)}&to=${encodeURIComponent(S.tn)}&when=${encodeURIComponent(iso(S.tD))}`)
    status = `${data.predicted ? 'Verkehrsprognose für deine Abfahrt' : 'Aktueller Verkehr'} von TomTom · ${data.routes.length > 1 ? data.routes.length + ' Routen, tippe auf eine graue Route zum Wechseln' : '1 Route'} · Stand ${new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'})}`
    busy = false
    useRoute(0)
  } catch (e) {
    data = null; window.LIVE.route = null; busy = false
    status = e.code === 'nokey' ? 'TomTom-Key fehlt, deshalb Stauprognose.' : 'Live-Route nicht verfügbar: ' + e.message
    window.RECHNER.calc()
  }
}

function paint() {
  const box = document.getElementById('livebox')
  if (!box) return
  const alts = data && data.routes.length > 1 ? `<div class="alts">${data.routes.map((r, i) => `<button type="button" data-alt="${i}" class="${i === data.sel ? 'on' : ''}"><b>${dur(r.travelH)}</b><small>${Math.round(r.km)} km${r.delayMin ? ` · +${r.delayMin} min Verkehr` : ''}</small></button>`).join('')}</div>` : ''
  box.innerHTML = `${alts}<button type="button" id="liveBtn" ${busy ? 'disabled' : ''}>${busy ? 'Lädt …' : 'Verkehr aktualisieren'}</button><p class="note">${esc(status)}</p>`
}

const COL = {free: '#1a73e8', slow: '#f9ab00', jam: '#d93025', closed: '#7a1010', alt: '#9db8e8'}
const jamCol = j => j.cat === 'ROAD_CLOSURE' ? COL.closed : (j.mag >= 3 || j.cat === 'JAM' && j.mag >= 2) ? COL.jam : COL.slow

function drawLeaflet() {
  if (!window.L || !S) return
  const svg = document.getElementById('map')
  let el = document.getElementById('lmap')
  if (!el) {
    el = document.createElement('div'); el.id = 'lmap'; svg.after(el); svg.style.display = 'none'
    map = L.map(el, {zoomControl: true, attributionControl: true})
    L.tileLayer('/api/tile?l=map&z={z}&x={x}&y={y}', {maxZoom: 18, attribution: '© TomTom'}).addTo(map)
    layers = L.layerGroup().addTo(map)
    const leg = document.querySelector('.mleg span:last-child')
    if (leg) leg.textContent = 'Blau frei, gelb zähfließend, rot Stau'
  }
  layers.clearLayers()
  const LR = window.LIVE.route && window.LIVE.route.key === S.fn + '|' + S.tn ? window.LIVE.route : null
  if (LR && !flow) flow = L.tileLayer('/api/tile?l=flow&z={z}&x={x}&y={y}', {maxZoom: 18, opacity: .55}).addTo(map)
  const ll = p => p && [p[1], p[2]]
  const pts = []
  const A = LR ? [LR.a.lat, LR.a.lon] : ll(S.fr), B = LR ? [LR.b.lat, LR.b.lon] : ll(S.to)
  if (S.home && A) { L.polyline([ll(S.home), A], {color: '#00745f', weight: 3, dashArray: '8 8'}).addTo(layers); pts.push(ll(S.home), A) }
  if (S.home && B) { L.polyline([B, ll(S.home)], {color: '#ff6f59', weight: 3, dashArray: '8 8'}).addTo(layers); pts.push(B, ll(S.home)) }
  if (LR && data) {
    data.routes.forEach((r, i) => {
      if (i === data.sel) return
      const pl = L.polyline(r.poly, {color: '#ffffff', weight: 9, opacity: .9}).addTo(layers)
      const al = L.polyline(r.poly, {color: COL.alt, weight: 6}).addTo(layers)
      const mid = r.poly[Math.floor(r.poly.length * (0.35 + i * 0.15))]
      L.marker(mid, {icon: L.divIcon({className: 'rlab alt', html: `<b>${dur(r.travelH)}</b><br>${Math.round(r.km)} km`, iconSize: null})}).addTo(layers)
      for (const x of [pl, al]) x.on('click', () => useRoute(i))
      pts.push(...r.poly)
    })
    const r = LR
    L.polyline(r.poly, {color: '#0b3a8a', weight: 10}).addTo(layers)
    L.polyline(r.poly, {color: COL.free, weight: 7}).addTo(layers)
    for (const j of r.jamsAll || data.routes[data.sel].jams) {
      const seg = r.poly.slice(j.i0, j.i1 + 1)
      if (seg.length > 1) L.polyline(seg, {color: jamCol(j), weight: 7}).bindTooltip(`${j.n}${j.m ? `: +${j.m} min` : ''} (${j.s})`).addTo(layers)
      if (j.cat === 'ROAD_WORK' && j.lat) L.marker([j.lat, j.lon], {icon: L.divIcon({className: 'rw', html: '⚠', iconSize: [20, 20]})}).bindTooltip(`Baustelle (${j.s})`).addTo(layers)
    }
    const mid = r.poly[Math.floor(r.poly.length * .5)]
    L.marker(mid, {icon: L.divIcon({className: 'rlab', html: `<b>${dur(r.travelH)}</b><br>${Math.round(r.km)} km`, iconSize: null})}).addTo(layers)
    pts.push(...r.poly)
  } else if (S.fr && S.to) {
    L.polyline(S.rt.pts.map(ll), {color: COL.free, weight: 5, opacity: .5, dashArray: '2 10'}).addTo(layers)
  }
  const mk = (p, t, c) => p && L.circleMarker(p, {radius: 8, color: '#fff', weight: 3, fillColor: c, fillOpacity: 1}).bindTooltip(t, {permanent: true, direction: 'right', offset: [10, 0]}).addTo(layers)
  mk(ll(S.home), 'Start und Ende', '#10201d'); mk(A, 'Abholung', '#00745f'); mk(B, 'Abgabe', '#ff6f59')
  const fk = S.fn + '|' + S.tn + '|' + (LR ? 1 : 0)
  if (pts.length && fk !== fitKey) { fitKey = fk; map.fitBounds(L.latLngBounds(pts), {padding: [30, 30]}) }
  setTimeout(() => map.invalidateSize(), 50)
}

window.onCalc = s => {
  S = s; paint(); drawLeaflet()
  clearTimeout(timer); timer = setTimeout(() => load(false), 900)
}
document.addEventListener('click', e => {
  if (e.target.closest('#liveBtn')) { load(true); return }
  const a = e.target.closest('[data-alt]')
  if (a) { useRoute(+a.dataset.alt); return }
})
if (window.RECHNER) window.RECHNER.calc()
}
