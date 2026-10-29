#!/usr/bin/env python3
"""Checks the exported files against the brief's self-check list.

    python3 design/onboarding/illustrations/validate.py
"""

import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import EASES, OUT, PALETTE, bezier_progress  # noqa: E402

FILES = ["intro-capture-light", "intro-capture-dark", "intro-guide-light", "intro-guide-dark",
         "analyzing-light", "analyzing-dark"]
FORBIDDEN_SHAPES = {"mm", "gs", "gf", "rp", "rd", "pb", "tw", "op", "zz"}  # merge, gradients, repeater, ...


def hexes(theme):
    return {v.upper() for k, v in PALETTE[theme].items() if k != "canvas"}


def to_hex(c):
    return "#" + "".join(f"{round(x * 255):02X}" for x in c[:3])


def value_at(prop, t):
    k = prop["k"]
    if prop.get("a") != 1:
        return k
    if t <= k[0]["t"]:
        return k[0]["s"]
    if t >= k[-1]["t"]:
        return k[-1]["s"]
    for a, b in zip(k, k[1:]):
        if a["t"] <= t <= b["t"]:
            e = (a["o"]["x"][0], a["o"]["y"][0], a["i"]["x"][0], a["i"]["y"][0])
            p = bezier_progress((t - a["t"]) / (b["t"] - a["t"]), e)
            return [x + (y - x) * p for x, y in zip(a["s"], b["s"])]


def walk(node, path=""):
    if isinstance(node, dict):
        yield path, node
        for key, v in node.items():
            yield from walk(v, f"{path}/{key}")
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, f"{path}[{i}]")


def check(name):
    errors = []
    raw = open(os.path.join(OUT, name + ".json")).read()
    data = json.loads(raw)
    theme = "dark" if name.endswith("dark") else "light"
    allowed = hexes(theme)
    size_kb = len(raw.encode()) / 1024

    if size_kb >= 120:
        errors.append(f"size {size_kb:.1f} KB")
    if len(data["layers"]) >= 60:
        errors.append(f"{len(data['layers'])} layers")
    if data.get("assets") or data.get("fonts") or data.get("chars"):
        errors.append("assets/fonts/chars present")
    marks = {m["cm"]: m for m in data.get("markers", [])}
    if set(marks) != {"intro", "loop"}:
        errors.append(f"markers {list(marks)}")
    intro_end = marks["intro"]["tm"] + marks["intro"]["dr"]
    loop_s, loop_e = marks["loop"]["tm"], marks["loop"]["tm"] + marks["loop"]["dr"]
    if intro_end != loop_s or loop_e != data["op"]:
        errors.append("markers do not tile the timeline")
    # The onboarding brief fixes the segment lengths; the analyzing scene loops for 10 s.
    if name.startswith("intro-") and not (
            1.6 <= intro_end / data["fr"] <= 2.2 and 4 <= (loop_e - loop_s) / data["fr"] <= 6):
        errors.append("segment lengths out of range")

    for layer in data["layers"]:
        if layer["ty"] != 4:
            errors.append(f"layer {layer['nm']} is type {layer['ty']}")
        for bad in ("ef", "tt", "td"):  # effects, track mattes
            if layer.get(bad):
                errors.append(f"layer {layer['nm']} uses {bad}")
        if layer.get("ddd"):
            errors.append(f"layer {layer['nm']} is 3D")

    # Layers hidden at both ends of the loop can't show a seam.
    hidden = {f"/layers[{i}]" for i, l in enumerate(data["layers"])
              if not (l["ip"] <= loop_s < l["op"]) and not (l["ip"] <= loop_e - 1 < l["op"])}

    seen_colors = set()
    for path, node in walk(data):
        if "x" in node and isinstance(node.get("x"), str):
            errors.append(f"expression at {path}")
        ty = node.get("ty")
        if ty in FORBIDDEN_SHAPES:
            errors.append(f"forbidden shape {ty} at {path}")
        if ty in ("fl", "st"):
            c = node["c"]
            vals = [k["s"] for k in c["k"]] if c["a"] else [c["k"]]
            for v in vals:
                seen_colors.add(to_hex(v))
        if isinstance(node.get("a"), int) and "k" in node and node["a"] == 1:
            ks = node["k"]
            if ks and isinstance(ks[0], dict) and "s" in ks[0]:
                for k in ks[:-1]:
                    for axis in ("o", "i"):
                        for y in k[axis]["y"]:
                            if y > 1.4 or y < -0.4:
                                errors.append(f"overshooting ease at {path}")
                # Seamless loop: every animated value is equal at loop start and end.
                if path.split("/ks")[0].split("/shapes")[0] in hidden:
                    continue
                a, b = value_at(node, loop_s), value_at(node, loop_e)
                # Whole turns (orbits, the scan arc's offset) give the same picture.
                if path.endswith(("/r", "/o")) and "/ks/o" not in path and (a[0] - b[0]) % 360 == 0:
                    continue
                if any(abs(x - y) > 1e-6 for x, y in zip(a, b)):
                    errors.append(f"loop seam at {path}: {a} vs {b}")
    stray = {c for c in seen_colors if c not in allowed}
    if stray:
        errors.append(f"off-palette colours {stray}")

    svg = open(os.path.join(OUT, name + "-still.svg")).read()
    if re.search(r"<(text|tspan|title|desc|image|font)\b", svg):
        errors.append("svg contains text/image elements")
    svg_cols = {c.upper() for c in re.findall(r'(?:fill|stroke)="(#[0-9A-Fa-f]{6})"', svg)}
    if svg_cols - allowed:
        errors.append(f"svg off-palette colours {svg_cols - allowed}")
    if re.search(r"(linear|radial)Gradient|filter|feGaussian", svg):
        errors.append("svg uses gradients or filters")

    print(f"{'OK ' if not errors else 'ERR'} {name}.json  {size_kb:5.1f} KB  "
          f"{len(data['layers'])} layers  intro 0-{intro_end}  loop {loop_s}-{loop_e}  "
          f"colours {len(seen_colors)}")
    for e in errors:
        print("    ", e)
    return not errors


if __name__ == "__main__":
    ok = all([check(n) for n in FILES])
    sys.exit(0 if ok else 1)
