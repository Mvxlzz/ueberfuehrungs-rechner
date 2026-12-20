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


// echte Zugverbindungen mit Zugnummer (bahn.de) für Anreise und Rückreise.
// Für jede Etappe werden ICE/IC und Nahverkehr (D-Ticket) getrennt geladen. Die gewählte
// (oder früheste passende) Verbindung ersetzt die Schätzung genau dieses Verkehrsmittels,
// damit die drei Tagesvarianten mit echten Zeiten und Preisen verglichen werden.
const ZC = new Map(), ZSEL = new Map()
const RAIL = ['reg', 'ice']
const FERN = /^(ICE|IC|EC|ECE|RJ|RJX|NJ|EN|TGV|FLX|WB)\b/, CITY = /^(Bus|U|S|STR|Tram|Fähre)\b|^S\d/
const isMix = c => c.legs.some(l => FERN.test(l.zug)) && c.legs.some(l => !FERN.test(l.zug) && !CITY.test(l.zug))
let realSig = '', redoLeft = 2
const hmin = m => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')
const eur = x => x == null ? '' : x.toLocaleString('de-DE', {style: 'currency', currency: 'EUR'})
const cid = c => `${c.abDatum}T${c.ab}|${c.legs[0] ? c.legs[0].zug : ''}`
const depOf = c => new Date(`${c.abDatum}T${c.ab}:00`)
const arrOf = c => new Date(`${c.anDatum}T${c.an}:00`)

