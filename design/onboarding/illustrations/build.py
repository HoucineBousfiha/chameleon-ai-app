#!/usr/bin/env python3
"""Builds the two onboarding illustrations as Lottie JSON plus SVG stills.

    python3 design/onboarding/illustrations/build.py

Each scene is described once, with colour *roles* instead of hex values, and is
exported for the light and the dark theme. Layer names are identical in both
themes. The SVG still is the last frame of the `intro` marker, evaluated with
the same keyframes and easing as the Lottie file.
"""

import json
import math
import os

OUT = os.path.dirname(os.path.abspath(__file__))
W, H, FPS = 560, 440, 60

# ---------------------------------------------------------------- palette ---

PALETTE = {
    "light": {
        "canvas": "#EDF1F5", "primary": "#0246F1", "primaryDeep": "#0235C4",
        "ink": "#0B1A3A", "muted": "#4A5878", "surface": "#FFFFFF", "line": "#DCE4EE",
        "soft1": "#A9E4DC", "soft2": "#C3D7FF", "soft3": "#BCD6FF",
        "soft4": "#B5D0FF", "soft5": "#B2E8DF", "soft6": "#B9D3FF",
        "facet1": "#4B3DF2", "facet2": "#8B4CF5", "facet3": "#0896B4",
        "facet4": "#0E7FDB", "facet5": "#1E6BFF",
    },
    "dark": {
        "canvas": "#0A1228", "primary": "#2F6BFF", "primaryDeep": "#1F4FD6",
        "ink": "#EDF1F5", "muted": "#A3B1CC", "surface": "#111C3A", "line": "#22305A",
        "soft1": "#0E4C5A", "soft2": "#1C3473", "soft3": "#173C80",
        "soft4": "#163A86", "soft5": "#0F4F55", "soft6": "#1A3A88",
        "facet1": "#6658FF", "facet2": "#9C66FF", "facet3": "#22CBDD",
        "facet4": "#2AAEF5", "facet5": "#3D8BFF",
    },
}


def role(light, dark=None):
    """A colour role, optionally mapped to a different role in dark mode."""
    return {"light": light, "dark": dark or light}


def resolve(r, theme):
    name = r[theme] if isinstance(r, dict) else r
    return PALETTE[theme][name]


def rgb01(hexstr):
    h = hexstr.lstrip("#")
    return [round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)] + [1]


# ---------------------------------------------------------------- easing ----

EASES = {
    "io": (0.45, 0.0, 0.55, 1.0),    # smooth ease-in-out
    "out": (0.22, 1.0, 0.36, 1.0),   # ease-out (no overshoot)
    "in": (0.55, 0.0, 0.9, 0.6),
    "lin": (0.0, 0.0, 1.0, 1.0),     # only for constant-speed orbits
}


def bezier_progress(x, e):
    """Solve a CSS-style cubic-bezier easing for progress x in [0,1]."""
    x1, y1, x2, y2 = e
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0

    def bx(u):
        return 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u ** 2 * (1 - u) + u ** 3

    def by(u):
        return 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u ** 2 * (1 - u) + u ** 3

    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if bx(mid) < x:
            lo = mid
        else:
            hi = mid
    return by((lo + hi) / 2)


class Anim:
    """Keyframed value. keys: [(frame, value, ease_to_next)]."""

    def __init__(self, keys):
        merged = {}
        for k in keys:  # an intro end key and a loop start key may coincide
            assert k[0] not in merged or merged[k[0]][1] == k[1], keys
            merged[k[0]] = k
        self.keys = sorted(merged.values(), key=lambda k: k[0])

    def at(self, t):
        ks = self.keys
        if t <= ks[0][0]:
            return ks[0][1]
        if t >= ks[-1][0]:
            return ks[-1][1]
        for a, b in zip(ks, ks[1:]):
            if a[0] <= t <= b[0]:
                p = bezier_progress((t - a[0]) / (b[0] - a[0]), EASES[a[2]])
                return lerp(a[1], b[1], p)


def lerp(a, b, p):
    if isinstance(a, dict):  # colour roles: the SVG still only samples key frames
        return a if p < 0.5 else b
    if isinstance(a, (list, tuple)):
        return [x + (y - x) * p for x, y in zip(a, b)]
    return a + (b - a) * p


def K(*keys):
    """K((t, v), (t, v, 'out'), ...) — default ease is in-out."""
    return Anim([(k[0], k[1], k[2] if len(k) > 2 else "io") for k in keys])


def val(p, t):
    return p.at(t) if isinstance(p, Anim) else p


def loop_wave(start, period, total, rest, peak, ease="io"):
    """Keys that go rest -> peak -> rest every `period` frames (seamless)."""
    keys, t = [], start
    while t < start + total:
        keys += [(t, rest, ease), (t + period / 2, peak, ease)]
        t += period
    keys.append((start + total, rest, ease))
    return keys


# ---------------------------------------------------------- lottie export ---

def prop(p, dims, theme=None, is_color=False):
    def enc(v):
        if is_color:
            return rgb01(resolve(v, theme))
        if isinstance(v, (list, tuple)):
            return [round(x, 3) for x in v]
        return [round(v, 3)] if dims == 1 else v

    if not isinstance(p, Anim):
        v = enc(p)
        return {"a": 0, "k": v[0] if (dims == 1 and not is_color) else v}
    out = []
    for i, (t, v, e) in enumerate(p.keys):
        k = {"t": t, "s": enc(v)}
        if i < len(p.keys) - 1:
            x1, y1, x2, y2 = EASES[e]
            n = 4 if is_color else max(dims, 1)
            k["o"] = {"x": [x1] * n, "y": [y1] * n}
            k["i"] = {"x": [x2] * n, "y": [y2] * n}
        out.append(k)
    return {"a": 1, "k": out}


class Tr:
    def __init__(self, p=(0, 0), a=(0, 0), s=(100, 100), r=0, o=100):
        self.p, self.a, self.s, self.r, self.o = p, a, s, r, o

    def lottie(self, kind):
        d = {"a": prop(self.a, 2), "p": prop(self.p, 2), "s": prop(self.s, 2),
             "r": prop(self.r, 1), "o": prop(self.o, 1)}
        if kind == "group":
            d.update({"ty": "tr", "nm": "Transform", "sk": prop(0, 1), "sa": prop(0, 1)})
        return d

    def matrix(self, t):
        px, py = val(self.p, t)
        ax, ay = val(self.a, t)
        sx, sy = [v / 100 for v in val(self.s, t)]
        r = math.radians(val(self.r, t))
        c, s = math.cos(r), math.sin(r)
        # M = T(p) R(r) S(s) T(-a)
        m = [c * sx, s * sx, -s * sy, c * sy, 0, 0]
        m[4] = px - (m[0] * ax + m[2] * ay)
        m[5] = py - (m[1] * ax + m[3] * ay)
        return m


