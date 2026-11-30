"""Images and a short video for the Drive's media files (drawn, not photos)."""

from __future__ import annotations

import math
import os
import random
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
NAVY = (31, 78, 121)
SKY = (210, 228, 242)


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def booth(lang):
    """Trade fair booth draft: isometric-ish corner booth with labels."""
    image = Image.new("RGB", (1600, 1000), (246, 247, 249))
    draw = ImageDraw.Draw(image)
    for x in range(0, 1600, 40):
        draw.line([(x, 0), (x, 1000)], fill=(232, 235, 240))
    for y in range(0, 1000, 40):
        draw.line([(0, y), (1600, y)], fill=(232, 235, 240))
    floor = [(300, 700), (900, 880), (1350, 640), (750, 470)]
    draw.polygon(floor, fill=(225, 214, 196), outline=(120, 110, 100))
    draw.polygon([(300, 700), (300, 300), (750, 90), (750, 470)], fill=(255, 255, 255), outline=(90, 90, 90))
    draw.polygon([(750, 90), (750, 470), (1350, 640), (1350, 260)], fill=(240, 244, 248), outline=(90, 90, 90))
    draw.polygon([(320, 360), (730, 170), (730, 270), (320, 460)], fill=NAVY)
    draw.text((370, 330), "ALPENBLICK", font=font(46, True), fill=(255, 255, 255))
    draw.rectangle([(900, 300), (1180, 470)], fill=(30, 30, 30))
    draw.text((935, 365), "Live-Demo" if lang == "de" else "Live demo", font=font(30, True), fill=(255, 255, 255))
    draw.polygon([(600, 640), (820, 705), (900, 660), (680, 600)], fill=(255, 255, 255), outline=(80, 80, 80))
    draw.text((640, 610), "Theke" if lang == "de" else "Counter", font=font(22), fill=(60, 60, 60))
    for cx, cy in ((1060, 640), (1170, 600)):
        draw.ellipse([(cx - 45, cy - 22), (cx + 45, cy + 22)], fill=(200, 200, 205), outline=(90, 90, 90))
    labels = (
        ("Eckstand 30 m² · Halle B, Stand B-214", "Corner booth 30 m² · Hall B, booth B-214"),
        ("Rückwand 3,5 m mit Hinterleuchtung", "Back wall 3.5 m, backlit"),
        ("Entwurf v2 · Elif Yılmaz", "Draft v2 · Elif Yılmaz"),
    )
    for index, (de, en) in enumerate(labels):
        draw.text((60, 60 + index * 44), de if lang == "de" else en, font=font(30 if index == 0 else 24, index == 0), fill=(40, 40, 40))
    return image


