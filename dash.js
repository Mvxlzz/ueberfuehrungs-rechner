// Dashboard-Ansicht (Version 2): Kennzahlen, Diagramme und Variantentabelle.
// Liest bei jeder Neuberechnung die Daten, die der Rechner an window.onCalc übergibt.
{
const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const eur = v => Math.round(v).toLocaleString('de-DE') + ' €'
const eur2 = v => v.toLocaleString('de-DE', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' €'
const hm = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' h' }
const C = {zeit: '#00745f', kosten: '#ff6f59', prov: '#8172b3', rund: '#b8c4c0', anreise: '#c5e89a', fahrt: '#2f9e7a', rueck: '#ff8a75', nacht: '#5b6b8c', grid: '#e6ecea', ink: '#10201d', mut: '#5b6e69'}
const charts = {}
let D = null, sortKey = null, sortDir = 1

if (window.Chart) {
  Chart.defaults.font.family = 'Inter, system-ui, sans-serif'
  Chart.defaults.color = C.mut
  Chart.defaults.animation = false
}

function kpis(d) {
  const set = (id, v, sub) => { $(id).textContent = v; if (sub != null) $(id + 's').textContent = sub }
  set('kPrice', eur(d.price), `${(d.price / d.km).toLocaleString('de-DE', {maximumFractionDigits: 2})} € pro km`)
  set('kKeep', eur(d.keep), `nach ${Math.round(d.provPct * 100)} % Provision und Reisekosten`)
  set('kEff', eur2(d.eff), `bei ${eur2(d.rate)} Stundensatz`)
  set('kTime', hm(d.tot), `Anreise ${hm(d.seg.a)} · Fahrt ${hm(d.seg.drive)} · zurück ${hm(d.seg.r)}`)
  set('kCost', eur(d.costs), d.aus ? `+ ${eur(d.aus)} Sprit/Maut gegen Beleg` : 'im Preis enthalten')
  set('kKm', d.km.toLocaleString('de-DE') + ' km', 'Überführungsstrecke')
}

function mk(id, cfg) {
  if (!window.Chart) return null
  if (charts[id]) { charts[id].data = cfg.data; charts[id].options = cfg.options; charts[id].update('none'); return charts[id] }
  charts[id] = new Chart($(id), cfg)
  return charts[id]
}
const money = v => eur(v)

function drawCharts(d) {
  const V = d.variants
  // 1) Variantenvergleich: Angebotspreis und Gewinn (Balken), Einsatzzeit (Linie)
  mk('cVar', {
    type: 'bar',
    data: {
      labels: V.map(v => v.name),
      datasets: [
        {label: 'Angebotspreis', data: V.map(v => v.price), backgroundColor: V.map(v => v.on ? C.zeit : C.zeit + '66'), borderRadius: 6, yAxisID: 'y'},
        {label: 'Dein Gewinn', data: V.map(v => Math.round(v.keep)), backgroundColor: V.map(v => v.on ? '#e0a100' : '#e0a10066'), borderRadius: 6, yAxisID: 'y'},
        {label: 'Einsatzzeit (h)', type: 'line', data: V.map(v => +v.tot.toFixed(2)), borderColor: C.kosten, backgroundColor: C.kosten, pointRadius: 5, tension: .3, yAxisID: 'y2'},
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: {mode: 'index', intersect: false},
      plugins: {legend: {position: 'top', labels: {usePointStyle: true}}, tooltip: {callbacks: {label: c => c.dataset.yAxisID === 'y2' ? `Einsatzzeit: ${hm(c.parsed.y)}` : `${c.dataset.label}: ${money(c.parsed.y)}`}}},
      scales: {x: {grid: {display: false}}, y: {beginAtZero: true, grid: {color: C.grid}, ticks: {callback: money}}, y2: {position: 'right', beginAtZero: true, grid: {display: false}, ticks: {callback: v => v + ' h'}}},
      onClick: (e, els) => { if (els.length) pickVariant(V[els[0].index].k) },
    },
  })
  // 2) Zusammensetzung des Angebotspreises
  const comp = [['Deine Zeit', d.labor, C.zeit], ['Reisekosten', d.costs, C.kosten], [`Provision ${Math.round(d.provPct * 100)} %`, d.prov, C.prov], ['Aufrundung', Math.max(0, d.round), C.rund]].filter(x => x[1] > 0.004)
  mk('cComp', {
    type: 'doughnut',
    data: {labels: comp.map(x => x[0]), datasets: [{data: comp.map(x => +x[1].toFixed(2)), backgroundColor: comp.map(x => x[2]), borderColor: '#fff', borderWidth: 2}]},
    options: {responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: {legend: {position: 'right', labels: {usePointStyle: true, padding: 12}}, tooltip: {callbacks: {label: c => `${c.label}: ${eur2(c.parsed)} (${(c.parsed / d.price * 100).toFixed(1)} %)`}}}},
  })
  $('compMid').innerHTML = `<b>${eur(d.price)}</b><span>netto</span>`
  // 3) Tagesablauf
  const segs = [['Anreise', d.seg.a, C.anreise]]
  if (d.seg.night === 'ovpick') segs.push(['Nacht (Hotel)', 0, C.nacht])
  segs.push(['Überführung', d.seg.drive, C.fahrt])
  if (d.seg.night === 'ovdest') segs.push(['Nacht (Hotel)', 0, C.nacht])
  segs.push(['Rückreise', d.seg.r, C.rueck])
  mk('cDay', {
    type: 'bar',
    data: {labels: ['Einsatz'], datasets: segs.filter(s => s[1] > 0).map(s => ({label: s[0], data: [+s[1].toFixed(2)], backgroundColor: s[2], borderRadius: 4}))},
    options: {indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: {legend: {position: 'bottom', labels: {usePointStyle: true}}, tooltip: {callbacks: {label: c => `${c.dataset.label}: ${hm(c.parsed.x)}`}}},
      scales: {x: {stacked: true, grid: {color: C.grid}, ticks: {callback: v => v + ' h'}}, y: {stacked: true, display: false}}},
  })
  $('dayNote').textContent = d.seg.night === 'same' ? 'Alles an einem Tag.' : `Mit Übernachtung ${d.seg.night === 'ovpick' ? 'am Abholort' : 'am Zielort'}.`
  $('dayTimes').innerHTML = d.times.map(([l, t]) => `<li><span>${esc(l)}</span><b>${esc(t)}</b></li>`).join('')
  // 4) Stundensatz: was der Preis und der Gewinn bei anderen Sätzen wären
  const rates = []; for (let r = 15; r <= 45; r += 2.5) rates.push(r)
  const priceAt = r => Math.ceil((d.tot * r + d.costs) / (1 - d.provPct) / 5) * 5
  mk('cRate', {
    type: 'line',
    data: {
      labels: rates.map(r => r.toLocaleString('de-DE') + ' €'),
      datasets: [
        {label: 'Angebotspreis', data: rates.map(priceAt), borderColor: C.zeit, backgroundColor: C.zeit + '22', fill: true, tension: .25, pointRadius: rates.map(r => Math.abs(r - d.rate) < 1.25 ? 6 : 0), yAxisID: 'y'},
        {label: 'Gewinn pro Stunde', data: rates.map(r => +((priceAt(r) * (1 - d.provPct) - d.costs) / d.tot).toFixed(2)), borderColor: '#e0a100', backgroundColor: '#e0a100', tension: .25, pointRadius: 0, yAxisID: 'y2'},
      ],
    },
    options: {responsive: true, maintainAspectRatio: false, interaction: {mode: 'index', intersect: false},
      plugins: {legend: {position: 'top', labels: {usePointStyle: true}}, tooltip: {callbacks: {title: c => 'Stundensatz ' + c[0].label, label: c => `${c.dataset.label}: ${c.dataset.yAxisID === 'y2' ? eur2(c.parsed.y) : money(c.parsed.y)}`}}},
      scales: {x: {grid: {display: false}}, y: {grid: {color: C.grid}, ticks: {callback: money}}, y2: {position: 'right', grid: {display: false}, ticks: {callback: v => v + ' €/h'}}}},
  })
}

const COLS = [
  ['name', 'Variante'], ['hin', 'Hin'], ['zur', 'Zurück'], ['flow', 'Ablauf'], ['endAbs', 'Zurück um'],
  ['tot', 'Einsatzzeit'], ['cash', 'Reisekosten'], ['price', 'Angebotspreis'], ['keep', 'Gewinn'], ['eff', '€ pro Std.'],
]
function table(d) {
  let rows = d.variants.map(v => ({...v, eff: v.keep / v.tot}))
  if (sortKey) rows = rows.slice().sort((a, b) => (a[sortKey] > b[sortKey] ? 1 : a[sortKey] < b[sortKey] ? -1 : 0) * sortDir)
  const cell = (v, k) => k === 'endAbs' ? esc(v.end) : k === 'tot' ? hm(v.tot) : ['cash', 'price', 'keep'].includes(k) ? eur(v[k]) : k === 'eff' ? eur2(v.eff) : esc(v[k])
  $('vtab').innerHTML = `<table class="dt"><thead><tr>${COLS.map(([k, l]) => `<th data-sort="${k}">${l}${sortKey === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th></th></tr></thead><tbody>` +
    rows.map(v => `<tr class="${v.on ? 'on' : ''}">${COLS.map(([k]) => `<td>${cell(v, k)}</td>`).join('')}<td>${v.on ? '<span class="tag">in Rechnung</span>' : `<button type="button" data-sc="${v.k}">Nehmen</button>`}</td></tr>`).join('') +
    '</tbody></table>' + (d.custom ? '<p class="dnote">Gerade sind unten eigene Verkehrsmittel gewählt. Tipp auf „Nehmen“, um eine Variante zu übernehmen.</p>' : '')
}
function pickVariant(k) {
  const b = document.querySelector(`#scen [data-sc="${k}"]`)
  if (b) b.click()
}

function render(s) {
  const d = s && s.dash
  $('dash').classList.toggle('empty', !d)
  if (!d) return
  D = d
  kpis(d); drawCharts(d); table(d)
}

// an den Rechner anhängen (live.js hat window.onCalc schon gesetzt)
const prev = window.onCalc
window.onCalc = s => { if (prev) prev(s); try { render(s) } catch (e) { console.error(e) } }
document.addEventListener('click', e => {
  const th = e.target.closest('#vtab th[data-sort]')
  if (th) { const k = th.dataset.sort; sortDir = sortKey === k ? -sortDir : 1; sortKey = k; if (D) table(D); return }
  const b = e.target.closest('#vtab [data-sc]')
  if (b) { pickVariant(b.dataset.sc) }
})
if (window.RECHNER) window.RECHNER.calc()
}