def mmul(a, b):
    return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
            a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
            a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]


# Geometry --------------------------------------------------------------------

class Ellipse:
    def __init__(self, c=(0, 0), size=(10, 10)):
        self.c, self.size = c, size

    def lottie(self, theme):
        return {"ty": "el", "nm": "Ellipse", "d": 1, "p": prop(self.c, 2), "s": prop(self.size, 2)}

    def svg_d(self, t):
        cx, cy = val(self.c, t)
        w, h = val(self.size, t)
        rx, ry = w / 2, h / 2
        # start at top, clockwise, like Lottie
        return (f"M{cx:.2f} {cy - ry:.2f}A{rx:.2f} {ry:.2f} 0 0 1 {cx + rx:.2f} {cy:.2f}"
                f"A{rx:.2f} {ry:.2f} 0 0 1 {cx:.2f} {cy + ry:.2f}"
                f"A{rx:.2f} {ry:.2f} 0 0 1 {cx - rx:.2f} {cy:.2f}"
                f"A{rx:.2f} {ry:.2f} 0 0 1 {cx:.2f} {cy - ry:.2f}Z")


class Rect:
    def __init__(self, c=(0, 0), size=(10, 10), r=0):
        self.c, self.size, self.r = c, size, r

    def lottie(self, theme):
        return {"ty": "rc", "nm": "Rect", "d": 1, "p": prop(self.c, 2),
                "s": prop(self.size, 2), "r": prop(self.r, 1)}

    def svg_d(self, t):
        cx, cy = val(self.c, t)
        w, h = val(self.size, t)
        r = min(val(self.r, t), w / 2, h / 2)
        x0, y0, x1, y1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
        return (f"M{x0 + r:.2f} {y0:.2f}H{x1 - r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x1:.2f} {y0 + r:.2f}"
                f"V{y1 - r:.2f}A{r:.2f} {r:.2f} 0 0 1 {x1 - r:.2f} {y1:.2f}H{x0 + r:.2f}"
                f"A{r:.2f} {r:.2f} 0 0 1 {x0:.2f} {y1 - r:.2f}V{y0 + r:.2f}"
                f"A{r:.2f} {r:.2f} 0 0 1 {x0 + r:.2f} {y0:.2f}Z")