def dashboard(lang, title_de, title_en):
    """A schematic app screen: sidebar, planning board, map tile."""
    image = Image.new("RGB", (1600, 1000), (250, 250, 251))
    draw = ImageDraw.Draw(image)
    draw.rectangle([(0, 0), (260, 1000)], fill=(24, 37, 54))
    draw.text((30, 30), "Alpenblick", font=font(30, True), fill=(255, 255, 255))
    items = ("Einsätze", "Plantafel", "Wartung", "Kunden", "Berichte") if lang == "de" else ("Jobs", "Board", "Maintenance", "Customers", "Reports")
    for index, item in enumerate(items):
        if index == 1:
            draw.rounded_rectangle([(16, 110 + index * 56), (244, 156 + index * 56)], 10, fill=(44, 64, 92))
        draw.text((36, 120 + index * 56), item, font=font(22), fill=(220, 228, 238))
    draw.text((300, 30), title_de if lang == "de" else title_en, font=font(34, True), fill=(25, 25, 25))
    names = ["T. Schmid", "D. Novak", "M. Ebner", "S. Leitner", "K. Bauer", "A. Wolf"]
    colors = [(84, 140, 214), (226, 135, 67), (90, 170, 120), (170, 110, 200), (220, 90, 110)]
    rng = random.Random(4)
    for row, name in enumerate(names):
        y = 120 + row * 70
        draw.text((300, y + 18), name, font=font(20), fill=(70, 70, 70))
        draw.line([(440, y + 60), (1100, y + 60)], fill=(230, 230, 232))
        x = 450
        while x < 1060:
            width = rng.randint(80, 190)
            if rng.random() > 0.25:
                color = rng.choice(colors)
                draw.rounded_rectangle([(x, y + 8), (min(x + width, 1090), y + 52)], 8, fill=color)
            x += width + 12
    for hour in range(8, 18, 2):
        draw.text((440 + (hour - 8) * 66, 90), f"{hour}:00", font=font(16), fill=(120, 120, 120))
    draw.rounded_rectangle([(1140, 110), (1560, 560)], 16, fill=SKY)
    rng2 = random.Random(9)
    for _ in range(14):
        x1, y1 = rng2.randint(1150, 1550), rng2.randint(120, 550)
        x2, y2 = rng2.randint(1150, 1550), rng2.randint(120, 550)
        draw.line([(x1, y1), (x2, y2)], fill=(255, 255, 255), width=4)
    for x, y in ((1260, 220), (1400, 330), (1320, 470), (1480, 200)):
        draw.ellipse([(x - 12, y - 12), (x + 12, y + 12)], fill=(220, 60, 60), outline=(255, 255, 255), width=3)
    kpis = (("47", "Einsätze heute" if lang == "de" else "jobs today"), ("6", "Störungen" if lang == "de" else "incidents"), ("92 %", "pünktlich" if lang == "de" else "on time"))
    for index, (value, label) in enumerate(kpis):
        x = 1140 + index * 142
        draw.rounded_rectangle([(x, 600), (x + 130, 720)], 14, fill=(255, 255, 255), outline=(225, 225, 230))
        draw.text((x + 14, 618), value, font=font(34, True), fill=NAVY)
        draw.text((x + 14, 672), label, font=font(16), fill=(90, 90, 90))
    return image


def landscape(lang, caption_de, caption_en, seed, people=False):
    """An illustrated mountain scene (key visual / team event)."""
    rng = random.Random(seed)
    image = Image.new("RGB", (1600, 1000))
    draw = ImageDraw.Draw(image)
    for y in range(1000):
        mix = y / 1000
        draw.line([(0, y), (1600, y)], fill=(int(120 + 100 * mix), int(170 + 60 * mix), int(225 + 20 * mix)))
    draw.ellipse([(1200, 120), (1340, 260)], fill=(255, 236, 170))
    for layer, (base, color) in enumerate(((620, (120, 140, 170)), (700, (80, 105, 140)), (790, (52, 78, 104)))):
        points = [(0, 1000)]
        x = 0
        while x <= 1600:
            points.append((x, base - rng.randint(60, 260) + layer * 30))
            x += rng.randint(120, 240)
        points.append((1600, 1000))
        draw.polygon(points, fill=color)
        if layer == 0:
            for px, py in points[1:-1]:
                draw.polygon([(px - 40, py + 50), (px, py), (px + 40, py + 50)], fill=(245, 248, 252))
    draw.rectangle([(0, 860), (1600, 1000)], fill=(70, 110, 70))
    if people:
        for index in range(12):
            x = 180 + index * 105
            height = rng.randint(150, 190)
            draw.ellipse([(x, 860 - height), (x + 44, 816 - height + 44)], fill=(236, 200, 170))
            draw.rounded_rectangle([(x - 8, 908 - height), (x + 52, 960)], 18, fill=rng.choice([(200, 80, 80), (60, 90, 160), (240, 200, 70), (90, 150, 110), (240, 240, 240)]))
    image = image.filter(ImageFilter.GaussianBlur(0.6))
    draw = ImageDraw.Draw(image)
    draw.rectangle([(0, 0), (1600, 90)], fill=(0, 0, 0))
    draw.text((40, 22), caption_de if lang == "de" else caption_en, font=font(36, True), fill=(255, 255, 255))
    return image