function legReq(key, s) {
  return key === 'a' ? {from: s.hn, to: s.fn, t: s.tA, modes: s.am || []} : {from: s.tn, to: s.hn, t: s.tR, modes: s.rm || []}
}
const zkey = (q, mode) => [q.from, q.to, (q.t || '').slice(0, 13), mode].join('|')
// Verbindungen ab der gewünschten Zeit, die gewählte bzw. früheste markiert
function legConns(key, mode, s) {
  const q = legReq(key, s), k = zkey(q, mode), z = ZC.get(zkey(q, mode === 'mix' ? 'ice' : mode))
  if (!z || !z.data) return {k, z, list: [], chosen: null}
  const want = new Date(q.t)
  let base = z.data.conns.filter(c => c.ab && c.an && depOf(c) >= want)
  if (mode === 'mix') base = base.filter(isMix)
  // ICE/IC: reine Fernverkehrsverbindungen bevorzugen, Mischungen zählen als Hybrid
  if (mode === 'ice' && base.some(c => !isMix(c))) base = base.filter(c => !isMix(c))
  const list = base.slice(0, 4)
  const sel = ZSEL.get(k)
  const chosen = list.find(c => cid(c) === sel) || list[0] || null
  return {k, z, list, chosen, want, explicit: !!(sel && chosen && cid(chosen) === sel)}
}
function buildReal(s) {
  const real = {a: {}, r: {}}
  for (const key of ['a', 'r']) for (const mode of [...RAIL, 'mix']) {
    const {chosen, want} = legConns(key, mode, s)
    if (!chosen) continue
    const h = (arrOf(chosen) - want) / 3600000
    if (!(h > 0)) continue
    const trains = chosen.legs.filter(l => !CITY.test(l.zug)).map(l => l.zug)
    real[key][mode] = {
      h, c: chosen.preis,
      label: `echt: ${(trains.length ? trains : chosen.legs.map(l => l.zug)).join(' + ')}, ab ${chosen.ab}, an ${chosen.an}` + (chosen.umstiege ? ` · ${chosen.umstiege}× umst.` : ' · direkt'),
    }
  }
  return real
}
function zugHTML(key, s) {
  const mode = key === 'a' ? s.la : s.lr
  if (![...RAIL, 'mix'].includes(mode)) return ''
  const {z, list, chosen} = legConns(key, mode, s)
  if (!z) return ''
  if (z.loading) return '<div class="zug"><p class="note">Echte Verbindungen von bahn.de werden geladen …</p></div>'
  if (z.error) return `<div class="zug"><p class="note">Echte Verbindungen konnten nicht geladen werden (${esc(z.error)}). Nutze den bahn.de-Button.</p></div>`
  if (!list.length) return '<div class="zug"><p class="note">bahn.de hat für diese Zeit keine Verbindung gefunden.</p></div>'
  const own = s.ownH && s.ownH[key]
  return `<div class="zug"><h4>Echte Verbindungen ${mode === 'reg' ? 'Nahverkehr' : mode === 'mix' ? 'Fernzug + Regio' : 'Fernverkehr'} ${esc(z.data.von)} → ${esc(z.data.nach)}</h4>` + list.map((c, i) => {
    const on = !own && chosen && cid(c) === cid(chosen)
    return `
    <div class="conn${on ? ' on' : ''}">
      <div class="ch"><b>${esc(c.ab)} → ${esc(c.an)}${c.anDatum !== c.abDatum ? ' (+1)' : ''}</b><span>${c.dauerMin != null ? hmin(c.dauerMin) + ' h' : ''} · ${c.umstiege ? c.umstiege + '× umst.' : 'direkt'}${c.preis != null ? ' · ab ' + esc(eur(c.preis)) : ''}</span>
      ${on ? '<span class="used">✓ In Rechnung</span>' : `<button type="button" data-zug="${key}" data-mode="${mode}" data-id="${esc(cid(c))}">Übernehmen</button>`}</div>
      ${c.legs.map(l => `<div class="zl"><span class="zn">${esc(l.zug)}</span> ${esc(l.ab)} ${esc(l.von)} → ${esc(l.an)} ${esc(l.nach)}</div>`).join('')}
    </div>`
  }).join('') + `<p class="note">Live von bahn.de. Gerechnet wird mit der markierten Verbindung, inklusive Wartezeit bis zur Abfahrt. „Übernehmen“ wählt eine andere.${own ? ' Gerade gelten deine selbst eingetragenen Werte, die Markierung ist deshalb aus.' : ''} Preise ohne Rabatte, im Nahverkehr gilt dein D-Ticket.</p></div>`
}
function refresh(s) {
  window.LIVE.real = buildReal(s)
  window.LIVE.bahn = {a: zugHTML('a', s), r: zugHTML('r', s)}
}
async function loadZug(q, mode) {
  if (!q.from || !q.to || !q.t) return
  const k = zkey(q, mode)
  if (ZC.has(k)) return
  ZC.set(k, {loading: true})
  const dt = mode === 'reg' ? '1' : '0'
  try {
    const j = await getJSON('/api/zug?' + new URLSearchParams({from: q.from, to: q.to, t: q.t.slice(0, 13) + ':00:00', dt}))
    ZC.set(k, {data: j})
  } catch (e) {
    ZC.set(k, {error: e.message})
    setTimeout(() => ZC.delete(k), 60000)
  }
  redoLeft = 2
  if (S) { refresh(S); window.RECHNER.calc() }
}
function loadZuege() {
  if (!S || !S.fr || !S.to) return
  for (const key of ['a', 'r']) {
    const q = legReq(key, S)
    for (const mode of RAIL) if (q.modes.includes(mode)) loadZug(q, mode)
  }
}

window.onCalc = s => {
  S = s
  // echte Werte zur aktuellen Strecke/Uhrzeit; ändern sie sich, einmal neu rechnen
  refresh(s)
  const sig = JSON.stringify(window.LIVE.real) + JSON.stringify(window.LIVE.bahn)
  if (sig !== realSig) { realSig = sig; if (redoLeft-- > 0) setTimeout(() => window.RECHNER.calc(), 0) }
  paint(); drawLeaflet()
  clearTimeout(timer); timer = setTimeout(() => { load(false); loadZuege() }, 900)
}
document.addEventListener('input', () => { redoLeft = 2 }, true)
document.addEventListener('click', e => {
  if (e.target.closest('#liveBtn')) { load(true); return }
  const a = e.target.closest('[data-alt]')
  if (a) { useRoute(+a.dataset.alt); return }
  const z = e.target.closest('[data-zug]')
  if (z && S) {
    const q = legReq(z.dataset.zug, S)
    ZSEL.set(zkey(q, z.dataset.mode), z.dataset.id)
    redoLeft = 2; refresh(S); window.RECHNER.calc(); return
  }
})
if (window.RECHNER) window.RECHNER.calc()
}