class Path:
    """Static bezier path built with move/line/curve/arc commands."""

    def __init__(self):
        self.v, self.i, self.o, self.closed = [], [], [], False

    def move(self, x, y):
        self.v.append((x, y)); self.i.append((0, 0)); self.o.append((0, 0))
        return self

    def line(self, x, y):
        return self.move(x, y)

    def curve(self, c1, c2, p):
        lx, ly = self.v[-1]
        self.o[-1] = (c1[0] - lx, c1[1] - ly)
        self.v.append(p); self.i.append((c2[0] - p[0], c2[1] - p[1])); self.o.append((0, 0))
        return self

    def arc(self, cx, cy, r, a0, a1):
        """Arc from angle a0 to a1 (degrees, screen space: 0 = +x, 90 = +y)."""
        n = max(1, math.ceil(abs(a1 - a0) / 90))
        step = (a1 - a0) / n
        k = 4 / 3 * math.tan(math.radians(step) / 4)
        pt = lambda a: (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
        if not self.v:
            self.move(*pt(a0))
        for j in range(n):
            s, e = a0 + j * step, a0 + (j + 1) * step
            p0, p3 = pt(s), pt(e)
            rs, re = math.radians(s), math.radians(e)
            c1 = (p0[0] - k * r * math.sin(rs), p0[1] + k * r * math.cos(rs))
            c2 = (p3[0] + k * r * math.sin(re), p3[1] - k * r * math.cos(re))
            self.curve(c1, c2, p3)
        return self

    def close(self):
        if len(self.v) > 1 and math.dist(self.v[0], self.v[-1]) < 1e-6:
            self.i[0] = self.i[-1]
            self.v.pop(); self.i.pop(); self.o.pop()
        self.closed = True
        return self

    def lottie(self, theme):
        r = lambda pts: [[round(x, 2), round(y, 2)] for x, y in pts]
        return {"ty": "sh", "nm": "Path", "d": 1, "ks": {"a": 0, "k": {
            "c": self.closed, "v": r(self.v), "i": r(self.i), "o": r(self.o)}}}

    def svg_d(self, t):
        v, i, o = self.v, self.i, self.o
        d = [f"M{v[0][0]:.2f} {v[0][1]:.2f}"]
        n = len(v)
        segs = n if self.closed else n - 1
        for j in range(segs):
            a, b = j, (j + 1) % n
            d.append(f"C{v[a][0] + o[a][0]:.2f} {v[a][1] + o[a][1]:.2f} "
                     f"{v[b][0] + i[b][0]:.2f} {v[b][1] + i[b][1]:.2f} {v[b][0]:.2f} {v[b][1]:.2f}")
        if self.closed:
            d.append("Z")
        return "".join(d)


def poly(points, closed=False):
    p = Path().move(*points[0])
    for pt in points[1:]:
        p.line(*pt)
    return p.close() if closed else p


def blob(cx, cy, radii):
    """Smooth closed organic shape (Catmull-Rom through radial points)."""
    n = len(radii)
    pts = [(cx + r * math.cos(2 * math.pi * k / n - math.pi / 2),
            cy + r * math.sin(2 * math.pi * k / n - math.pi / 2)) for k, r in enumerate(radii)]
    p = Path()
    for k, pt in enumerate(pts):
        prev, nxt = pts[k - 1], pts[(k + 1) % n]
        tx, ty = (nxt[0] - prev[0]) / 6, (nxt[1] - prev[1]) / 6
        p.v.append(pt); p.i.append((-tx, -ty)); p.o.append((tx, ty))
    p.closed = True
    return p


# Styles ----------------------------------------------------------------------

class Fill:
    def __init__(self, color, o=100):
        self.color, self.o = color, o

    def lottie(self, theme):
        return {"ty": "fl", "nm": "Fill", "c": prop(self.color, 4, theme, True),
                "o": prop(self.o, 1), "r": 1}


class Stroke:
    def __init__(self, color, w, o=100, dash=None):
        self.color, self.w, self.o, self.dash = color, w, o, dash

    def lottie(self, theme):
        d = {"ty": "st", "nm": "Stroke", "c": prop(self.color, 4, theme, True),
             "o": prop(self.o, 1), "w": prop(self.w, 1), "lc": 2, "lj": 2, "ml": 4}
        if self.dash:
            d["d"] = [{"n": "d", "nm": "dash", "v": prop(self.dash[0], 1)},
                      {"n": "g", "nm": "gap", "v": prop(self.dash[1], 1)},
                      {"n": "o", "nm": "offset", "v": prop(0, 1)}]
        return d


class Trim:
    def __init__(self, s=0, e=100, o=0):
        self.s, self.e, self.o = s, e, o

    def lottie(self, theme):
        return {"ty": "tm", "nm": "Trim", "s": prop(self.s, 1), "e": prop(self.e, 1),
                "o": prop(self.o, 1), "m": 1}


class Group:
    """geoms + optional trim + styles (bottom-first) + transform."""

    def __init__(self, name, geoms, styles, tr=None, trim=None):
        self.name, self.geoms, self.styles = name, geoms, styles
        self.tr, self.trim = tr or Tr(), trim

    def lottie(self, theme):
        it = [g.lottie(theme) for g in self.geoms]
        if self.trim:
            it.append(self.trim.lottie(theme))
        it += [s.lottie(theme) for s in reversed(self.styles)]  # Lottie: first = top
        it.append(self.tr.lottie("group"))
        return {"ty": "gr", "nm": self.name, "it": it, "np": len(it) - 1}


class Layer:
    def __init__(self, name, groups, tr=None, parent=None, ip=None, op=None):
        self.name, self.groups, self.tr = name, groups, tr or Tr()
        self.parent, self.ip, self.op = parent, ip, op


class Scene:
    def __init__(self, name, intro_end, loop_len):
        self.name, self.intro_end, self.loop_len = name, intro_end, loop_len
        self.total = intro_end + loop_len
        self.layers = []  # bottom-first

    def add(self, layer):
        self.layers.append(layer)
        return layer

    def lottie(self, theme):
        index = {l.name: n + 1 for n, l in enumerate(reversed(self.layers))}
        layers = []
        for l in reversed(self.layers):
            d = {"ddd": 0, "ind": index[l.name], "ty": 4, "nm": l.name, "sr": 1,
                 "ks": l.tr.lottie("layer"), "ao": 0,
                 "shapes": [g.lottie(theme) for g in reversed(l.groups)],
                 "ip": l.ip if l.ip is not None else 0,
                 "op": l.op if l.op is not None else self.total, "st": 0, "bm": 0}
            if l.parent:
                d["parent"] = index[l.parent]
            layers.append(d)
        return {
            "v": "5.7.4", "fr": FPS, "ip": 0, "op": self.total, "w": W, "h": H,
            "nm": f"{self.name}-{theme}", "ddd": 0, "assets": [], "layers": layers,
            "markers": [{"tm": 0, "cm": "intro", "dr": self.intro_end},
                        {"tm": self.intro_end, "cm": "loop", "dr": self.loop_len}],
        }

    # SVG still ---------------------------------------------------------------
    def svg(self, theme, t, background=False):
        by_name = {l.name: l for l in self.layers}

        def layer_matrix(l):
            m = l.tr.matrix(t)
            while l.parent:
                l = by_name[l.parent]
                m = mmul(l.tr.matrix(t), m)
            return m

        out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" '
               f'width="{W}" height="{H}">']
        if background:
            out.append(f'<rect width="{W}" height="{H}" fill="{resolve("canvas", theme)}"/>')
        for l in self.layers:
            if (l.ip is not None and t < l.ip) or (l.op is not None and t >= l.op):
                continue
            lo = val(l.tr.o, t) / 100
            if lo <= 0.001:
                continue
            m = layer_matrix(l)
            out.append(f'<g id="{l.name}" transform="matrix({",".join(f"{x:.4f}" for x in m)})"'
                       + (f' opacity="{lo:.3f}"' if lo < 0.999 else "") + ">")
            for g in l.groups:
                go = val(g.tr.o, t) / 100
                if go <= 0.001:
                    continue
                gm = g.tr.matrix(t)
                out.append(f'<g transform="matrix({",".join(f"{x:.4f}" for x in gm)})"'
                           + (f' opacity="{go:.3f}"' if go < 0.999 else "") + ">")
                d = "".join(geo.svg_d(t) for geo in g.geoms)
                trim_attr = ""
                if g.trim:
                    s, e = val(g.trim.s, t) / 100, val(g.trim.e, t) / 100
                    off = val(g.trim.o, t) / 360
                    if e - s <= 0.0005:
                        out.append("</g>")
                        continue
                    if e - s < 0.9995:
                        L = (e - s) * 1000
                        trim_attr = (f' pathLength="1000" stroke-dasharray="{L:.2f} {1000 - L:.2f}"'
                                     f' stroke-dashoffset="{-((s + off) % 1) * 1000:.2f}"')
                for st in g.styles:
                    so = val(st.o, t) / 100
                    if so <= 0.001:
                        continue
                    col = resolve(val(st.color, t), theme)
                    if isinstance(st, Fill):
                        out.append(f'<path d="{d}" fill="{col}"'
                                   + (f' fill-opacity="{so:.3f}"' if so < 0.999 else "") + "/>")
                    else:
                        dash = ""
                        if st.dash:
                            dash = f' stroke-dasharray="{max(st.dash[0], 0.001)} {st.dash[1]}"'
                        out.append(f'<path d="{d}" fill="none" stroke="{col}" '
                                   f'stroke-width="{val(st.w, t)}" stroke-linecap="round" '
                                   f'stroke-linejoin="round"'
                                   + (f' stroke-opacity="{so:.3f}"' if so < 0.999 else "")
                                   + (trim_attr or dash) + "/>")
                out.append("</g>")
            out.append("</g>")
        out.append("</svg>")
        return "\n".join(out)


def soft_blob(name, cx, cy, radii, color, tr, strength=(16, 16, 18, 20, 24)):
    """Flat blob stacked five times (100 -> 56 %) to fake a soft, feathered edge."""
    groups = []
    for k, (sc, op) in enumerate(zip((100, 89, 78, 67, 56), strength)):
        groups.append(Group(f"{name}-{k}", [blob(0, 0, radii)], [Fill(color, op)],
                            Tr(s=(sc, sc))))
    tr.p = tr.p if tr.p != (0, 0) else (cx, cy)
    return Layer(name, groups, tr)


# ======================================================== scene 1: capture ===

