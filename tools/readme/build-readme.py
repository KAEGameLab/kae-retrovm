#!/usr/bin/env python3
"""README'leri 10 dilde üretir: tools/readme/<dil>.json → README.md (İngilizce) ve README.<dil>.md.
Kullanım: python3 tools/readme/build-readme.py"""
import json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ORDER = [('en', 'English', 'README.md'), ('tr', 'Türkçe', 'README.tr.md'), ('de', 'Deutsch', 'README.de.md'), ('fr', 'Français', 'README.fr.md'),
         ('es', 'Español', 'README.es.md'), ('pt-BR', 'Português (Brasil)', 'README.pt-BR.md'), ('it', 'Italiano', 'README.it.md'),
         ('nl', 'Nederlands', 'README.nl.md'), ('az', 'Azərbaycanca', 'README.az.md'), ('ar', 'العربية', 'README.ar.md')]
SHOTS = [('45-ilk-acilis-tema', '05-canli-simge'), ('04-vm-alpine', '08-kapat-diyalog'), ('10a-os-katalog', '20-etkinlik-monitoru'),
         ('54-anlik-goruntu-agaci', '29-zamanlama'), ('33-magaza', '57-arama-kucuk-simge'), ('21-tema-karanlik', '22-tema-fosfor'),
         ('43-dil-ar', '41-ibranice-free-palestine')]
REPO = 'https://github.com/KAEGameLab/kae-retrovm'

def build(code, t):
    bar = ' · '.join(f'**{name}**' if c == code else f'[{name}]({fn})' for c, name, fn in ORDER)
    rtl = code == 'ar'
    out = []
    if rtl: out.append('<div dir="rtl">\n')
    out.append(f'# RetroVM\n\n{bar}\n\n**{t["tagline"]}** — *by KAE Labs*\n\n![RetroVM](screens/tanitim.gif)\n\n{t["intro"]}\n')
    out.append(f'## {t["h_features"]}\n\n' + '\n'.join(f'- {f}' for f in t['features']) + '\n')
    out.append(f'## {t["h_screens"]}\n\n| | |\n|---|---|\n' + '\n'.join(f'| ![{a}](screens/{a}.png) | ![{b}](screens/{b}.png) |' for a, b in SHOTS) + '\n')
    out.append(f'## {t["h_download"]}\n\n{t["download"].format(releases=REPO + "/releases")}\n\n'
               f'- `RetroVM-Kurulum-<{t["version"]}>.exe` — {t["installer"]}\n- `RetroVM-Tasinabilir-<{t["version"]}>.exe` — {t["portable"]}\n\n{t["bundled"]}\n')
    out.append(f'## {t["h_start"]}\n\n' + '\n'.join(f'{i + 1}. {s}' for i, s in enumerate(t['start'])) + '\n')
    out.append(f'## {t["h_cli"]}\n\n{t["cli"]}\n\n```bash\nretrovm liste\n```\n\n```bash\nretrovm baslat "Windows 11"\n```\n\n```bash\nretrovm kapat "Windows 11" --bekle\n```\n')
    out.append(f'## {t["h_dev"]}\n\n{t["dev"]}\n\n```bash\nnpm install\n```\n\n```bash\nnpm start\n```\n\n```bash\nnpm test\n```\n\n{t["release"]}\n\n```bash\nnpm version major\n```\n\n```bash\ngit push --follow-tags\n```\n\n{t["plugins_doc"]}\n')
    out.append(f'## {t["h_notes"]}\n\n' + '\n'.join(f'- {n}' for n in t['notes']) + '\n')
    out.append(f'## {t["h_license"]}\n\n{t["license"]}\n')
    if rtl: out.append('\n</div>\n')
    return '\n'.join(out)

for code, _, fn in ORDER:
    with open(os.path.join(os.path.dirname(__file__), f'{code}.json'), encoding='utf8') as f: t = json.load(f)
    with open(os.path.join(ROOT, fn), 'w', encoding='utf8') as f: f.write(build(code, t))
    print('✓', fn)
