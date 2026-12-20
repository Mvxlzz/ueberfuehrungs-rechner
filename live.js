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


// echte Zugverbindungen mit Zugnummer (bahn.de) für Anreise und Rückreise
const zugKey = {a: '', r: ''}, zugData = {a: null, r: null}, zugSel = {a: -1, r: -1}
const hmin = m => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')
const eur = x => x == null ? '' : x.toLocaleString('de-DE', {style: 'currency', currency: 'EUR'})
function zugHTML(key) {
  const z = zugData[key]
  if (!z) return ''
  if (z.loading) return '<div class="zug"><p class="note">Echte Verbindungen von bahn.de werden geladen …</p></div>'
  if (z.error) return `<div class="zug"><p class="note">Echte Verbindungen konnten nicht geladen werden (${esc(z.error)}). Nutze den bahn.de-Button.</p></div>`
  if (!z.conns.length) return '<div class="zug"><p class="note">bahn.de hat für diese Zeit keine Verbindung gefunden.</p></div>'
  return `<div class="zug"><h4>Echte Verbindungen ${esc(z.von)} → ${esc(z.nach)}</h4>` + z.conns.slice(0, 4).map((c, i) => `
    <div class="conn${zugSel[key] === i ? ' on' : ''}">
      <div class="ch"><b>${esc(c.ab)} → ${esc(c.an)}${c.anDatum && c.abDatum && c.anDatum !== c.abDatum ? ' (+1)' : ''}</b><span>${c.dauerMin != null ? hmin(c.dauerMin) + ' h' : ''} · ${c.umstiege ? c.umstiege + '× umst.' : 'direkt'}${c.preis != null ? ' · ab ' + esc(eur(c.preis)) : ''}</span>
      ${zugSel[key] === i ? '<span class="used">✓ In Rechnung</span>' : `<button type="button" data-zug="${key}" data-i="${i}">Übernehmen</button>`}</div>
      ${c.legs.map(l => `<div class="zl"><span class="zn">${esc(l.zug)}</span> ${esc(l.ab)} ${esc(l.von)} → ${esc(l.an)} ${esc(l.nach)}</div>`).join('')}
    </div>`).join('') + `<p class="note">Live von bahn.de, Preise ohne Rabatte (D-Ticket gilt nur im Nahverkehr). Die markierte Verbindung wird gerechnet, „Übernehmen“ wählt eine andere.${zugSel[key] < 0 ? ' Gerade rechnet der Rechner mit deinen eigenen Werten.' : ''}</p></div>`
}
function fillLeg(key, h, c) {
  for (const [f, v] of [['h', h], ['c', c]]) {
    const el = document.getElementById(key + f)
    if (el && el.value !== v) { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})) }
  }
}
function pick(key, i) {
  const c = zugData[key] && zugData[key].conns && zugData[key].conns[i]
  if (!c) return
  zugSel[key] = i
  setZugHTML()
  fillLeg(key, c.dauerMin != null ? hmin(c.dauerMin) : '', c.preis != null ? String(Math.round(c.preis)) : '')
  window.RECHNER.calc()
}
function dropZug(key) {
  const had = zugSel[key] >= 0
  zugKey[key] = ''; zugData[key] = null; zugSel[key] = -1
  setZugHTML()
  if (had) fillLeg(key, '', '')
}
function setZugHTML() {
  window.LIVE.bahn = {a: zugHTML('a'), r: zugHTML('r')}
}
async function loadZug(key, from, to, t, mode) {
  if (!from || !to || !t) return
  const dt = mode === 'reg' ? '1' : '0'
  const k = [from, to, t.slice(0, 13), dt].join('|')
  if (k === zugKey[key]) return
  zugKey[key] = k
  zugData[key] = {loading: true}; zugSel[key] = -1; setZugHTML(); window.RECHNER.calc()
  try {
    const j = await getJSON('/api/zug?' + new URLSearchParams({from, to, t, dt}))
    if (zugKey[key] !== k) return
    zugData[key] = j
    if (j.conns && j.conns.length) { setZugHTML(); window.RECHNER.calc(); pick(key, 0); return }
  } catch (e) {
    if (zugKey[key] !== k) return
    zugData[key] = {error: e.message}
  }
  setZugHTML(); window.RECHNER.calc()
}
function loadZuege() {
  if (!S || !S.fr || !S.to) return
  const go = (key, m, from, to, t) => {
    if (m && m !== 'auto' && m !== 'fly' && m !== 'local') loadZug(key, from, to, t, m)
    else if (zugKey[key] || zugData[key]) { dropZug(key); window.RECHNER.calc() }
  }
  go('a', S.la, S.hn, S.fn, S.tA)
  go('r', S.lr, S.tn, S.hn, S.tR)
}

window.onCalc = s => {
  const stale = key => { const want = key === 'a' ? [s.hn, s.fn] : [s.tn, s.hn]; return zugKey[key] && !zugKey[key].startsWith(want.join('|') + '|') }
  let redo = false
  for (const key of ['a', 'r']) if (stale(key)) { zugKey[key] = ''; zugData[key] = null; zugSel[key] = -1; setZugHTML(); redo = true }
  if (redo) setTimeout(() => window.RECHNER.calc(), 0)
  S = s; paint(); drawLeaflet()
  clearTimeout(timer); timer = setTimeout(() => { load(false); loadZuege() }, 900)
}
document.addEventListener('input', e => {
  const k = e.isTrusted && e.target.dataset && e.target.dataset.k
  if (k && zugSel[k] >= 0) { zugSel[k] = -1; setZugHTML() }
}, true)
document.addEventListener('click', e => {
  if (e.target.closest('#liveBtn')) { load(true); return }
  const a = e.target.closest('[data-alt]')
  if (a) { useRoute(+a.dataset.alt); return }
  const z = e.target.closest('[data-zug]')
  if (z) { pick(z.dataset.zug, +z.dataset.i); return }
})
if (window.RECHNER) window.RECHNER.calc()
}