def capture_icons(icon_col, sw):
    """Stroke icons drawn in a 40 px box around (0, 0)."""
    video = [
        Group("video-body", [Rect((-5, 0), (28, 22), 6)], [Stroke(icon_col, sw)]),
        Group("video-lens", [poly([(9, -4), (19, -10), (19, 10), (9, 4)], True)],
              [Stroke(icon_col, sw)]),
        Group("video-dot", [Ellipse((-12, -4), (5, 5))], [Fill(icon_col)]),
    ]
    photo = [
        Group("photo-body", [Rect((0, 3), (40, 28), 7)], [Stroke(icon_col, sw)]),
        Group("photo-top", [poly([(-8, -11), (-5, -16), (5, -16), (8, -11)])],
              [Stroke(icon_col, sw)]),
        Group("photo-lens", [Ellipse((0, 4), (16, 16))], [Stroke(icon_col, sw)]),
    ]
    mic = [
        Group("mic-head", [Rect((0, -7), (16, 26), 8)], [Stroke(icon_col, sw)]),
        Group("mic-cradle", [Path().arc(0, -3, 13, 0, 180)], [Stroke(icon_col, sw)]),
        Group("mic-stem", [poly([(0, 10), (0, 18)])], [Stroke(icon_col, sw)]),
        Group("mic-base", [poly([(-8, 18), (8, 18)])], [Stroke(icon_col, sw)]),
    ]
    note = [
        Group("note-card", [Rect((0, 0), (32, 40), 7)], [Stroke(icon_col, sw)]),
        Group("note-bar-1", [poly([(-7, -8), (7, -8)])], [Stroke(icon_col, sw)]),
        Group("note-bar-2", [poly([(-7, 0), (7, 0)])], [Stroke(icon_col, sw)]),
        Group("note-bar-3", [poly([(-4, 8), (4, 8)])], [Stroke(icon_col, sw)]),
    ]

    return {"video": video, "photo": photo, "mic": mic, "note": note}


def capture_scene():
    S = Scene("intro-capture", intro_end=120, loop_len=300)
    IE, LL, END = 120, 300, 420
    PH = (280, 216)        # phone centre
    EYE = (0, -12)         # record button, relative to the phone centre
    EYE_ABS = (PH[0] + EYE[0], PH[1] + EYE[1])

    # Backdrop blobs ---------------------------------------------------------
    for name, c, radii, col, drift, per in (
        ("bg-blob-a", (176, 150), [118, 104, 126, 98, 112, 120], "soft2", (8, 6), 300),
        ("bg-blob-b", (392, 292), [112, 128, 100, 120, 108, 124], "soft1", (-8, -6), 300),
    ):
        pos = K((0, c, "out"), *[(t, [c[0] + drift[0] * f, c[1] + drift[1] * f], e)
                               for t, f, e in [(IE, 0, "io"), (IE + per / 2, 1, "io"), (END, 0, "io")]])
        sc = K((0, [82, 82], "out"), (30, [100, 100]),
               *[(t, [v, v], e) for t, v, e in loop_wave(IE, LL, LL, 100, 106)])
        S.add(soft_blob(name, *c, radii, role(col),
                        Tr(p=pos, s=sc, o=K((0, 0, "out"), (30, 100)))))

    # Halo: "stays on this device" ------------------------------------------
    halo_s = K((6, [78, 78], "out"), (38, [100, 100]),
               *[(t, [v, v], e) for t, v, e in loop_wave(IE, 150, LL, 100, 106)])
    S.add(Layer("device-halo", [
        Group("halo-outer", [Ellipse(size=(330, 330))], [Fill(role("soft3"), 30)]),
        Group("halo-mid", [Ellipse(size=(268, 268))], [Fill(role("soft3"), 45)]),
        Group("halo-inner", [Ellipse(size=(212, 212))], [Fill(role("soft4"), 60)]),
    ], Tr(p=PH, s=halo_s, o=K((6, 0, "out"), (34, 100)))))

    # Phone ----------------------------------------------------------------
    phone_p = K((4, [PH[0], PH[1] + 34], "out"), (36, list(PH)),
                *[(t, [PH[0], PH[1] + v], e) for t, v, e in loop_wave(IE, LL, LL, 0, -6)])
    S.add(Layer("phone", [
        Group("phone-body", [Rect(size=(156, 256), r=32)],
              [Fill(role("surface")), Stroke(role("ink", "muted"), 5)]),
        Group("phone-speaker", [Rect((0, -108), (34, 7), 3.5)], [Fill(role("line"))]),
        Group("phone-home", [Rect((0, 110), (46, 6), 3)], [Fill(role("line"))]),
    ], Tr(p=phone_p, s=K((4, [94, 94], "out"), (36, [100, 100])),
          o=K((4, 0, "out"), (20, 100)))))

    # Fingerprint rings (concentric, gapped) --------------------------------
    def arcs(name, r, n, gap, w, op):
        span = 100 / n
        return [Group(f"{name}-{k}", [Ellipse(size=(2 * r, 2 * r))],
                      [Stroke(role("primary"), w, op)],
                      trim=Trim(k * span + gap / 2, (k + 1) * span - gap / 2)) for k in range(n)]

    S.add(Layer("fingerprint-ring-outer", arcs("fp-outer", 64, 2, 9, 3, 30),
                Tr(p=EYE, r=K((40, -50, "out"), (76, 0), *loop_wave(IE, LL, LL, 0, -30)),
                   o=K((40, 0, "out"), (64, 100))), parent="phone"))
    S.add(Layer("fingerprint-ring-mid", arcs("fp-mid", 53, 3, 8, 3, 48),
                Tr(p=EYE, r=K((34, 40, "out"), (70, 0), *loop_wave(IE, LL, LL, 0, 24)),
                   o=K((34, 0, "out"), (58, 100))), parent="phone"))

    # Eye ring with a visible gap (record button ring) -----------------------
    S.add(Layer("record-ring", [
        Group("eye-ring", [Ellipse(size=(84, 84))], [Stroke(role("primary"), 6)],
              trim=Trim(0, K((22, 0, "out"), (54, 86)), 0)),
    ], Tr(p=EYE, r=K((22, 40), *[(t, 40 + v, e) for t, v, e in loop_wave(IE, LL, LL, 0, -14)]),
          ), parent="phone"))

    # Pulse ring (intro only) ----------------------------------------------
    S.add(Layer("record-pulse", [
        Group("pulse", [Ellipse(size=K((58, (60, 60), "out"), (92, (170, 170))))],
              [Stroke(role("primary"), 3, K((58, 70, "out"), (92, 0)))]),
    ], Tr(p=EYE), parent="phone", ip=58, op=93))

    # Pupil = record button ------------------------------------------------
    pupil_s = K((20, [0, 0], "out"), (36, [112, 112]), (46, [100, 100]),
                (58, [116, 116]), (74, [100, 100]),
                *[(t, [v, v], e) for t, v, e in loop_wave(IE, 100, LL, 100, 105)])
    S.add(Layer("record-pupil", [
        Group("pupil", [Ellipse(size=(58, 58))], [Fill(role("primary"))]),
    ], Tr(p=EYE, s=pupil_s), parent="phone"))

    # Capture badges --------------------------------------------------------
    def badge_bg(tint):
        return Group("badge", [Ellipse(size=(78, 78))], [Fill(role(tint))])

    icon_col = role("primaryDeep", "ink")
    sw = 4.5

    icons = capture_icons(icon_col, sw)
    video, photo, mic, note = (icons[k] for k in ("video", "photo", "mic", "note"))

    # Bloom order alternates diagonals so no reading direction is implied.
    badges = [
        ("capture-video", (124, 112), "soft2", video, 62, 150, -6),
        ("capture-note", (436, 322), "soft4", note, 72, 150, 6),
        ("capture-photo", (436, 112), "soft6", photo, 82, 100, 5),
        ("capture-mic", (124, 322), "soft1", mic, 92, 100, -5),
    ]
    for name, (tx, ty), tint, icon, t0, per, amp in badges:
        ox, oy = tx + (tx - EYE_ABS[0]) * 0.05, ty + (ty - EYE_ABS[1]) * 0.05
        pos = K((t0, list(EYE_ABS), "out"), (t0 + 20, [ox, oy]), (t0 + 28, [tx, ty]),
                *[(t, [tx, ty + v], e) for t, v, e in loop_wave(IE, per, LL, 0, amp)])
        S.add(Layer(name, [badge_bg(tint)] + icon, Tr(
            p=pos, s=K((t0, [30, 30], "out"), (t0 + 20, [106, 106]), (t0 + 28, [100, 100])),
            o=K((t0, 0, "out"), (t0 + 8, 100)))))

    # Shield badge with a lock ------------------------------------------------
    shield = (Path().move(0, -32)
              .curve((10, -26), (20, -24), (28, -23)).line(28, -4)
              .curve((28, 14), (16, 26), (0, 33))
              .curve((-16, 26), (-28, 14), (-28, -4)).line(-28, -23)
              .curve((-20, -24), (-10, -26), (0, -32)).close())
    lock_col = role("surface", "ink")
    S.add(Layer("shield-badge", [
        Group("shield", [shield], [Fill(role("primary")), Stroke(role("surface"), 6)]),
        Group("lock-shackle", [Path().move(-7, 3).line(-7, -4)
                               .arc(0, -4, 7, 180, 360).line(7, 3)],
              [Stroke(lock_col, 4)]),
        Group("lock-body", [Rect((0, 7), (24, 18), 5)], [Fill(lock_col)]),
        Group("lock-hole", [Ellipse((0, 7), (5, 5))], [Fill(role("primary"))]),
    ], Tr(p=K((96, [0, 82], "out"), (110, [0, 128]), (120, [0, 124])),
          s=K((96, [70, 70], "out"), (110, [104, 104]), (120, [100, 100])),
          o=K((96, 0, "out"), (104, 100))), parent="phone"))

    # Facet shards (sparing accents) ---------------------------------------
    shards = [
        ("shard-1", (226, 52), "facet1", [(-7, -9), (8, -5), (4, 9), (-8, 4)], 150, -5, 20),
        ("shard-2", (346, 46), "facet3", [(-6, -8), (9, -2), (0, 9), (-9, 1)], 100, 5, -16),
        ("shard-3", (40, 216), "facet4", [(-5, -9), (8, -3), (3, 8), (-8, 3)], 100, -4, 12),
        ("shard-4", (520, 214), "facet2", [(-8, -6), (6, -8), (7, 6), (-5, 8)], 150, 4, -10),
    ]
    groups = []
    for n, (name, c, col, pts, per, amp, rot) in enumerate(shards):
        t0 = 92 + n * 4
        groups.append(Group(name, [poly(pts, True)], [Fill(role(col), 85)], Tr(
            p=K((t0, list(c), "out"), *[(t, [c[0], c[1] + v], e)
                                        for t, v, e in loop_wave(IE, per, LL, 0, amp)]),
            s=K((t0, [40, 40], "out"), (t0 + 16, [100, 100])),
            r=K((t0, 0, "out"), (t0 + 16, 0), *[(t, v, e) for t, v, e in
                                                loop_wave(IE, LL, LL, 0, rot)]),
            o=K((t0, 0, "out"), (t0 + 10, 100)))))
    S.add(Layer("facet-shards", groups))
    return S


