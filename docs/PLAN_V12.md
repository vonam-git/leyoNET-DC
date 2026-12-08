# Plan v12 – Gang hinter der Tür, Aufräumen an den Wänden, Leuchtbuchstaben (2026-12-08)

Auslöser (User 2026-12-08): Saugheber neben den Feuerlöscher, damit er kein Graffiti verdeckt; der neue Kasten
(Unterverteilung für den Strom) ebenso; Schriftzug in Schreibmaschinenschrift in warmer Farbe; durch die Tür kein
Licht, sondern ein begehbarer Gang, wo später ein Bürokomplex entsteht (Büros, Arbeitsplätze, Servicedesk).
Nachtrag: Netzplan-Bildschirm ausschaltbar; die Buchstaben leuchten von innen in ihrer Farbe statt Lichterkette.

## Umgesetzt

- Unterverteilung an der linken Wand bei y 0.95 (zwischen Vorderwand und ly-Graffiti y 2.0–3.2), Stromrinnen-Stich folgt.
- Saugheber-Halterung an der rechten Wand bei y 1.55, neben dem Feuerlöscher (y 1.10), Blick in den Raum.
- Statue: Courier Prime Bold (OFL, nur als Geometrie), warmes Kupfer; Leuchtbuchstaben (bernstein): Front leuchtet, Flanken
  schwächer, Schein auf den Sockel; Schalter «Garten» wie bisher.
- Tür: Rahmen (`door_frame`) und Blatt (`door`, Ursprung im Scharnier) getrennt; Blatt schwenkt mit E in den Gang.
- Gang (`corridor_*`, eigene Lightmap): 8 × 2 m, 2,7 m hoch, Linoleum, warmweisse Wände, Deckenleuchten; drei
  geschlossene Türen mit Schild (Servicedesk, Büros, Besprechung) – E zeigt «bald: Bürokomplex».
- Netzplan-Bildschirm: R schaltet aus/ein, E öffnet den Plan (schaltet dabei ein).

## Später (eigener Plan)

- Bürokomplex hinter den Gang-Türen: Büros mit Arbeitsplätzen, Servicedesk, Besprechung.
