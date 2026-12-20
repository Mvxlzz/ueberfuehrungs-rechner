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
</style>
</head>'''
live = page.replace('</head>', head, 1)
live = live.replace('<h1>Überführungs-Rechner</h1>', '<h1>Überführungs-Rechner <span style="font-size:.45em;background:#e6f5c8;color:#00463c;border-radius:8px;padding:2px 8px;vertical-align:middle">Live</span></h1>', 1)
live = live.replace('</body>', '<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>\n<script src="live.js"></script>\n</body>', 1)
(R / 'index.html').write_text(live)
print('ok')