# ========================================================== scene 2: guide ===

def guide_scene():
    S = Scene("intro-guide", intro_end=132, loop_len=300)
    IE, LL, END = 132, 300, 432
    E = (280, 156)  # eye centre

    for name, c, radii, col, drift in (
        ("bg-blob-a", (150, 250), [110, 126, 100, 118, 104, 122], "soft1", (8, -6)),
        ("bg-blob-b", (420, 110), [116, 100, 124, 106, 120, 98], "soft2", (-8, 6)),
    ):
        pos = K((0, list(c)), (IE, list(c)),
                (IE + 150, [c[0] + drift[0], c[1] + drift[1]]), (END, list(c)))
        sc = K((0, [82, 82], "out"), (30, [100, 100]), (IE, [100, 100]),
               (IE + 150, [106, 106]), (END, [100, 100]))
        S.add(soft_blob(name, *c, radii, role(col),
                        Tr(p=pos, s=sc, o=K((0, 0, "out"), (30, 100)))))

    S.add(Layer("eye-halo", [
        Group("halo-outer", [Ellipse(size=(220, 220))], [Fill(role("soft3"), 35)]),
        Group("halo-inner", [Ellipse(size=(160, 160))], [Fill(role("soft4"), 55)]),
    ], Tr(p=E, s=K((4, [78, 78], "out"), (34, [100, 100]),
                   *[(t, [v, v], e) for t, v, e in loop_wave(IE, 150, LL, 100, 106)]),
          o=K((4, 0, "out"), (30, 100)))))

    # Evidence cards ----------------------------------------------------------
    card_bg = [Fill(role("surface")), Stroke(role("line"), 2.5)]

    def glow(size, keys):
        return Group("read-glow", [Rect(size=(size[0] + 22, size[1] + 22), r=26)],
                     [Fill(role("soft3"))], Tr(o=K(*keys)))

    photo_size, audio_size, note_size = (110, 82), (104, 70), (110, 82)
    photo = [
        Group("card", [Rect(size=photo_size, r=16)], card_bg),
        Group("frame", [Rect(size=(90, 62), r=9)], [Fill(role("soft2"))]),
        Group("hill-back", [poly([(-45, 22), (-12, -12), (20, 22)], True)],
              [Fill(role("primaryDeep"), 70)]),
        Group("hill-front", [poly([(-14, 22), (16, -4), (45, 22)], True)],
              [Fill(role("primary"))]),
        Group("sun", [Ellipse((22, -15), (14, 14))], [Fill(role("facet3"))]),
    ]
    wave = [10, 20, 32, 44, 52, 44, 32, 20, 10]
    audio = [Group("card", [Rect(size=audio_size, r=16)], card_bg)]
    for k, hgt in enumerate(wave):
        x = (k - 4) * 9.5
        mid = min(k, 8 - k)
        per = (60, 75, 50, 100, 60)[mid]
        sy = K(*loop_wave(IE, per, LL, 100, 62)) if mid >= 2 else 100
        audio.append(Group(f"wave-{k + 1}", [poly([(0, -hgt / 2), (0, hgt / 2)])],
                           [Stroke(role("primary"), 5.5)],
                           Tr(p=(x, 0), s=K(*[(t, [100, v], e) for t, v, e in sy.keys])
                              if isinstance(sy, Anim) else (100, 100))))
    note = [Group("card", [Rect(size=note_size, r=16)], card_bg)]
    for k, wdt in enumerate((66, 52, 36)):
        note.append(Group(f"bar-{k + 1}", [poly([(-wdt / 2, (k - 1) * 18), (wdt / 2, (k - 1) * 18)])],
                          [Stroke(role("muted"), 8, 45)]))

    # Glances: top (audio) -> start-side card -> other card, then back.
    def look(t0):
        return [(t0, 0, "out"), (t0 + 8, 100), (t0 + 26, 0)]

    def look_soft(t0):
        return [(t0, 0), (t0 + 12, 55), (t0 + 34, 0)]

    cards = [
        ("card-audio", (280, 44), 0, audio, audio_size, 26, 150, -5,
         look(58) + look_soft(166)),
        ("card-note", (446, 150), 7, note, note_size, 34, 100, 5,
         look(76) + look_soft(220)),
        ("card-photo", (114, 150), -7, photo, photo_size, 42, 150, 5,
         look(92) + look_soft(272)),
    ]
    for name, (tx, ty), rot, content, size, t0, per, amp, glow_keys in cards:
        sx, sy = E[0] + (tx - E[0]) * 0.55, E[1] + (ty - E[1]) * 0.55
        pos = K((t0, [sx, sy], "out"), (t0 + 24, [tx, ty]),
                *[(t, [tx, ty + v], e) for t, v, e in loop_wave(IE, per, LL, 0, amp)])
        S.add(Layer(name, [glow(size, glow_keys)] + content, Tr(
            p=pos, r=K((t0, 0, "out"), (t0 + 24, rot)),
            s=K((t0, [70, 70], "out"), (t0 + 16, [104, 104]), (t0 + 24, [100, 100])),
            o=K((t0, 0, "out"), (t0 + 10, 100)))))

    # Eye --------------------------------------------------------------------
    def arcs(name, r, n, gap, w, op):
        span = 100 / n
        return [Group(f"{name}-{k}", [Ellipse(size=(2 * r, 2 * r))],
                      [Stroke(role("primary"), w, op)],
                      trim=Trim(k * span + gap / 2, (k + 1) * span - gap / 2)) for k in range(n)]

    S.add(Layer("eye-outer-ring", arcs("ring-arc", 58, 3, 8, 3, 40),
                Tr(p=E, r=K((16, -60, "out"), (50, 0), *loop_wave(IE, LL, LL, 0, 30)),
                   o=K((16, 0, "out"), (40, 100)))))
    S.add(Layer("eye-ring", [
        Group("ring", [Ellipse(size=(84, 84))], [Stroke(role("primary"), 7)],
              trim=Trim(0, K((10, 0, "out"), (42, 86)), 0)),
    ], Tr(p=E, r=K((10, 40), *[(t, 40 + v, e) for t, v, e in loop_wave(IE, LL, LL, 0, -14)]))))

    up, right, left = [0, -9], [9, -1], [-9, -1]
    off = K((16, [0, 0]), (54, [0, 0]), (62, up), (70, up), (78, right), (86, right),
            (94, left), (102, left), (112, [0, 0]),
            (IE, [0, 0]), (158, up), (184, up), (210, right), (238, right),
            (262, left), (290, left), (316, [0, 0]), (END, [0, 0]))
    off.keys = [(t, [E[0] + v[0], E[1] + v[1]], e) for t, v, e in off.keys]
    S.add(Layer("eye-pupil", [
        Group("pupil", [Ellipse(size=(46, 46))], [Fill(role("primary"))]),
    ], Tr(p=off, s=K((16, [0, 0], "out"), (32, [112, 112]), (42, [100, 100]),
                     *[(t, [v, v], e) for t, v, e in loop_wave(IE, 100, LL, 100, 105)]))))

    # Checklist (rows are mirror-symmetric) ----------------------------------
    CL = (280, 332)
    cl_p = K((50, [CL[0], CL[1] + 26], "out"), (78, list(CL)),
             *[(t, [CL[0], CL[1] + v], e) for t, v, e in loop_wave(IE, LL, LL, 0, -4)])
    S.add(Layer("checklist-card", [
        Group("card", [Rect(size=(316, 134), r=26)],
              [Fill(role("surface")), Stroke(role("line"), 2.5)]),
    ], Tr(p=cl_p, s=K((50, [94, 94], "out"), (78, [100, 100])), o=K((50, 0, "out"), (64, 100)))))

    rows = [(-38, 74, 98), (0, 96, 108), (38, 58, 118)]
    check_col = role("surface", "ink")
    for k, (y, half, t0) in enumerate(rows):
        bar_col = K((t0, "line"), (t0 + 12, "soft2"))
        bar_col.keys = [(t, role(v), e) for t, v, e in bar_col.keys]
        bars = [Group(f"bar-{side}", [poly([(sgn * 27, y), (sgn * (27 + half), y)])],
                      [Stroke(bar_col, 10)]) for side, sgn in (("a", -1), ("b", 1))]
        S.add(Layer(f"check-row-{k + 1}", bars + [
            Group("check-empty", [Ellipse((0, y), (30, 30))], [Stroke(role("line"), 3)]),
            Group("check-fill", [Ellipse(size=(30, 30))], [Fill(role("primary"))],
                  Tr(p=(0, y), s=K((t0, [0, 0], "out"), (t0 + 8, [114, 114]),
                                   (t0 + 13, [100, 100])))),
            Group("check-mark", [poly([(-6, y + 0.5), (-1.5, y + 5), (7, y - 4.5)])],
                  [Stroke(check_col, 3.5)], trim=Trim(0, K((t0 + 3, 0, "out"), (t0 + 13, 100)))),
        ], Tr(o=K((50, 0, "out"), (64, 100))), parent="checklist-card"))
    return S


