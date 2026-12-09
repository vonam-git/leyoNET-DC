"""Plan v14 C3: Grundriss-Vorschlag (Variante A Ostfluegel, Variante B kompakt) als SVG -> PNG (Chromium headless).
Masse aus blender/lib/room_v3.py (Serverraum, Gang) und office_v1.py (Bueros, Servicedesk, Besprechung).

Aufruf: python3 scripts/grundriss_v14.py <ordner>  -> grundriss_A.svg, grundriss_B.svg
PNG:    chrome --headless --no-sandbox --hide-scrollbars --window-size=<W>,<H> --screenshot=<ordner>/grundriss_A.png file://<ordner>/grundriss_A.svg
        (W, H gibt das Skript aus). Ergebnis User 2026-12-09: Variante A, Bilder in docs/bilder/plan_v14/."""
import sys

S = 46            # px je Meter
X0, X1, Y0, Y1 = -5.2, 18.2, -9.0, 7.0
PAD_T, PAD_B = 70, 150
W = int((X1 - X0) * S) + 40
H = int((Y1 - Y0) * S) + PAD_T + PAD_B


def px(x):
    return 20 + (x - X0) * S


def py(y):
    return PAD_T + (Y1 - y) * S


out = []


def rect(x0, y0, x1, y1, fill, stroke="#333", sw=2, dash=None, op=1.0):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    out.append(f'<rect x="{px(x0):.1f}" y="{py(y1):.1f}" width="{(x1 - x0) * S:.1f}" height="{(y1 - y0) * S:.1f}" '
               f'fill="{fill}" fill-opacity="{op}" stroke="{stroke}" stroke-width="{sw}"{d}/>')


def text(x, y, s, size=13, weight="normal", color="#222", anchor="middle"):
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    out.append(f'<text x="{px(x):.1f}" y="{py(y):.1f}" font-size="{size}" font-weight="{weight}" fill="{color}" '
               f'text-anchor="{anchor}" font-family="DejaVu Sans, sans-serif">{s}</text>')


def room(x0, y0, x1, y1, name, new=False, sub=None):
    rect(x0, y0, x1, y1, "#d9ecff" if new else "#eceae6", "#1d5fa8" if new else "#555", 2.5 if new else 2)
    cx = (x0 + x1) / 2
    top = y1 - 0.42 if y1 - y0 > 2.1 else (y0 + y1) / 2 + 0.12
    text(cx, top, name, 13, "bold", "#0d3d73" if new else "#333")
    text(cx, top - 0.36, sub if sub is not None else f"{x1 - x0:.1f} × {y1 - y0:.1f} m", 10.5, color="#555")


def door(x, y, horiz=True, w=1.0):
    if horiz:
        out.append(f'<line x1="{px(x - w / 2):.1f}" y1="{py(y):.1f}" x2="{px(x + w / 2):.1f}" y2="{py(y):.1f}" stroke="#fff" stroke-width="6"/>')
        out.append(f'<line x1="{px(x - w / 2):.1f}" y1="{py(y):.1f}" x2="{px(x + w / 2):.1f}" y2="{py(y):.1f}" stroke="#c77700" stroke-width="2" stroke-dasharray="4 3"/>')
    else:
        out.append(f'<line x1="{px(x):.1f}" y1="{py(y - w / 2):.1f}" x2="{px(x):.1f}" y2="{py(y + w / 2):.1f}" stroke="#fff" stroke-width="6"/>')
        out.append(f'<line x1="{px(x):.1f}" y1="{py(y - w / 2):.1f}" x2="{px(x):.1f}" y2="{py(y + w / 2):.1f}" stroke="#c77700" stroke-width="2" stroke-dasharray="4 3"/>')


def desk(x, y, label, along_y=True, new=False):
    w, d = (0.8, 1.6) if along_y else (1.6, 0.8)
    rect(x - w / 2, y - d / 2, x + w / 2, y + d / 2, "#b98b5a" if not new else "#e0a35f", "#6b4a26", 1)
    text(x, y - 0.08, label, 10, "bold", "#fff")


def ap(x, y):
    out.append(f'<circle cx="{px(x):.1f}" cy="{py(y):.1f}" r="9" fill="#fff" stroke="#7b2cbf" stroke-width="2"/>')
    out.append(f'<circle cx="{px(x):.1f}" cy="{py(y):.1f}" r="{3.0 * S:.1f}" fill="#7b2cbf" fill-opacity="0.03" stroke="#7b2cbf" stroke-opacity="0.18" stroke-dasharray="3 4"/>')
    text(x, y - 0.08, "AP", 8, "bold", "#7b2cbf")


def phone(x, y):
    out.append(f'<rect x="{px(x) - 4:.1f}" y="{py(y) - 4:.1f}" width="8" height="8" fill="#2a9d8f"/>')


