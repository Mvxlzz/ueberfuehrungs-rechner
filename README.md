# Überführungs-Rechner

Kalkulator für Fahrzeugüberführungen (Onlogist): Anreise, Überführung, Rückreise, Übernachtung, Maut, Angebotspreis.

- `index.html` + `live.js` + `api/`: Live-Version auf Vercel. `api/route.js` holt Route und Verkehr von TomTom, `api/tile.js` liefert die Verkehrs-Kartenebene. Braucht die Umgebungsvariable `TOMTOM_KEY`.
- `artifact/`: Version für claude.ai (nur Schätzungen, eigene SVG-Karte).
- `src/`: Quellen. Nach Änderungen `python3 src/build.py` ausführen, das erzeugt `index.html` und `artifact/index.html`.

Bahnverbindungen werden nicht live abgefragt: Die inoffiziellen DB-Schnittstellen blockieren Server-Adressen. Die App verlinkt stattdessen auf bahn.de.
