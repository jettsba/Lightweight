"""Embed the 1-bit mask PNGs into the mockup pages as data URIs.

The pages stay readable: every `url(assets/<name>.png)` becomes `var(--a-<name>)`,
and one generated <style id="inline-assets"> block defines those variables.
A self-contained page renders the same over http, from file://, and as a
static snapshot where relative asset paths do not resolve.
"""
import base64
import os
import re
import sys

HERE = os.path.dirname(__file__)
ASSETS = os.path.join(HERE, "..", "..", "design", "directions", "assets")


def b64(name):
    with open(os.path.join(ASSETS, name + ".png"), "rb") as f:
        return base64.b64encode(f.read()).decode()


for page in sys.argv[1:]:
    s = open(page, encoding="utf-8").read()
    s = re.sub(r"url\(assets/([\w-]+)\.png\)", lambda m: f"var(--a-{m.group(1)})", s)
    s = s.replace("url(assets/' + d.hero + ')", "var(--a-' + d.hero.replace('.png', '') + ')")
    used = set(re.findall(r"var\(--a-([\w-]+)\)", s)) | set(re.findall(r"hero: '([\w-]+)\.png'", s))
    block = '<style id="inline-assets">:root{' + "".join(
        f'--a-{n}:url("data:image/png;base64,{b64(n)}");' for n in sorted(used)
    ) + "}</style>"
    s = re.sub(r'<style id="inline-assets">.*?</style>\n?', "", s, flags=re.S)
    s = s.replace("</head>", block + "\n</head>", 1)
    open(page, "w", encoding="utf-8").write(s)
    print(f"{os.path.basename(page):14} {len(used):2d} assets inlined, {len(s) // 1024} KB")
