"""Opaker G08-Atlas. Alle Koordinaten beziehen sich auf die Web-Aufloesung."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "assets/build/devices/G08"
PALETTE = dict(case=("30343a", 125), rim=("565e66", 110), ink=("101217", 147),
               rubber=("1e2024", 176), key=("464e57", 123), white=("e6e6e2", 89),
               gray=("bfc4c7", 96), alloy=("969ea6", 92), red=("b62d31", 109),
               cyan=("19759b", 96), paper=("f2f1eb", 185), glass=("151c23", 54),
               dark=("23262b", 120), gold=("d29c45", 86), blue=("416278", 92),
               pearl=("d8dbdb", 92))
RECT = {k: (i % 8 * 128, 768 + i // 8 * 128, 128, 128) for i, k in enumerate(PALETTE)}
# Gesaettigte Akzente am rechten Rand, getrennt von den Gehaeusefarben.
for left,right in [("red","alloy"),("cyan","pearl"),("gold","paper")]:
    RECT[left],RECT[right] = RECT[right],RECT[left]
for i, key in enumerate("123456789*0#"):
    RECT[key] = (i % 4 * 128, i // 4 * 112, 128, 112)
RECT.update(vent=(512, 0, 512, 512), logo=(0, 336, 512, 112), stamp=(0, 448, 512, 112),
            label=(0, 560, 352, 208), mute=(352, 560, 160, 128))
for i, key in enumerate(["OK", "VOL+", "VOL-", "HOLD", "LINE", "USB", "DP", "HDMI", "LAN", "DC", "A4", "MENU"]):
    RECT[key] = (512+i%3*168, 512+i//3*64, 168, 64)


def paint(scale):
    import random
    from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
    size = (1024*scale,)*2
    color, orm, height = [Image.new("RGB", size, c) for c in ("#30343a", (255,125,0), "white")]
    rng = random.Random(8)

    def tile(k, base, msg="", fs=36):
        x,y,w,h = (a*scale for a in RECT[k])
        rgb, rough = PALETTE[base]
        color.paste("#"+rgb, (x,y,x+w,y+h))
        orm.paste((255,rough,220 if base in ("alloy","gold") else 0), (x,y,x+w,y+h))
        if msg:
            font = ImageFont.truetype(str(ROOT/"assets/src/fonts/CourierPrime-Bold.ttf"), fs*scale)
            ImageDraw.Draw(height if k=="stamp" else color).multiline_text(
                (x+w/2,y+h/2),msg,font=font,anchor="mm",align="center",
                fill="#777777" if k=="stamp" else "#ebeff0")
        if k in ("case","dark","white","pearl","key","gray"):
            for _ in range(w*h//4):
                p = x+rng.randrange(w), y+rng.randrange(h)
                orm.putpixel(p,(255,rough+rng.randint(-6,6),0))
                height.putpixel(p,(rng.randrange(250,256),)*3)

    for k in PALETTE:
        tile(k,k)
    for k in "123456789*0#":
        tile(k,"key",k,82)
    for k in list(RECT)[-12:]:
        tile(k,"dark",k,42)
    tile("logo","dark","leyoNET",94)
    tile("stamp","white","leyoNET",94)
    tile("label","rim","leyoNET   SIP\nPoE  48 V\nLN  08-240\n|| ||||| || |",32)
    tile("mute","red","MUTE",46)
    tile("vent","case")
    for i in range(32):
        for j in range(32):
            x,y = (520+i*16)*scale, (8+j*16)*scale
            for im,r,c in [(color,5,"#0b0c0d"),(height,5,"#888888"),(orm,4,(116,160,0))]:
                ImageDraw.Draw(im).ellipse((x-r*scale,y-r*scale,x+r*scale,y+r*scale),c)
    h = height.getchannel(0).filter(ImageFilter.GaussianBlur(scale*.85))
    def grad(dx,dy):
        return ImageChops.subtract(ImageChops.offset(h,dx,dy),ImageChops.offset(h,-dx,-dy),1,128)
    normal = Image.merge("RGB",(grad(scale,0),grad(0,-scale),Image.new("L",size,244)))
    folder = DEST/str(scale)
    folder.mkdir(parents=True,exist_ok=True)
    for k,im in zip(("color","normal","orm"),(color,normal,orm)):
        im.save(folder/f"endgeraete_{k}.png")


if __name__ == "__main__":
    import sys
    paint(int(sys.argv[1]))
