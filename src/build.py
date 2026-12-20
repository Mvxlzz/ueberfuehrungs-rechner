"""Baut beide Varianten aus src/tpl.html:
- artifact/index.html: Version für claude.ai (nur Schätzungen, SVG-Karte mit artifact/map.json)
- index.html: Live-Version für Vercel (Leaflet-Karte + TomTom über /api)
Aufruf: python3 src/build.py
"""
import pathlib
R = pathlib.Path(__file__).resolve().parent.parent
S = R / 'src'
page = (S / 'tpl.html').read_text().replace('/*STYLE*/', (S / 'style.css').read_text()).replace('/*CITIES*/', (S / 'cities.js').read_text())
(R / 'artifact' / 'index.html').write_text(page)
head = '''<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Überführung">
<style>
#lmap{width:100%;height:clamp(320px,55vh,480px);border-radius:14px;z-index:0}
#liveBtn{background:var(--g);color:#fff;width:100%;margin-bottom:6px}#liveBtn[disabled]{opacity:.6}
#livebox{margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.alts{display:grid;gap:6px;margin-bottom:8px}.alts button{display:flex;justify-content:space-between;align-items:center;gap:8px;background:var(--bg);color:var(--ink);border:2px solid var(--line);text-align:start}.alts button.on{border-color:#1a73e8}.alts small{color:var(--mut);font-weight:400}
.rlab{background:#fff;color:#1a1a1a;border-radius:8px;padding:4px 8px;font:12px/1.25 Inter,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35);white-space:nowrap;width:auto!important;height:auto!important}.rlab b{font-size:14px}.rlab.alt{color:#555}
.zug{margin-top:12px;border-top:1px solid var(--line);padding-top:10px}.zug h4{margin:0 0 8px;font-size:14px}.conn{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:8px}.ch{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center}.ch span{color:var(--mut);font-size:13px;flex:1}.ch button{width:auto;min-height:0;padding:5px 10px;font-size:13px}.conn.on{border:2px solid var(--acc);background:color-mix(in srgb,var(--acc) 12%,transparent)}.used{font-size:13px;font-weight:700;color:var(--acc)}.zl{font-size:13px;margin-top:4px}.zn{display:inline-block;background:#ec0016;color:#fff;font-weight:700;border-radius:4px;padding:0 6px;margin-right:4px}
.rw{font-size:16px;line-height:20px;text-align:center;background:#f9ab00;border-radius:50%;color:#000}
</style>
</head>'''
live = page.replace('</head>', head, 1)
live = live.replace('<h1>Überführungs-Rechner</h1>', '<h1>Überführungs-Rechner <span style="font-size:.45em;background:#e6f5c8;color:#00463c;border-radius:8px;padding:2px 8px;vertical-align:middle">Live</span></h1>', 1)
live = live.replace('</head>', '<script>window.LIVE_API=1</script>\n</head>', 1)
live = live.replace('</body>', '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>\n<script src="live.js"></script>\n</body>', 1)
(R / 'index.html').write_text(live.replace('vertical-align:middle">Live</span></h1>', 'vertical-align:middle">Live</span></h1><p style="margin:2px 0 0"><a href="/dashboard.html" style="color:#e6f5c8">Zum Dashboard (Version 2)</a></p>', 1))