def machine_hall(lang):
    image = Image.new("RGB", (1600, 1000), (60, 64, 70))
    draw = ImageDraw.Draw(image)
    for x in range(0, 1600, 200):
        draw.polygon([(x, 0), (x + 200, 0), (x + 100, 160)], fill=(80, 86, 94))
    draw.rectangle([(0, 700), (1600, 1000)], fill=(110, 112, 116))
    for index in range(5):
        x = 120 + index * 300
        draw.rectangle([(x, 420), (x + 220, 700)], fill=(214, 120, 40))
        draw.rectangle([(x + 20, 450), (x + 120, 560)], fill=(40, 44, 50))
        draw.ellipse([(x + 140, 470), (x + 200, 530)], fill=(230, 230, 230))
        draw.text((x + 20, 600), f"CNC-0{index + 1}", font=font(26, True), fill=(255, 255, 255))
    draw.text((40, 40), "Hofmann Maschinenbau – Halle 3" if lang == "de" else "Hofmann Maschinenbau – hall 3", font=font(36, True), fill=(255, 255, 255))
    return image


def logo_svg():
    return """<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200" viewBox="0 0 640 200">
  <rect width="640" height="200" rx="24" fill="#ffffff"/>
  <path d="M40 150 L100 60 L130 105 L150 80 L200 150 Z" fill="#1F4E79"/>
  <path d="M88 78 L100 60 L112 78 Z" fill="#ffffff"/>
  <text x="225" y="118" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="700" fill="#1F4E79">Alpenblick</text>
  <text x="228" y="152" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#5A6B7B">Software · Wien</text>
</svg>
"""


def video(out_dir, lang):
    path = os.path.join(out_dir, f"usability-test.{lang}.mp4")
    with tempfile.TemporaryDirectory() as tmp:
        frames = [
            dashboard(lang, "Usability-Test Kundenportal – Session 3", "Customer portal usability test – session 3"),
            booth(lang),
            dashboard(lang, "Aufgabe 2: Störung melden", "Task 2: report a fault"),
        ]
        for index, frame in enumerate(frames):
            frame.resize((960, 600)).save(os.path.join(tmp, f"f{index}.png"))
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error", "-framerate", "1/3", "-i", os.path.join(tmp, "f%d.png"),
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "12", "-movflags", "+faststart", path,
        ], check=True)
    print(path, os.path.getsize(path), "bytes")


def build(out_dir):
    outputs = []
    for lang in ("de", "en"):
        outputs.append((f"messestand-entwurf.{lang}.png", booth(lang)))
        outputs.append((f"prototyp-kundenportal.{lang}.png", dashboard(lang, "Kundenportal – Prototyp v2", "Customer portal – prototype v2")))
        outputs.append((f"screenshot-alt.{lang}.png", dashboard(lang, "Plantafel – KW 40", "Planning board – week 40")))
        outputs.append((f"keyvisual-winter.{lang}.jpg", landscape(lang, "Wintersaison 2027 – Einsätze sicher planen", "Winter season 2027 – plan every job safely", 3)))
        outputs.append((f"teamfoto.{lang}.jpg", landscape(lang, "Sommerfest 2026 – Team Alpenblick am Kahlenberg", "Summer party 2026 – team Alpenblick at Kahlenberg", 7, people=True)))
        outputs.append((f"maschinenhalle-foto.{lang}.jpg", machine_hall(lang)))
    for name, image in outputs:
        path = os.path.join(out_dir, name)
        if name.endswith(".jpg"):
            image.save(path, quality=84, optimize=True)
        else:
            image.save(path, optimize=True)
        print(path, os.path.getsize(path), "bytes")
    with open(os.path.join(out_dir, "logo-2027.svg"), "w", encoding="utf-8") as handle:
        handle.write(logo_svg())
    for lang in ("de", "en"):
        video(out_dir, lang)
