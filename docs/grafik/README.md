# Grafik - Auftraege an Codex

Codex arbeitet als Grafiker nach Auftraegen von Claude. Einstieg fuer Codex: `AGENTS.md` (Repo-Wurzel).

- `LEITPLANKEN.md` - Fotorealismus-Regeln, Messwerte, Abnahme (verbindlich)
- `AUFTRAG_VORLAGE.md` - Vorlage fuer neue Auftraege
- `auftraege/` - die Auftraege, `berichte/` - die Abnahmeberichte von Codex

## Ablauf

1. Claude schreibt den Auftrag (Ist-Zustand mit Bildern und Messwerten, Referenz, Vertrag, Abnahmewerte) und setzt Status «offen».
2. Codex arbeitet im eigenen Worktree auf `codex/Gnn-*` und schreibt den Bericht. Hat er kein Netz, committet er lokal und meldet
   «fertig»; Claude holt den Branch vom lokalen Pfad, pusht ihn und oeffnet den PR.
3. Claude prueft (Leitplanken Kap. 6, eigene Messung, Augenmass) -> «zurueck» mit konkreten Punkten oder Merge nach `develop`.
4. Noetige Code-Aenderungen (Licht, Tonemapping, Shader) aus den Berichten setzt Claude um.
5. `main` und Releases nur auf Auftrag des Users.

## Auftraege

| Nr. | Thema | Prioritaet | Status |
|---|---|---|---|
| [G01](auftraege/G01-rack-tueren-korpus.md) | Rack-Tueren (Lochblech) und Rack-Korpus | 1 | abgenommen 2026-12-28 (PR #39, HD-PR #1), [Pruefung](pruefung/2026-12-28-G01.md) |
| [G02](auftraege/G02-serverraum-licht-boden.md) | Serverraum: Licht, Doppelboden, Waende | 2 | abgenommen 2026-12-29 (PR #40, HD-PR #2), [Pruefung](pruefung/2026-12-29-G02.md) |
| [G03](auftraege/G03-gebaeude-aussen.md) | Gebaeude aussen: Fassade, Attika, Sockel, Eingang | 3 | abgenommen 2026-12-29 (PR #41, HD-PR #3), [Pruefung](pruefung/2026-12-29-G03.md) |
| [G04](auftraege/G04-buero-feinschliff.md) | Bueros: Bilder, Stuehle, Tageslicht, Kontaktschatten | 4 | abgenommen 2026-12-30 (PR #42, HD-PR #4), [Pruefung](pruefung/2026-12-30-G04.md) |
| [G05](auftraege/G05-vegetation.md) | Baeume, Buesche, Wiese, Ferne | 5 | abgenommen 2026-12-30 (PR #44, HD-PR #5), [Pruefung](pruefung/2026-12-30-G05.md) |
| [G06](auftraege/G06-netzgeraete-rack.md) | Netzgeraete im Rack: Switch, Router, Firewall, Server, Patchpanel (Ports, SFP, Lochung, Siebdruck; Nahansicht 30-50 cm) | 6 | abgenommen 2026-12-30 nach Nacharbeit (PR #45, HD-PR #6), [Pruefung](pruefung/2026-12-30-G06.md) |
| [G07](auftraege/G07-kabel-stecker.md) | Kabel und Stecker: RJ45 klar mit Tuelle, LC, C13/C14, SFP-Modul, Klettbinder, Mantel- und Buendel-Material (kabel.glb, Einbau Claude) | 7 | abgenommen 2026-12-30, Einbau Claude, [Pruefung](pruefung/2026-12-30-G07.md) |
| [G08](auftraege/G08-endgeraete.md) | Endgeraete am Arbeitsplatz: PC mit Monitor, IP-Telefon, Konferenztelefon, Drucker, Access Point, Dock (kit.glb) | 8 | abgenommen 2026-12-31 nach Nacharbeit (PR #47, HD-PR #9), [Pruefung](pruefung/2026-12-31-G08.md) |
| [G09](auftraege/G09-serverraum-ausstattung.md) | Serverraum-Ausstattung und Vorfaelle: Kuehler, Einhausung, Pruefrahmen, Gitterrinnen, Loescher, Sprinkler, Notausgang; BadUSB, Brand (Flipbooks), Ueberspannung, Diebstahl (vorfall.glb, Einbau Claude) | 9 | offen 2026-12-31 |

Ausgangsmessung: `blender/render/qualitaet/bericht.md` vom 2026-12-24 (Web SSIM-Mittel 0.862, schwaechste Ansichten
im Serverraum: view_desk 0.600, view_glass 0.719, view_bench 0.738, view_door 0.741).
