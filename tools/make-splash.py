# VM açılış logosu (Q180): SeaBIOS açılış ekranında gösterilen 640x480 JPEG (build/acilis-logosu.jpg)
# Kullanım: python3 tools/make-splash.py
from PIL import Image, ImageDraw, ImageFont
import os
R = os.path.join(os.path.dirname(__file__), '..')
W, H = 640, 480
im = Image.new('RGB', (W, H), (12, 14, 40))
d = ImageDraw.Draw(im)
for y in range(0, H, 3):  # hafif tarama çizgileri
    d.line([(0, y), (W, y)], fill=(16, 19, 52))
icon = Image.open(os.path.join(R, 'build', 'icon.png')).convert('RGBA').resize((160, 160), Image.NEAREST)
im.paste(icon, ((W - 160) // 2, 120), icon)
font = ImageFont.truetype(os.path.join(R, 'renderer', 'fonts', 'pixelify-latin.woff2'), 44)
small = ImageFont.truetype(os.path.join(R, 'renderer', 'fonts', 'pixelify-latin.woff2'), 16)
def center(text, y, f, fill):
    w = d.textlength(text, font=f); d.text(((W - w) / 2, y), text, font=f, fill=fill)
center('RetroVM', 300, font, (255, 210, 63))
center('by KAE Labs', 352, small, (170, 180, 220))
center('ESC: boot menu', 440, small, (110, 120, 160))
im.save(os.path.join(R, 'build', 'acilis-logosu.jpg'), 'JPEG', quality=90, progressive=False, optimize=False)
print('ok')
