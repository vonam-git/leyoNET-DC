# Desktop-App (Plan v14 C8)

leyoNET DC als installierbare App für Windows und Linux, gebaut mit Tauri 2 (wie leyoNET, `vendor/leyonet/src-tauri`).
Die App liefert `game/dist` samt allen GLBs lokal aus und startet ohne Internet. macOS folgt später (Signierung).

## Aufbau

- `desktop/package.json`: Tauri-CLI (`npm run build`, `npm run build:linux`, `npm run dev`)
- `desktop/src-tauri/`: Rust-Hülle ohne Zusatzrechte (`capabilities/default.json` leer), `tauri.conf.json`
  (Version aus `game/package.json`, Inhalt `../../game/dist`, baut vorher `game` mit `npm run build`)
- `desktop/src-tauri/THIRD_PARTY_RUST.md`: Lizenzen der Rust-Pakete, erzeugt mit `cargo about generate about.hbs -o THIRD_PARTY_RUST.md`
- Spiel: `game/src/desktop.js` erkennt die App (`DESKTOP`), Server-Adresse (Einstellungen → Server), WebGL2-Prüfung beim Start
- Server: CORS nur für `tauri://localhost`, `http(s)://tauri.localhost` und nie für `/api/admin` (Anmeldung per Bearer-Token, keine Cookies)

## Funktionsumfang

- Offline: alle Einzel-Levels, Sandbox, Level-Editor, Spielstände als Datei bzw. im App-Speicher, Zugangscodes wie im Web
- Klasse, Team, Verbund: nur mit eingetragenem Server (z. B. `dc.leyonet.ch` oder ein Schulserver; ohne TLS nur im lokalen Netz).
  Ohne Adresse bleiben diese Menüs grau.
- Ohne WebGL2 (alte Grafiktreiber) zeigt die App eine Meldung statt eines schwarzen Fensters.

## Bauen

Lokal (Linux, VM): Rust per rustup, dazu
`sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`.

    cd desktop && npm ci && npm run build:linux
    # -> desktop/src-tauri/target/release/bundle/{deb,appimage}/

Testen ohne Bildschirm: `env -u WAYLAND_DISPLAY GDK_BACKEND=x11 xvfb-run -a target/release/leyonet-dc`
(ohne `GDK_BACKEND=x11` öffnet sich das Fenster auf dem Wayland-Desktop statt im xvfb).

CI: `.github/workflows/desktop.yml` baut Windows (NSIS `.exe`, `.msi`) und Linux (`.deb`, `.AppImage`). Beim Tag `v*.*.*`
hängt es die Installer mit festen Namen (`leyoNET-DC-Windows-Setup.exe` …) an den Release-Entwurf aus `release.yml`;
von Hand gestartet nur als Artefakte des Laufs.

## Mit HD-Grafik (privat)

Nur mit dem privaten HD-Satz (`assets/hd`, Plan v15): `HD_ASSETS=1 npx tauri build --bundles deb`. Für Windows der Workflow
«Desktop HD» im privaten Repo. Danach Einstellungen → Grafik → «HD» → «Jetzt neu laden». Ein so gebautes `game/dist` gehört nie auf
eine öffentliche Website. Ohne `HD_ASSETS=1` ist kein HD im Build und die Stufe erscheint nicht.

## Nicht signiert

Die Installer sind nicht signiert (User 2026-12-09). Windows SmartScreen meldet «Unbekannter Herausgeber»:
«Weitere Informationen» → «Trotzdem ausführen». Updates: neue Version drüber installieren (kein Auto-Update).
