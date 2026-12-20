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
(R / 'index.html').write_text(live)
print('ok')
