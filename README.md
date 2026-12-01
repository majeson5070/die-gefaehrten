# Gefährten · Rollenspiel

Ein Fan-Rollenspiel für den Browser. Reise mit Frodo und seinen Freunden vom Auenland nach Bruchtal. Sammle Weggefährten, kämpfe gegen Schwarze Reiter, löse Nebenquests und überlebe Wetter, Jahreszeiten und lange Nächte.

**Jetzt spielen:** https://majeson5070.github.io/die-gefaehrten/

Das Spiel läuft komplett offline. Es ist eine einzige HTML-Datei. Kein Download, keine Anmeldung, kein Programm nötig. Es funktioniert am besten am Handy oder Tablet, auch auf dem Computer.

## Der Weg der Gefährten

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 170" font-family="Segoe UI, system-ui, sans-serif">
  <rect width="720" height="170" fill="#141824" rx="14"/>
  <path d="M60 110 C 160 60, 260 150, 360 100 S 560 50, 660 90" stroke="#c9a24a" stroke-width="4" fill="none" stroke-dasharray="10 7" stroke-linecap="round"/>
  <circle cx="60" cy="110" r="13" fill="#7fc97f" stroke="#141824" stroke-width="3"/>
  <circle cx="235" cy="112" r="11" fill="#e8ecf6" stroke="#141824" stroke-width="3"/>
  <circle cx="405" cy="102" r="12" fill="#8f9bb3" stroke="#141824" stroke-width="3"/>
  <circle cx="660" cy="90" r="13" fill="#9ad0ff" stroke="#141824" stroke-width="3"/>
  <text x="60" y="143" fill="#e8ecf6" font-size="15" text-anchor="middle" font-weight="700">Auenland</text>
  <text x="235" y="143" fill="#e8ecf6" font-size="15" text-anchor="middle" font-weight="700">Bree</text>
  <text x="405" y="143" fill="#e8ecf6" font-size="15" text-anchor="middle" font-weight="700">Wetterberg</text>
  <text x="660" y="62" fill="#9ad0ff" font-size="15" text-anchor="middle" font-weight="700">Bruchtal</text>
  <text x="360" y="30" fill="#c9a24a" font-size="16" text-anchor="middle" font-weight="700">⚔️ 8 Gegner · 8 Nebenquests · 7 Helden</text>
</svg>
```

## Steuerung

- **Ein Finger tippen:** Frodo läuft dorthin. Ein goldener Ring zeigt das Ziel.
- **Zwei Finger:** Kamera zoomen (Auf und zu) und drehen.
- **Knöpfe am Rand:** Kämpfen, Rasten, Heilen, Einkaufen.
- **Speichern:** passiert automatisch. Beim nächsten Öffnen geht die Reise weiter.

## Was das Spiel hat

- Eine große Welt (192 mal 144 Felder) mit Wäldern, Sümpfen, Seen, Höhlen und Gebirge
- 7 Helden, die unterwegs zur Gruppe stoßen
- Schwarze Reiter, Wölfe, Orks, Trolle, eine Spinne und mehr (8 Gegnerarten)
- 8 Nebenquests mit Gold und Belohnungen
- Händler in Bree und im Dorf Archet (Salben, Elixier, Elbenmantel)
- Wetter (Regen, Dunst), Tag und Nacht, vier Jahreszeiten
- Sound komplett aus dem Code erzeugt, ohne Audiodateien

## Technik

- **Eine Datei:** Das ganze Spiel ist `index.html`. Es nutzt WebGL für echte 3D-Optik.
- **Ohne Abhängigkeiten:** kein Bau-Schritt, kein Paket-Manager, kein Netz nötig.
- **Automatische Tests:** 205 Logik-Checks und 257 Generalproben-Checks laufen bei jedem Push.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 120" font-family="Segoe UI, system-ui, sans-serif">
  <rect width="720" height="120" fill="#141824" rx="14"/>
  <rect x="30" y="40" width="150" height="44" rx="10" fill="#1f6feb"/>
  <rect x="210" y="40" width="150" height="44" rx="10" fill="#2ea04f"/>
  <rect x="390" y="40" width="150" height="44" rx="10" fill="#a371f7"/>
  <rect x="570" y="40" width="150" height="44" rx="10" fill="#c9a24a"/>
  <path d="M180 62 L 210 62" stroke="#e8ecf6" stroke-width="3"/>
  <path d="M360 62 L 390 62" stroke="#e8ecf6" stroke-width="3"/>
  <path d="M540 62 L 570 62" stroke="#e8ecf6" stroke-width="3"/>
  <text x="105" y="67" fill="#fff" font-size="15" text-anchor="middle" font-weight="700">Push</text>
  <text x="285" y="67" fill="#fff" font-size="15" text-anchor="middle" font-weight="700">462 Tests</text>
  <text x="465" y="67" fill="#fff" font-size="15" text-anchor="middle" font-weight="700">GitHub Pages</text>
  <text x="645" y="67" fill="#141824" font-size="15" text-anchor="middle" font-weight="700">Spielen</text>
</svg>
```

## Projektstruktur

| Datei | Zweck |
| --- | --- |
| `index.html` | Das komplette Spiel |
| `CANVAS.md` | Master-Kopie des Spiels (Quelle der Wahrheit) |
| `tests/tests_logic.js` | 205 Logik-Checks (Spielregeln) |
| `tests/tests_mock.js` | 257 Generalproben-Checks (Start, Kampf, Speichern, Siegel) |
| `CHANGELOG.md` | Alle Versionen seit V1 |

## Tests selbst laufen lassen

Node.js ab Version 18 genügt. Es muss nichts installiert werden.

```
node tests/tests_logic.js
node tests/tests_mock.js
```

Oder mit npm: `npm test`

## Rechtliches

Dies ist eine inoffizielle Fan-Hommage an "Der Herr der Ringe". Es ist kein offizielles Produkt und steht in keiner Verbindung zu den Rechteinhabern. Alle Namen werden nur als private Hommage genutzt.
