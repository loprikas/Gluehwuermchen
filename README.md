# Lichtschwarm

Eine stille, generative Webinstallation für eine Waldprojektion. Glühwürmchen fliegen in einer dreidimensionalen Lichtung, reagieren auf die Helligkeit anderer Tiere und umkreisen bei ähnlicher Blinkfrequenz zeitweise einen Partner. Das wärmere Hauptglühwürmchen beschreibt eine kleine Bahn in der Bildmitte.

## Lokal starten

Vorausgesetzt sind Node.js 20.13 oder neuer, npm und ein Browser mit WebGL 2. Die Befehle im Verzeichnis `lichtschwarm` ausführen.

```sh
npm ci
npm run dev
```

Die von Vite ausgegebene lokale Adresse öffnen. Für die erste Installation funktioniert auch `npm install`. Alle Bibliotheken werden beim Build mitgeliefert. Waldgeometrie und Lichtpunkte entstehen lokal. Die laufende Installation benötigt keine Internetverbindung.

| Befehl | Ergebnis |
| --- | --- |
| `npm test` | Deterministische Tests für Konfiguration, Schwarm und Zeitintegration |
| `npm run test:soak` | 108.000 feste Schritte mit 120 Tieren, entsprechend 30 simulierten Minuten |
| `npm run build` | TypeScript-Prüfung und statische Website in `dist/` |
| `npm run preview` | Produktionsbuild über lokalen HTTP-Server ansehen |

Für eine Ausstellung den **Inhalt von `dist/`** auf einem statischen HTTP-Server ausliefern. Relative Asset-Pfade unterstützen die Installation in einem Unterverzeichnis.

## Bedienung

Über **Steuerung** lassen sich Schwarm, Lichtpulse, Resonanz und Tanz, Lichtanziehung, Hauptglühwürmchen sowie Wald und Kamera verändern. Die Regler zeigen ihren gültigen Wert und die Einheit. WE bezeichnet eine abstrakte Längeneinheit der Szene. Änderungen wirken im laufenden Schwarm. Der Parameter *Reglerübergang* bestimmt die Übergangszeit.

| Taste | Funktion |
| --- | --- |
| H | Steuerung öffnen oder schließen |
| Leertaste | Pause oder Fortsetzen |
| F | Browser-Vollbild umschalten |
| P | Präsentation mit ausgeblendeten Bedienelementen und ausgeblendetem Cursor |
| Maus bewegen, tippen oder Taste drücken | Bedienung aus der Präsentation zurückholen |
| Esc | Browser-Vollbild verlassen |
| Tab und Pfeiltasten | Bedienelemente erreichen und Regler bedienen |

**Screenshot** speichert einen frisch gerenderten Frame als PNG. Bedienelemente liegen außerhalb des Canvas. **Messwerte** zeigt Bildrate, Simulationsaufwand des letzten gemessenen Frames, Tier- und Paarzahl, maximale Lichtstärke sowie virtuelle Laufzeit.

### Presets

| Preset | Charakter |
| --- | --- |
| Balance | 120 Tiere mit mäßiger Anziehung und kurzen bis mittellangen Begegnungen |
| Stiller Wald | 65 langsamere Tiere mit breiteren Lichtpulsen |
| Resonanz | 160 Tiere mit stärkerer Verstärkung und längeren Tänzen |
| Lichtzentrum | 220 Tiere, helles Hauptglühwürmchen und stärkere Anziehung |
| Freier Schwarm | 100 unabhängig wandernde Tiere ohne Paartanz, Lichtanziehung und Verstärkung |

Eigene Presets lassen sich unter **Variationen & Dateien** speichern, umbenennen und löschen. Der Browser speichert Einstellungen und Presets lokal für die verwendete Adresse. JSON-Dateien enthalten Schemaversion 1, Parameter und Seed. Beim Import werden bekannte Felder validiert, zusätzliche Felder ignoriert und abhängige Grenzen korrigiert. Der importierte Seed steht zur expliziten Übernahme bereit.

**Standardwerte wiederherstellen** wechselt zu Balance und erhält die laufende Simulation. **Mit diesem Seed starten** initialisiert den aktuellen Parametersatz neu. **Neue Variation** erzeugt einen neuen Seed und startet damit. Gleicher Seed, gleiche Konfiguration und gleiche Schrittfolge ergeben denselben Simulationszustand.