# Version 2: Dashboard mit Kennzahlen, Diagrammen und Variantentabelle über dem Rechner
DASH = """
<section id="dash" class="empty">
 <div class="wrap">
  <div class="dhead"><h2>Dashboard</h2><p>Alle Zahlen hängen an den Eingaben oben und rechnen bei jeder Änderung neu.</p></div>
  <div class="kpis">
   <div class="kpi main"><span>Angebotspreis netto</span><b id="kPrice">–</b><small id="kPrices"></small></div>
   <div class="kpi"><span>Dein Gewinn vor Steuern</span><b id="kKeep">–</b><small id="kKeeps"></small></div>
   <div class="kpi"><span>Gewinn pro Stunde</span><b id="kEff">–</b><small id="kEffs"></small></div>
   <div class="kpi"><span>Einsatzzeit</span><b id="kTime">–</b><small id="kTimes"></small></div>
   <div class="kpi"><span>Reisekosten</span><b id="kCost">–</b><small id="kCosts"></small></div>
   <div class="kpi"><span>Strecke</span><b id="kKm">–</b><small id="kKms"></small></div>
  </div>
  <div class="charts">
   <div class="card wide"><h3>Varianten im Vergleich</h3><p class="cs">Preis, Gewinn und Einsatzzeit je Variante. Tipp auf einen Balken, um die Variante zu nehmen.</p><div class="cv"><canvas id="cVar"></canvas></div></div>
   <div class="card"><h3>Woraus besteht der Preis?</h3><p class="cs">Anteile am Angebotspreis netto.</p><div class="cv donut"><canvas id="cComp"></canvas><div id="compMid" class="mid"></div></div></div>
   <div class="card"><h3>Tagesablauf</h3><p class="cs" id="dayNote"></p><div class="cv short"><canvas id="cDay"></canvas></div><ul class="times" id="dayTimes"></ul></div>
   <div class="card wide"><h3>Was wäre bei einem anderen Stundensatz?</h3><p class="cs">Angebotspreis und Gewinn pro Stunde für diesen Auftrag, der Punkt ist dein aktueller Satz.</p><div class="cv"><canvas id="cRate"></canvas></div></div>
  </div>
  <div class="card"><h3>Alle Varianten</h3><p class="cs">Spaltenkopf antippen zum Sortieren.</p><div id="vtab" class="tw"></div></div>
  <p class="dnote">Darunter folgen Karte, Etappen mit echten Zugverbindungen und die genaue Kalkulation.</p>
 </div>
</section>
"""
DCSS = """<style>
#dash{background:var(--bg);padding:22px 0 4px}#dash.empty .kpis,#dash.empty .charts,#dash.empty .card{opacity:.45}
.dhead{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 16px;margin-bottom:12px}.dhead h2{font-size:28px}.dhead p{margin:0;color:var(--mut)}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:14px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:2px}
.kpi span{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--mut)}.kpi b{font:700 26px/1.15 "Inter Tight",sans-serif}.kpi small{color:var(--mut);font-size:12.5px;line-height:1.35}
.kpi.main{background:var(--g);border-color:var(--g)}.kpi.main span,.kpi.main small{color:var(--lime)}.kpi.main b{color:#fff;font-size:32px}
.charts{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:12px;margin-bottom:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:12px}.charts .card{margin:0}
.card h3{font-size:17px}.cs{margin:4px 0 10px;color:var(--mut);font-size:13.5px}
.cv{position:relative;height:280px}.cv.short{height:150px}.cv.donut{height:240px}
.mid{position:absolute;left:0;top:50%;transform:translateY(-50%);width:62%;text-align:center;pointer-events:none;display:flex;flex-direction:column}.mid b{font:700 22px "Inter Tight",sans-serif}.mid span{font-size:12px;color:var(--mut)}
.tw{overflow-x:auto}.dt{width:100%;border-collapse:collapse;font-size:14px}.dt th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--mut);padding:8px 10px;border-bottom:2px solid var(--line);cursor:pointer;white-space:nowrap;user-select:none}.dt th:hover{color:var(--ink)}
.dt td{padding:9px 8px;border-bottom:1px solid var(--line);white-space:nowrap}.dt td:nth-child(2),.dt td:nth-child(3){white-space:normal;min-width:120px}.dt th{padding:8px}
.times{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:2px}.times li{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px}.times li:last-child{border:0}.times span{color:var(--mut)}.dt tr.on td{background:color-mix(in srgb,var(--acc) 12%,transparent);font-weight:600}.dt tr.on td:first-child{box-shadow:inset 3px 0 0 var(--acc)}
.dt button{width:auto;min-height:0;padding:5px 12px;font-size:13px;background:var(--g);color:#fff}.tag{font-size:12px;font-weight:700;color:var(--acc)}.dnote{color:var(--mut);font-size:13px;margin:6px 0 0}
@media(max-width:1100px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.charts{grid-template-columns:minmax(0,1fr)}}
@media(max-width:620px){.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi b{font-size:21px}.kpi.main b{font-size:26px}.cv{height:240px}}
@media print{#dash .dt button{display:none}}
</style>
</head>"""
dash = live.replace('</header>', '</header>' + DASH, 1)
dash = dash.replace('</head>', DCSS, 1)
dash = dash.replace('<title>Überführungs-Rechner</title>', '<title>Überführungs-Dashboard</title>', 1)
dash = dash.replace('padding:2px 8px;vertical-align:middle">Live</span></h1>', 'padding:2px 8px;vertical-align:middle">Dashboard</span></h1><p style="margin:2px 0 0"><a href="/" style="color:#e6f5c8">Zur Version 1</a></p>', 1)
dash = dash.replace('<script src="live.js"></script>', '<script src="live.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/chart.js@4.5.1" integrity="sha384-jb8JQMbMoBUzgWatfe6COACi2ljcDdZQ2OxczGA3bGNeWe+6DChMTBJemed7ZnvJ" crossorigin="anonymous"></script>\n<script src="dash.js"></script>', 1)
(R / 'dashboard.html').write_text(dash)
print('ok')