# ===================================================== scene 3: analyzing ===

# Prism Twist facets, from design/logo/kit/symbol/chameleon-symbol-blue.svg
# (same order as src/components/brand/chameleon-mark.ts). The mark is never
# mirrored: it faces right in every language.
MARK_SVG = os.path.join(OUT, "..", "..", "logo", "kit", "symbol", "chameleon-symbol-blue.svg")
MARK_EYE, MARK_PUPIL_R = (119.8, 142.5), 28.8


def mark_facets(scale):
    """Facet polygons around the eye at (0, 0), and the pupil radius."""
    import re
    svg = open(MARK_SVG).read()
    paths = re.findall(r'<path fill="#0246F1" d="([^"]+)"', svg)[:6]
    facets = []
    for d in paths:
        nums = [float(n) for n in re.findall(r"-?\d+\.?\d*", d)]
        pts = [((x - MARK_EYE[0]) * scale, (y - MARK_EYE[1]) * scale)
               for x, y in zip(nums[::2], nums[1::2])]
        facets.append(poly(pts, True))
    return facets, MARK_PUPIL_R * scale


def sparkle(s):
    """Four-point AI sparkle, centred on (0, 0)."""
    k = 0.16 * s
    return (Path().move(0, -s).curve((k, -k), (k, -k), (s, 0))
            .curve((k, k), (k, k), (0, s)).curve((-k, k), (-k, k), (-s, 0))
            .curve((-k, -k), (-k, -k), (0, -s)).close())