def build(variant):
    out.clear()
    title = ("Variante A (Vorschlag): Ostflügel am verlängerten Gang" if variant == "A"
             else "Variante B (kompakt): Technik und Druck in der Westecke, kein neuer Flügel")
    out.append(f'<rect width="{W}" height="{H}" fill="#f7f9f4"/>')
    out.append(f'<text x="20" y="32" font-size="17" font-weight="bold" font-family="DejaVu Sans, sans-serif" fill="#111">leyoNET DC – Grundriss Plan v14 C3 · {title}</text>')
    out.append(f'<text x="20" y="54" font-size="12" font-family="DejaVu Sans, sans-serif" fill="#555">Ansicht von oben, Norden oben (Glasfront/Statue). Grau = besteht, blau = neu. Raster 1 m.</text>')
    # Raster
    for gx in range(int(X0), int(X1) + 1):
        out.append(f'<line x1="{px(gx)}" y1="{py(Y1)}" x2="{px(gx)}" y2="{py(Y0)}" stroke="#e3e7df" stroke-width="1"/>')
    for gy in range(int(Y0), int(Y1) + 1):
        out.append(f'<line x1="{px(X0)}" y1="{py(gy)}" x2="{px(X1)}" y2="{py(gy)}" stroke="#e3e7df" stroke-width="1"/>')
    text(2.6, 6.55, "Wiese · Statue (y 17) · Glasfront ↑", 11, color="#4d7a2e")

    # --- Bestand
    room(0, 0, 8, 6, "Serverraum", sub="8 × 6 m · 2 Rack-Reihen")
    out.append(f'<line x1="{px(0)}" y1="{py(6)}" x2="{px(8)}" y2="{py(6)}" stroke="#4aa3df" stroke-width="5"/>')
    for row_y in (0.9, 3.3):
        rect(1.6, row_y, 4.0, row_y + 1.2, "#3b3f46", "#222", 1, op=0.55)
    door(6.7, 0, True)
    room(0, -2.2, 8, -0.2, "Gang", sub="")
    room(0, -8.4, 5.2, -2.4, "Grossraumbüro", sub="5.2 × 6 m · B1–B6")
    room(5.4, -8.4, 8, -2.4, "Servicedesk", sub="S1, S2 · Theke weg")
    room(-4.4, -5.4, -0.2, -0.2, "Besprechung", sub="4.2 × 5 m · K1")
    door(2.6, -2.3, True)
    door(6.7, -2.3, True)
    door(-0.1, -1.2, False)
    for (x, y, l) in ((0.49, -3.6, "B1"), (0.49, -5.4, "B2"), (0.49, -7.2, "B3"), (4.71, -7.2, "B4"), (4.71, -5.4, "B5"), (4.71, -3.6, "B6")):
        desk(x, y, l)
        phone(x + (0.25 if x < 2 else -0.25), y + 0.55)
    for (x, y, l) in ((7.51, -5.2, "S1"), (7.51, -7.0, "S2")):
        desk(x, y, l)
        phone(x - 0.25, y + 0.55)
    rect(-3.7, -4.3, -0.9, -3.1, "#b98b5a", "#6b4a26", 1)
    text(-2.3, -3.8, "Tisch 8 P.", 10, "bold", "#fff")
    phone(-2.3, -3.4)
    ap(2.6, -6.0); ap(6.4, -6.0); ap(-2.3, -2.4)

    if variant == "A":
        # Gang verlaengert nach Osten, Haupteingang am Ende
        room(8.2, -2.2, 16.6, -0.2, "Gang (verlängert)", new=True, sub="")
        door(16.6, -1.2, False, 1.4)
        text(16.85, -1.25, "Eingang", 11, "bold", "#c77700", "start")
        # Nordseite (an der Ostwand des Serverraums)
        room(8.2, 0, 10.4, 2.6, "Etagenvert.", new=True, sub="2.2 × 2.6 m")
        rect(9.6, 0.2, 10.3, 1.1, "#3b3f46", "#222", 1, op=0.8)
        text(9.95, 0.55, "12 HE", 9, "bold", "#fff")
        out.append(f'<path d="M{px(7.2)},{py(0.65)} L{px(9.6)},{py(0.65)}" stroke="#f28c28" stroke-width="3" stroke-dasharray="7 4" fill="none"/>')
        text(8.2, 0.85, "LWL", 10, "bold", "#f28c28")
        room(10.6, 0, 13.0, 2.6, "Druck / Kopie", new=True, sub="2.4 × 2.6 m · MFP")
        room(13.2, 0, 16.6, 4.0, "Büro Leitung", new=True, sub="3.4 × 4 m · L1")
        desk(15.9, 1.4, "L1", True, True); phone(15.65, 1.95)
        for x in (9.3, 11.8, 14.9):
            door(x, -0.1, True)
        # Suedseite: zweites Grossraumbuero + Empfang am Eingang
        room(8.2, -8.4, 13.4, -2.4, "Grossraumbüro 2", new=True, sub="5.2 × 6 m · B7–B12")
        for (x, y, l) in ((8.69, -3.6, "B7"), (8.69, -5.4, "B8"), (8.69, -7.2, "B9"), (12.91, -7.2, "B10"), (12.91, -5.4, "B11"), (12.91, -3.6, "B12")):
            desk(x, y, l, True, True)
            phone(x + (0.25 if x < 10 else -0.25), y + 0.55)
        room(13.6, -6.0, 16.6, -2.4, "Empfang", new=True, sub="3 × 3.6 m · Gäste-WLAN")
        rect(14.0, -4.6, 16.0, -4.1, "#e0a35f", "#6b4a26", 1)
        text(15.0, -4.45, "Theke E1", 9, "bold", "#fff")
        door(10.8, -2.3, True); door(15.1, -2.3, True)
        ap(10.8, -6.0); ap(15.1, -5.3); ap(14.2, 1.6); ap(9.6, -1.2)
        notes = ["Neu: Gang +8.4 m nach Osten mit Haupteingang · Etagenverteiler direkt an der Serverraum-Ostwand (kurze Glasfaser)",
                 "Druck/Kopie (Drucker aus dem Sideboard zieht um), Büro Leitung (L1), Grossraumbüro 2 (6 Plätze B7–B12), Empfang (E1, Gäste-WLAN-Voucher)",
                 "Eigenes GLB office_ext.glb (lädt nach), Ziel < 5 MB / < 150k Tris · ■ = IP-Telefon-Platz · AP = Montagepunkt Decke (Kreis ≈ 3 m Reichweite)"]
    else:
        room(-4.4, -8.4, -2.4, -5.6, "Druck / Kopie", new=True, sub="2 × 2.8 m")
        room(-2.2, -8.4, -0.2, -5.6, "Etagen-", new=True, sub="verteiler 2 × 2.8 m")
        door(-0.1, -6.2, False, 0.9)
        text(-0.05, -6.95, "Tür vom Büro", 9, color="#c77700", anchor="start")
        out.append(f'<path d="M{px(1.0)},{py(0)} L{px(1.0)},{py(-0.2)} L{px(-1.2)},{py(-0.2)} L{px(-1.2)},{py(-5.6)}" stroke="#f28c28" stroke-width="3" stroke-dasharray="7 4" fill="none"/>')
        text(-1.0, -4.0, "Glasfaser", 10, "bold", "#f28c28", "start")
        ap(-3.4, -7.0)
        notes = ["Kompakt: nur Etagenverteiler und Druck/Kopie in der freien Ecke unter dem Besprechungsraum (Tür aus dem Grossraumbüro, Platz B3 rückt nach Süden)",
                 "Keine neuen Arbeitsplätze, kein Büro Leitung, kein Empfang – im Grossraumbüro ist zwischen den beiden Tischreihen nur der 2-m-Durchgang frei",
                 "Vorteil: kleines GLB (< 2 MB) · Nachteil: «Büro erweitern» und «mehr Arbeitsplätze» nur teilweise erfüllt"]

    # Legende
    ly = H - PAD_B + 30
    for i, n in enumerate(notes):
        n = n.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        out.append(f'<text x="20" y="{ly + i * 20}" font-size="12" font-family="DejaVu Sans, sans-serif" fill="#222">{n}</text>')
    lx, ly2 = 20, H - 30
    items = [("#eceae6", "#555", "besteht"), ("#d9ecff", "#1d5fa8", "neu")]
    for fill, st, lab in items:
        out.append(f'<rect x="{lx}" y="{ly2 - 12}" width="22" height="14" fill="{fill}" stroke="{st}" stroke-width="2"/>')
        out.append(f'<text x="{lx + 28}" y="{ly2}" font-size="12" font-family="DejaVu Sans, sans-serif">{lab}</text>')
        lx += 100
    out.append(f'<line x1="{lx}" y1="{ly2 - 5}" x2="{lx + 24}" y2="{ly2 - 5}" stroke="#c77700" stroke-width="2" stroke-dasharray="4 3"/>')
    out.append(f'<text x="{lx + 30}" y="{ly2}" font-size="12" font-family="DejaVu Sans, sans-serif">Tür</text>')
    lx += 80
    out.append(f'<line x1="{lx}" y1="{ly2 - 5}" x2="{lx + 24}" y2="{ly2 - 5}" stroke="#f28c28" stroke-width="3" stroke-dasharray="7 4"/>')
    out.append(f'<text x="{lx + 30}" y="{ly2}" font-size="12" font-family="DejaVu Sans, sans-serif">Glasfaser Serverraum → Etagenverteiler</text>')
    lx += 300
    out.append(f'<rect x="{lx}" y="{ly2 - 9}" width="8" height="8" fill="#2a9d8f"/><text x="{lx + 14}" y="{ly2}" font-size="12" font-family="DejaVu Sans, sans-serif">Telefon</text>')
    lx += 90
    out.append(f'<circle cx="{lx + 6}" cy="{ly2 - 5}" r="7" fill="#fff" stroke="#7b2cbf" stroke-width="2"/><text x="{lx + 18}" y="{ly2}" font-size="12" font-family="DejaVu Sans, sans-serif">Access-Point</text>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">' + "".join(out) + "</svg>"


if __name__ == "__main__":
    for v in ("A", "B"):
        with open(f"{sys.argv[1]}/grundriss_{v}.svg", "w") as fh:
            fh.write(build(v))
    print(W, H)
