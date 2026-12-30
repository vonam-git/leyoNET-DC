# Projekt: leyonet DC Assets

## Regeln
- Blender nur headless: blender -b -P blender/tasks/<skript>.py
- Jedes Task-Skript MUSS am Ende rendern: Frontview + Turntable nach blender/render/
- Nach jedem Build: Polycount-Report (blender/check_mesh.py):
  max 50k Tris pro Device, max 300k pro Raum, sonst optimieren und erneut
- Nur Principled BSDF (PBR), Texturen von Poly Haven oder ambientCG (beide CC0) oder prozedural
- Export NUR via blender/lib/bake.py -> assets/out/*.glb, danach gltf-transform
  (Run C, UASTC/ETC1S-Split; massgeblich ist bake.OPTIMIZE_CMD, steht im *.bake.json):
  npx gltf-transform optimize in.glb tmp.glb --compress false --texture-compress false \
      --join false --palette false --instance false
  nice -n 19 npx gltf-transform uastc tmp.glb tmp.glb --slots normalTexture --level 2 --zstd 18 --jobs 2
  nice -n 19 npx gltf-transform etc1s tmp.glb tmp.glb --slots '!normalTexture' --jobs 2
  npx gltf-transform draco tmp.glb out.glb   (Draco zuletzt, sonst dekodieren uastc/etc1s es wieder)
  join/palette/instance aus: sonst gehen <geraet>_led_p<nn>-Nodes und LED-Materialien verloren.
  Figur (character.glb) nicht durch diese Kette (keine Draco/KTX2 noetig, < 8 MB).
- ORM wird pro ambientCG-Set geteilt (textures.py), Material-Unterschied via
  roughnessFactor/metallicFactor; nur Wear-Materialien haben eigene ORM. ORM immer 1K.
- Figuren: Mixamo-FBX importieren und als GLB exportieren. Nie selbst riggen.
- Bei Fehlern: Skript lesen, fixen, neu laufen lassen. Max 5 Iterationen, dann Stopp + Report.
- Neue lib-Funktionen immer zuerst einzeln testen (kleiner Task, ein Render), dann kombinieren.

## Realismus-Regeln (ab sofort für ALLE neuen und bestehenden Assets)

1. Kanten: Jedes Würfel-/Primitiv-Objekt bekommt einen Bevel-Modifier.
   Geraete/Detailteile: Bevel 0.0005 m (0.5 mm), 2 Segmente.
   Raeume/grosse Objekte: Bevel 0.002 m (2 mm), 3 Segmente.
   Kein Objekt darf eine scharfe, unbevelt Kante behalten.

2. Materialien: Nur echte PBR-Textur-Sets von ambientCG oder Poly Haven (CC0).
   Pro Material MUSS gesetzt sein: Base Color + Normal Map + Roughness Map.
   Reine Flat-Color-Materialien sind nur noch erlaubt fuer: LED-Emissives,
   Teilgroesse unter 1 cm. Roughness variiert leicht (Noise) bei grossen
   Flaechen - kein Material darf perfekt gleichmaessig glatt sein.

3. Scene-Realismus-Check: Am Ende jedes Raum-Builds den Prompt
   "Vergleiche mit docs/refs/" - Render vs. Referenzfoto, mind. 3 Unterschiede
   benennen und die Top-Fixes umsetzen.

4. Verschleiss-Pass: Bei Geraeten und Raeumen ein dezentes Wear-Decal
   (Fingerabdruecke, Staub, Kratzer als Roughness-Map-Variation), max. 3 pro
   Geraet, nie uebertrieben.

5. Kabel: Bündel immer mit CatmullRom-Kurven und leichtem Durchhang bauen,
   nie taut-gespannt. Kabelbinder-Elemente alle ~30 cm.

Vor dem Export gilt weiterhin: Polycount-Limits und bake.py-Regeln von oben.

## HD-Stufe (Desktop-App, Plan v15, User 2026-12-10)

- Ein Spiel, eine Codebasis: HD ist nur ein zusaetzlicher Asset-Satz + Effekte, kein eigenes Spiel.
  Kein Level darf etwas voraussetzen, das nur in HD geht.
- Alle Regeln oben gelten auch fuer HD, ausser diesen Grenzen (bestaetigt, User 2026-12-16):
  max 150k Tris pro Device, max 1.5M pro Raum, Texturen/ORM bis 2K, Lightmaps bis 4096,
  HD-GLB bis 200 MB je Datei (User 2026-12-23), Textur-Grafikspeicher je GLB < 512 MB (check-hd.mjs).
- HD-Assets und HD-Blender-Tasks sind PRIVAT: Repo vonam-git/leyoNET-DC-hd (privat, Git LFS),
  Ablage lokal assets/hd/ und blender/tasks_hd/. Nie ins oeffentliche Repo committen
  (.gitignore), nie als Submodul einbinden. HD-Tasks nutzen die oeffentliche blender/lib/.
- HD-GLBs haben exakt dieselben Node-Namen, Slots und Manifeste wie die Web-GLBs
  (<geraet>_led_p<nn>, Dosen, Kollider), sonst funktionieren Spiel und Tests nicht in beiden Stufen.
- Web-Assets (assets/out/) bleiben die Pflicht-Stufe; HD wird immer zusaetzlich gebaut, nie statt dessen.

## Projekt-Kontext
- Das Gesamtkonzept liegt in docs/KONZEPT.md - lies es vor grossen
  Aufgaben und halte dich an Architektur, Asset-Regeln und
  Arbeitsdisziplin (Kapitel 3 und 11) dort.
- Aktuelle Phase laut Konzept-Roadmap: "Raum v2" / danach "Charakter-Integration".
- Melde dich, wenn ein Auftrag aus dem Konzept eine Regel verletzen wuerde
  (Polycount, Namenskonventionen, Architektur) - statt still abzuweichen.

## Git-Workflow (ab sofort verbindlich)

- Remote: origin = git@github.com:vonam-git/leyoNET-DC.git
- Arbeitsbranch: develop (geht NICHT live; live auf dc.leyonet.ch geht nur main, User 2026-11-24). ALLE Commits und Pushes
  gehen auf develop: git checkout develop && git push origin develop
- main nur via Pull Request develop -> main (Branch-Schutz, KONZEPT Kap. 11).
  NIE direkt auf main committen oder pushen, keine Merges nach main ohne
  Auftrag des Users.
- Nach JEDEM abgeschlossenen Auftrag bzw. jedem sinnvollen Schritt:
  git add <nur die betroffenen Dateien> && git commit -m "<typ>: <was>"
  (Typen: feat, fix, perf, docs, checkpoint, chore = Wartung/Aufraeumen)
- Push nur auf origin develop: git push origin develop
- Vor jedem groesseren neuen Auftrag: "checkpoint"-Commit, damit
  Rollbacks einfach sind
- NIEMALS: git push --force, git reset --hard, git push origin main, Commit von
  blender/render/, node_modules/, .env oder grossen Binaerdateien
  ausserhalb assets/out/
- .gitignore pflegen, wenn neue Artefakt-Typen auftreten

### Was ins Git gehoert (Grundsatz, 2026-11-19)

- NUR Quellcode: blender/, game/, docs/, CLAUDE.md
- und optimierte Endprodukte: assets/out/*.glb, unter 30 MB je Datei
  (+ deren kleine JSON-Begleitdateien *.bake.json / *.manifest.json, die das Spiel importiert)
- NICHT: Roh-Downloads (assets/src/mixamo/, assets/src/ambientcg/), Roh-Exporte
  (*.raw.glb, *.opt.glb), Texturen-Rohmaterial (assets/textures/), Renders
  (blender/render/), Build-Zwischenstaende (assets/build/), node_modules/, __pycache__/
- Roh-Daten bleiben lokal und sind reproduzierbar (fetch_ambientcg.py, Mixamo-Download,
  Blender-Tasks). Bereits getrackte Pfade nur per git rm --cached entfernen, ohne
  Historien-Umbau.

## Grafik-Auftraege an Codex (User 2026-12-28)

- Codex arbeitet im Repo als Grafiker, nur nach Auftraegen in docs/grafik/auftraege/ (Einstieg fuer Codex: AGENTS.md).
- Claude ist Auftraggeber und Abnehmer: Auftraege schreiben (Vorlage docs/grafik/AUFTRAG_VORLAGE.md, Ist-Zustand mit
  Bildern + Messwerten, Referenz, Vertrag, Abnahmewerte), PRs von codex/* nach Leitplanken (docs/grafik/LEITPLANKEN.md
  Kap. 6) pruefen, selbst nachmessen (qualitaet.mjs, ueberlappung.mjs, npm run check), dann nach develop mergen oder mit
  konkreten Punkten zurueckgeben. Code-Vorschlaege aus den Berichten setzt Claude um.
- Merge von codex/*-PRs nach develop ist erlaubt; main weiterhin nur auf Auftrag des Users.