def brackets(half, arm):
    """Detection corner brackets around a square of side 2 * half."""
    h, a = half, arm
    return [poly([(sx * h, sy * (h - a)), (sx * h, sy * h), (sx * (h - a), sy * h)])
            for sx in (-1, 1) for sy in (-1, 1)]


def analyzing_scene():
    """The eye analyses each piece of evidence: brackets lock on, a scan line
    reads it, its signal runs through the network into the pupil, and the
    facets take on its colour."""
    S = Scene("analyzing", intro_end=90, loop_len=600)
    IE, LL, END = 90, 600, 690
    C = (280, 214)            # the eye
    cycle = LL // 3

    # Backdrop ----------------------------------------------------------------
    for name, c, radii, col, drift in (
        ("bg-blob-a", (170, 150), [112, 100, 122, 96, 110, 118], "soft2", (8, 6)),
        ("bg-blob-b", (396, 296), [108, 124, 98, 116, 104, 120], "soft1", (-8, -6)),
    ):
        pos = K((0, list(c)), (IE, list(c)), (IE + LL / 2, [c[0] + drift[0], c[1] + drift[1]]),
                (END, list(c)))
        sc = K((0, [82, 82], "out"), (30, [100, 100]),
               *[(t, [v, v], e) for t, v, e in loop_wave(IE, LL / 2, LL, 100, 106)])
        S.add(soft_blob(name, *c, radii, role(col), Tr(p=pos, s=sc, o=K((0, 0, "out"), (30, 100)))))

    S.add(Layer("eye-halo", [
        Group("halo-outer", [Ellipse(size=(236, 236))], [Fill(role("soft3"), 35)]),
        Group("halo-inner", [Ellipse(size=(176, 176))], [Fill(role("soft4"), 50)]),
    ], Tr(p=C, s=K((0, [78, 78], "out"), (34, [100, 100]),
                   *[(t, [v, v], e) for t, v, e in loop_wave(IE, 150, LL, 100, 105)]),
          o=K((0, 0, "out"), (28, 100)))))

    # Neural network: evidence and small nodes, wired to the eye and to each other
    evidence = [  # name, centre (relative to the eye), icon, tint, colour it lends
        ("evidence-photo", (-188, -92), "photo", "soft6", "facet3"),
        ("evidence-audio", (188, -92), "mic", "soft2", "facet2"),
        ("evidence-note", (0, 156), "note", "soft4", "facet1"),
    ]
    nodes = {"n1": (-96, -168), "n2": (96, -168), "n3": (-236, 30), "n4": (236, 30),
             "n5": (-150, 118), "n6": (150, 118)}
    ring = [(-188, -92), nodes["n1"], nodes["n2"], (188, -92), nodes["n4"], nodes["n6"],
            (0, 156), nodes["n5"], nodes["n3"]]
    spokes = [e[1] for e in evidence] + list(nodes.values())

    links = []
    for i, p in enumerate(spokes):
        links.append(Group(f"spoke-{i + 1}", [poly([(0, 0), p])],
                           [Stroke(role("primary"), 2, 24)],
                           trim=Trim(0, K((20 + 3 * i, 0, "out"), (48 + 3 * i, 100)))))
    for i, p in enumerate(ring):
        q = ring[(i + 1) % len(ring)]
        links.append(Group(f"web-{i + 1}", [poly([p, q])], [Stroke(role("primary"), 2, 16)],
                           trim=Trim(0, K((40 + 3 * i, 0, "out"), (66 + 3 * i, 100)))))
    S.add(Layer("network-links", links, Tr(p=C)))

    # Ambient processing: small pulses run from the nodes into the eye.
    ambient, node_groups = [], []
    for i, (name, p) in enumerate(nodes.items()):
        period = (150, 200, 120, 150, 200, 120)[i]
        delay = (12, 60, 30, 90, 20, 70)[i]
        pos_keys, op_keys, glow_keys = [(0, list(p))], [(0, 0)], [(0, 0)]
        t = IE + delay
        while t + 51 <= END:
            pos_keys += [(t, list(p), "in"), (t + 50, [p[0] * 0.3, p[1] * 0.3]), (t + 51, list(p))]
            op_keys += [(t, 0), (t + 6, 100), (t + 40, 100), (t + 50, 0)]
            glow_keys += [(t - 10 if t - 10 > glow_keys[-1][0] else t, 0), (t + 2, 100), (t + 30, 0)]
            t += period
        ambient.append(Group(f"pulse-{name}", [Ellipse(size=(9, 9))], [Fill(role("primary"))],
                             Tr(p=K(*pos_keys), o=K(*op_keys))))
        node_groups.append(Group(f"node-{name}", [Ellipse(p, (14, 14))],
                                 [Fill(role("surface")), Stroke(role("primary"), 3)],
                                 Tr(o=100)))
        node_groups.append(Group(f"node-{name}-lit", [Ellipse(p, (14, 14))],
                                 [Fill(role("primary"))], Tr(o=K(*glow_keys))))
    S.add(Layer("network-pulses", ambient, Tr(p=C)))
    S.add(Layer("network-nodes", node_groups, Tr(
        p=C, s=K((44, [90, 90], "out"), (70, [100, 100])), o=K((44, 0, "out"), (62, 100)))))

    # Evidence: brackets lock on, a scan line reads it, its signal travels in.
    icons = capture_icons(role("primaryDeep", "ink"), 4.5)
    signals = []
    for k, (name, at, icon, tint, hue) in enumerate(evidence):
        t0, c0 = 50 + 6 * k, IE + cycle * k
        ax, ay = at
        if k == 0:  # the still (Reduce Motion) shows the first one being read
            lock_o = K((72, 0, "out"), (86, 100), (c0 + 70, 100), (c0 + 90, 0),
                       (END - 22, 0, "out"), (END - 8, 100), (END, 100))
            lock_s = K((72, [135, 135], "out"), (90, [100, 100]), (END - 22, [135, 135], "out"),
                       (END - 4, [100, 100]), (END, [100, 100]))
        else:
            lock_o = K((c0 - 22, 0, "out"), (c0 - 8, 100), (c0 + 70, 100), (c0 + 90, 0))
            lock_s = K((IE, [135, 135]), (c0 - 22, [135, 135], "out"), (c0 - 4, [100, 100]),
                       (c0 + 90, [100, 100]), (c0 + 91, [135, 135]))
        scan_y = K((c0 + 4, -40), (c0 + 34, 40), (c0 + 64, -40))
        scan_o = K((c0, 0), (c0 + 6, 100), (c0 + 58, 100), (c0 + 66, 0))
        S.add(Layer(name, [
            Group("read-glow", [Ellipse(size=(124, 124))], [Fill(role("soft3"))],
                  Tr(o=K((c0, 0, "out"), (c0 + 16, 90), (c0 + 80, 0)))),
            Group("badge", [Ellipse(size=(78, 78))], [Fill(role(tint))]),
        ] + icons[icon] + [
            Group("scan-line", [poly([(-46, 0), (46, 0)])], [Stroke(role("primary"), 4)],
                  Tr(p=K(*[(t, [0, v], e) for t, v, e in scan_y.keys]), o=scan_o)),
            Group("detect-brackets", brackets(58, 18), [Stroke(role("primary"), 5)],
                  Tr(s=lock_s, o=lock_o)),
        ], Tr(p=[C[0] + ax, C[1] + ay],
              s=K((t0, [0, 0], "out"), (t0 + 16, [82, 82]), (t0 + 24, [76, 76])),
              o=K((t0, 0, "out"), (t0 + 8, 100)))))
        signals.append(Group(f"signal-{name}", [Ellipse(size=(16, 16))], [Fill(role(hue))], Tr(
            # Hidden between trips; it jumps back so the loop ends where it starts.
            p=K((c0 + 56, [ax * 0.8, ay * 0.8], "in"), (c0 + 96, [0, 0]),
                (c0 + 97, [ax * 0.8, ay * 0.8])),
            s=K((c0 + 56, [60, 60], "out"), (c0 + 68, [100, 100]), (c0 + 96, [55, 55]),
                (c0 + 97, [60, 60])),
            o=K((c0 + 55, 0), (c0 + 56, 0, "out"), (c0 + 64, 100), (c0 + 88, 100), (c0 + 96, 0)))))
    S.add(Layer("evidence-signals", signals, Tr(p=C)))

    # The mark: facets twist into place, then take on each evidence colour ---
    facets, pupil_r = mark_facets(0.66)
    order = [1, 2, 3, 4, 5, 0]  # same order as the Bloom splash
    for i, f in enumerate(order):
        t0 = 8 + 6 * i
        colour_keys, twist_keys = [(0, role("primary"))], [(t0, -28, "out"), (t0 + 30, 0)]
        for k, ev in enumerate(evidence):
            s0 = IE + cycle * k + 96 + 6 * i
            colour_keys += [(s0, role("primary")), (s0 + 15, role(ev[4])),
                            (s0 + 35, role(ev[4])), (s0 + 60, role("primary"))]
            twist_keys += [(s0, 0), (s0 + 25, 5), (s0 + 60, 0)]
        S.add(Layer(f"facet-{f + 1}", [
            Group("facet", [facets[f]], [Fill(K(*colour_keys))]),
        ], Tr(p=C, r=K(*twist_keys), s=K((t0, [55, 55], "out"), (t0 + 30, [100, 100])),
              o=K((t0, 0, "out"), (t0 + 14, 100)))))

    pulses = []
    for k in range(len(evidence)):
        p0 = IE + cycle * k + 94
        pulses += [(p0, [100, 100]), (p0 + 10, [116, 116]), (p0 + 30, [100, 100])]
    S.add(Layer("pupil", [
        Group("pupil", [Ellipse(size=(2 * pupil_r, 2 * pupil_r))], [Fill(role("primary"))]),
    ], Tr(p=C, s=K((4, [0, 0], "out"), (20, [112, 112]), (30, [100, 100]), (IE, [100, 100]),
                   *pulses, (END, [100, 100])))))

    # AI sparkles: twinkle in after each insight reaches the eye -------------
    sparks = []
    for j, (p, size, col) in enumerate((((84, -96), 15, "primary"), ((-104, -34), 11, "facet2"),
                                        ((96, 54), 9, "facet5"))):
        sc_keys = [(60 + 6 * j, [0, 0], "out"), (76 + 6 * j, [115, 115]), (IE, [100, 100])]
        r_keys = [(60 + 6 * j, -45, "out"), (78 + 6 * j, 0)]
        for k in range(len(evidence)):
            s0 = IE + cycle * k + 104 + 8 * j
            sc_keys += [(s0, [100, 100]), (s0 + 12, [135, 135]), (s0 + 34, [100, 100])]
            # quarter turns look identical; the last one is a half turn so the loop ends on 360
            r_keys += [(s0, 90 * k), (s0 + 34, 90 * k + (180 if k == 2 else 90))]
        sparks.append(Group(f"sparkle-{j + 1}", [sparkle(size)], [Fill(role(col))],
                            Tr(p=p, s=K(*sc_keys, (END, [100, 100])), r=K(*r_keys, (END, 360)))))
    S.add(Layer("ai-sparkles", sparks, Tr(p=C)))
    return S


# ================================================================== main ===

def main():
    for scene in (capture_scene(), guide_scene(), analyzing_scene()):
        for theme in ("light", "dark"):
            base = os.path.join(OUT, f"{scene.name}-{theme}")
            with open(base + ".json", "w") as f:
                json.dump(scene.lottie(theme), f, separators=(",", ":"))
            with open(base + "-still.svg", "w") as f:
                f.write(scene.svg(theme, scene.intro_end))
            # preview copy with the canvas colour, for review only
            with open(os.path.join(OUT, "preview", f"{scene.name}-{theme}-still-canvas.svg"), "w") as f:
                f.write(scene.svg(theme, scene.intro_end, background=True))
        print(scene.name, "intro 0 ->", scene.intro_end, "loop", scene.intro_end, "->", scene.total)


if __name__ == "__main__":
    os.makedirs(os.path.join(OUT, "preview"), exist_ok=True)
    main()