## Funktionsweise

- `src/config.ts` definiert Regler, Wertebereiche, Schalter und Presets. Die Validierung stimmt Geschwindigkeiten, Tänze, Randzonen und Hauptbahn aufeinander ab.
- `src/simulation.ts` enthält den vom Browser unabhängigen Kern. Er verwendet die Vektormathematik von Three.js. Gesäte Quantile erhalten individuelle Eigenschaften beim Verstellen der Regler.
- Ein räumliches Raster erfasst jedes benachbarte Paar einmal. Frequenzdifferenz und Abstand bestimmen eine symmetrische Resonanz. Die aufsummierte Nachbarschaftswirkung erhöht das Eigenlicht mit Sättigung und zeitlichem Abklingen.
- Tanzpaare erhalten bei ihrer Bildung eine feste Dauer, eine Umlaufebene und gegenüberliegende Bahnziele. Abbruchschwelle, Haltezeit, Ausblendung, Loslösung und Cooldown begrenzen die Bindung. Beim Haupttier kreist der Partner um dessen aktuelle Position.
- Der globale Modus bestimmt das hellste und zweithellste wahrgenommene Tier einmal pro Schritt. Lokale Sichtweite und Entfernungsgewichtung wählen Ziele exakt nach ihrem individuellen Score.
- `src/clock.ts` steuert feste Schritte von 1/60 s. Maximal fünf Schritte pro Renderbild begrenzen die Aufhollast. In einem verdeckten Tab ruht die Simulation.
- `src/world.ts` und `src/forest-art.ts` erzeugen Baumpositionen, Kollisionszylinder und zusammengefasste Waldgeometrie. Geometrieänderungen erneuern den Wald mit kurzer Verzögerung.
- `src/renderer.ts` zeichnet die Tiere gemeinsam als perspektivische WebGL-Punkte. HDR-Farben, Tone Mapping, Tiefentest und Nebel staffeln die Szene. Der selektive Bloom wird radial pro Lichtpunkt berechnet. Dadurch bleiben die Lichthöfe rund und der Wald verdeckt sie in der Tiefe. Die Spuren verwenden einen begrenzten Ringpuffer.
- `src/main.ts` und `src/panel.ts` verbinden Simulation, Renderer, Persistenz und Bedienung.

## Prüfstand

Die Tests decken unter anderem Seed-Reproduzierbarkeit, Pulsperiode, Phasenkontinuität, Abstands- und Frequenzresonanz, Aufhellung, Umlaufbewegung, Cooldown, Teilchenentfernung, Zielwahl, überlappende Positionen und unterschiedliche Renderfrequenzen ab. Der Dauerlauf prüft jede virtuelle Sekunde endliche Koordinaten und Geschwindigkeiten, Lichtobergrenze, Teilchenzahl und gegenseitige Partnerreferenzen.

Im Codex-In-App-Browser wurden Waldtiefe, Lichtpunkte, Bloom, Presetwechsel, Pause, das Parameterpanel und der rahmenlose Präsentationsmodus geprüft. Eine Stichprobe im auf 1920 × 1080 gesetzten Browserfenster mit Qualität **Hoch** ergab folgende Anzeigen. Auf dem Windows-Rechner liefen parallel Entwicklungswerkzeuge und der Simulations-Dauertest.

| Glühwürmchen | Abgelesene Bildrate |
| ---: | ---: |
| 120 | 47 FPS |
| 300 | 42 FPS |
| 1000 | 21–30 FPS |

Der Rechner meldete einen Intel Core i7-7500U, Intel HD Graphics 620 und NVIDIA GeForce 940MX. Der vom eingebetteten Browser verwendete Grafikadapter wurde nicht ermittelt. Die Werte sind kurze Beobachtungen. Die tatsächliche Projektionshardware, ihr Pixelverhältnis und die Dichte des Schwarms beeinflussen die Bildrate. **Bildqualität**, **Renderauflösung** und **Pixeldichte-Limit** steuern die Grafiklast. Bei großen dichten Gruppen steigt zusätzlich der Aufwand für die Paarvergleiche.

