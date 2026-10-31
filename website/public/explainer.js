// "How it works": the app's animated explainer (src/components/demo/explainer),
// ported to the web. Eight chapters on a fixed 360 × 420 stage, driven by
// keyframes read from a chapter clock (ms), with the same timings, positions
// and words as the app. Plays by itself while on screen; Back / Pause / Next
// and the chapter list take over. Reduce Motion shows each chapter's final
// picture.
(function () {
  "use strict";

  var root = document.querySelector("[data-explainer]");
  var dataEl = document.getElementById("explainer-data");
  if (!root || !dataEl) return;
  var D = JSON.parse(dataEl.textContent);
  var T = D.text.mock;
  var RTL = D.dir === "rtl";
  var LOCALE = D.lang + "-u-nu-latn";
  var W = 360;
  var H = 420;
  var HOLD = 900;
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------- keyframes

  var EASE = { io: 0, out: 1, in: 2, back: 3, linear: 4 };
  function ease(code, p) {
    if (code === 0) return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    if (code === 1) return 1 - Math.pow(1 - p, 3);
    if (code === 2) return p * p * p;
    if (code === 3) {
      var s = 1.5;
      var q = 1 - p;
      return 1 - q * q * ((s + 1) * q - s);
    }
    return p;
  }
  function tracks(keys) {
    keys = keys.slice().sort(function (a, b) {
      return a.at - b.at;
    });
    var defaults = { x: 0, y: 0, s: 1, o: 1, r: 0 };
    var out = {};
    Object.keys(defaults).forEach(function (prop) {
      var first = keys.filter(function (k) {
        return k[prop] !== undefined;
      })[0];
      var last = first ? first[prop] : defaults[prop];
      var tr = { ts: [], vs: [], es: [] };
      keys.forEach(function (k) {
        if (k[prop] !== undefined) last = k[prop];
        tr.ts.push(k.at);
        tr.vs.push(last);
        tr.es.push(EASE[k.ease || "io"]);
      });
      out[prop] = tr;
    });
    out.placed = keys.some(function (k) {
      return k.x !== undefined || k.y !== undefined;
    });
    return out;
  }
  function sample(tr, t) {
    var ts = tr.ts;
    var vs = tr.vs;
    if (t <= ts[0]) return vs[0];
    for (var i = 1; i < ts.length; i++) {
      if (t <= ts[i]) {
        var span = ts[i] - ts[i - 1];
        var p = span <= 0 ? 1 : ease(tr.es[i], (t - ts[i - 1]) / span);
        return vs[i - 1] + (vs[i] - vs[i - 1]) * p;
      }
    }
    return vs[vs.length - 1];
  }
  function ramp(t, from, to, kind) {
    var p = Math.min(1, Math.max(0, (t - from) / Math.max(1, to - from)));
    return ease(EASE[kind || "io"], p);
  }
  function pop(x, y, at, out) {
    var keys = [
      { at: at, x: x, y: y, s: 0.4, o: 0 },
      { at: at + 380, s: 1, o: 1, ease: "back" },
    ];
    if (out !== undefined) keys.push({ at: out }, { at: out + 300, s: 0.85, o: 0 });
    return keys;
  }

  // ---------------------------------------------------------- scene building

  var items = []; // { draw(t) }

  function el(html) {
    var box = document.createElement("div");
    box.innerHTML = html;
    return box.firstElementChild;
  }

  /** An element placed by its centre and animated through keyframes. */
  function mv(parent, w, h, keys, html, cls) {
    var node = document.createElement("div");
    node.className = "ex-move" + (cls ? " " + cls : "");
    node.style.width = w + "px";
    node.style.height = h + "px";
    var tr = tracks(keys);
    if (!tr.placed) node.classList.add("ex-flow");
    if (html) node.innerHTML = html;
    parent.appendChild(node);
    items.push({
      draw: function (t) {
        var o = sample(tr.o, t);
        node.style.opacity = o;
        node.style.visibility = o <= 0.001 ? "hidden" : "visible";
        var s = sample(tr.s, t);
        var r = sample(tr.r, t);
        node.style.transform = tr.placed
          ? "translate(" + (sample(tr.x, t) - w / 2) + "px," + (sample(tr.y, t) - h / 2) + "px) scale(" + s + ") rotate(" + r + "deg)"
          : "scale(" + s + ") rotate(" + r + "deg)";
      },
    });
    return node;
  }

  var NS = "http://www.w3.org/2000/svg";
  var uid = 0;
  function svgEl(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  /** A drawing layer over the stage, for wires, signals and the logo. */
  function ink(parent) {
    return svgEl("svg", { class: "ex-ink", viewBox: "0 0 " + W + " " + H, width: W, height: H, "aria-hidden": "true" }, parent);
  }
  function control(a, b, bend) {
    var mx = (a[0] + b[0]) / 2;
    var my = (a[1] + b[1]) / 2;
    var dx = b[0] - a[0];
    var dy = b[1] - a[1];
    var len = Math.hypot(dx, dy) || 1;
    return [mx - (dy / len) * bend, my + (dx / len) * bend];
  }
  /** A curved line that draws itself between `at` and `at + dur`. */
  function wire(svg, o) {
    var c = control(o.from, o.to, o.bend || 0);
    var d = "M " + o.from[0] + " " + o.from[1] + " Q " + c[0] + " " + c[1] + " " + o.to[0] + " " + o.to[1];
    var dur = o.dur || 600;
    var width = o.width || 2;
    var path;
    var reveal;
    if (o.dashed) {
      var id = "exm" + ++uid;
      var mask = svgEl("mask", { id: id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, svg);
      reveal = svgEl("path", { d: d, fill: "none", stroke: "#fff", "stroke-width": width + 4, "stroke-linecap": "round", pathLength: 1, "stroke-dasharray": "1 1" }, mask);
      path = svgEl("path", { d: d, fill: "none", "stroke-width": width, "stroke-linecap": "round", "stroke-dasharray": "2 7", mask: "url(#" + id + ")" }, svg);
    } else {
      path = svgEl("path", { d: d, fill: "none", "stroke-width": width, "stroke-linecap": "round", pathLength: 1, "stroke-dasharray": "1 1" }, svg);
      reveal = path;
    }
    path.style.stroke = o.color;
    items.push({
      draw: function (t) {
        var p = ramp(t, o.at, o.at + dur, "out");
        var fade = o.out !== undefined ? ramp(t, o.out, o.out + 300) : 0;
        reveal.setAttribute("stroke-dashoffset", 1 - p);
        path.style.opacity = (o.opacity === undefined ? 1 : o.opacity) * (p > 0 ? 1 : 0) * (1 - fade);
      },
    });
  }
  /** A dot travelling along a wire's curve. */
  function signal(svg, o) {
    var c = control(o.from, o.to, o.bend || 0);
    var dur = o.dur || 900;
    var r = o.r || 5;
    var g = svgEl("g", {}, svg);
    var halo = svgEl("circle", { r: r * 2.2, opacity: 0.22 }, g);
    var dot = svgEl("circle", { r: r }, g);
    halo.style.fill = o.color;
    dot.style.fill = o.color;
    items.push({
      draw: function (t) {
        var raw = (t - o.at) / dur;
        var p = ease(0, Math.min(1, Math.max(0, raw)));
        var u = 1 - p;
        var x = u * u * o.from[0] + 2 * u * p * c[0] + p * p * o.to[0];
        var y = u * u * o.from[1] + 2 * u * p * c[1] + p * p * o.to[1];
        g.setAttribute("transform", "translate(" + x + " " + y + ")");
        g.style.opacity = raw <= 0 || raw >= 1 ? 0 : Math.min(1, raw * 6, (1 - raw) * 6);
      },
    });
  }
  /** A ring that grows and fades. */
  function ripple(svg, o) {
    var dur = o.dur || 900;
    var r = o.r || 30;
    var c = svgEl("circle", { cx: o.x, cy: o.y, fill: "none", "stroke-width": o.width || 3 }, svg);
    c.style.stroke = o.color;
    items.push({
      draw: function (t) {
        var p = ramp(t, o.at, o.at + dur, "out");
        c.setAttribute("r", r * (0.5 + p));
        c.style.opacity = p > 0 && p < 1 ? 1 - p : 0;
      },
    });
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  function hexToRgb(h) {
    h = h.replace("#", "");
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, p) {
    var x = hexToRgb(a);
    var y = hexToRgb(b);
    return "rgb(" + [0, 1, 2].map(function (i) {
      return Math.round(x[i] + (y[i] - x[i]) * p);
    }).join(",") + ")";
  }
  /** The Chameleon AI mark from its real geometry: the facets assemble around the eye. */
  function mark(svg, o) {
    var M = D.mark;
    var k = o.size / M.viewbox;
    var g = svgEl("g", { transform: "translate(" + (o.x - M.eye.x * k) + " " + (o.y - M.eye.y * k) + ") scale(" + k + ")" }, svg);
    var order = [1, 2, 3, 4, 5, 0];
    var facets = M.facets.map(function (d, i) {
      return { node: svgEl("path", { d: d }, g), at: o.at + order.indexOf(i) * 80, index: i };
    });
    var pupil = svgEl("circle", { cx: M.eye.x, cy: M.eye.y, r: 0 }, g);
    pupil.style.fill = "var(--electric)";
    items.push({
      draw: function (t) {
        var logo = cssVar("--logo");
        var stops = null;
        if (o.shiftFrom !== undefined && t >= o.shiftFrom) {
          stops = [logo];
          for (var n = 1; n <= 6; n++) stops.push(cssVar("--facet-" + n));
          stops.push(logo);
        }
        facets.forEach(function (f) {
          var p = ramp(t, f.at, f.at + 600, "back");
          var deg = (1 - p) * -0.9 * (180 / Math.PI);
          f.node.setAttribute(
            "transform",
            "translate(" + M.eye.x + " " + M.eye.y + ") rotate(" + deg + ") scale(" + Math.max(0.001, p) + ") translate(" + -M.eye.x + " " + -M.eye.y + ")",
          );
          f.node.style.opacity = Math.min(1, p * 2);
          if (stops) {
            // A wave of colour that travels round the eye, facet after facet.
            var phase = ((((t - o.shiftFrom) / 2600 - f.index * 0.12) % 1) + 1) % 1;
            var seg = phase * (stops.length - 1);
            var i = Math.min(stops.length - 2, Math.floor(seg));
            f.node.style.fill = mix(stops[i], stops[i + 1], seg - i);
          } else f.node.style.fill = "var(--logo)";
        });
        var look = o.look ? o.look(t) : { x: 0, y: 0 };
        pupil.setAttribute("r", M.pupil * ramp(t, o.at + 200, o.at + 700, "back"));
        pupil.setAttribute("cx", M.eye.x + look.x * 7);
        pupil.setAttribute("cy", M.eye.y + look.y * 7);
      },
    });
  }

  // ---------------------------------------------------------- pieces

  function icon(name, size, color) {
    var svg = D.icons[name] || "";
    return '<span class="ex-icon" style="width:' + size + "px;height:" + size + "px" + (color ? ";color:" + color : "") + '">' + svg + "</span>";
  }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function badge(name, size, tone) {
    return '<span class="ex-badge ex-' + (tone || "soft") + '" style="width:' + size + "px;height:" + size + 'px">' + icon(name, Math.round(size * 0.52)) + "</span>";
  }
  function chip(label, opt) {
    opt = opt || {};
    return '<span class="ex-chip-box"><span class="ex-chip ex-' + (opt.tone || "surface") + (opt.dashed ? " ex-dashed" : "") + '" dir="' + D.dir + '">' + (opt.icon ? icon(opt.icon, 14) : "") + "<span>" + esc(label) + "</span></span></span>";
  }
  function stillPic(size) {
    return '<div class="ex-still"><i></i>' + icon("car", size, "#fff") + "</div>";
  }
  function mini(inner) {
    return '<div class="ex-mini"><div class="ex-mini-screen">' + (inner || "") + '<i class="ex-notch"></i></div></div>';
  }
  function bar(width, tone) {
    return '<span class="ex-bar' + (tone === "electric" ? " ex-bar-e" : "") + '" style="width:' + width + '"></span>';
  }
  function car(color, glass) {
    var wheels = "";
    [8, 92].forEach(function (x) {
      [-4, 56].forEach(function (y) {
        wheels += '<i style="left:' + x + "px;top:" + y + "px;background:" + glass + '"></i>';
      });
    });
    return '<div class="ex-car">' + wheels + '<b style="background:' + color + '"></b><i class="ex-glass" style="background:' + glass + '"></i></div>';
  }
  function evidenceCard(kind) {
    var inside =
      kind === "voice"
        ? '<div class="ex-voice">' + [10, 18, 28, 20, 34, 24, 14, 22, 12].map(function (h) {
            return '<i style="height:' + h + 'px"></i>';
          }).join("") + "</div>"
        : stillPic(kind === "video" ? 30 : 26);
    return '<div class="ex-panel">' + inside + '<span class="ex-corner">' + badge(kind === "photo" ? "camera" : kind === "voice" ? "wave" : "video", 20, "solid") + "</span></div>";
  }
  function num(n, digits) {
    return new Intl.NumberFormat(LOCALE, { minimumIntegerDigits: digits || 1 }).format(n);
  }

  var C = {
    electric: "var(--electric)",
    success: "var(--success)",
    danger: "var(--danger)",
    muted: "var(--muted)",
  };

  // ---------------------------------------------------------- chapters

  // 1. Every recording becomes evidence
  function evidence(S) {
    var road = mv(S, 320, 96, [{ at: 0, x: 180, y: 84, o: 0 }, { at: 400, o: 1 }, { at: 3300 }, { at: 3700, o: 0, s: 0.9 }],
      '<div class="ex-road"><div class="ex-lanes">' + "<i></i>".repeat(6) + '</div><div class="ex-ltr"></div></div>');
    var lane = road.querySelector(".ex-ltr");
    mv(lane, 132, 64, [{ at: 0, x: 30, y: 48, s: 0.55 }, { at: 400 }, { at: 1100, x: 118, ease: "in" }, { at: 1250, x: 112, ease: "out" }], car("var(--muted)", "var(--line)"));
    mv(lane, 132, 64, [{ at: 0, x: 190, y: 48, s: 0.55 }, { at: 1100 }, { at: 1180, x: 197, ease: "out" }, { at: 1500, x: 192 }], car("var(--electric)", "var(--select)"));
    mv(S, 300, 120, [{ at: 2000, x: 180, y: 84, s: 1.12, o: 0 }, { at: 2400, s: 1, o: 1, ease: "out" }, { at: 3300 }, { at: 3700, o: 0 }],
      '<div class="ex-frame"><i></i><i></i><i></i><i></i></div>');
    var dev = mv(S, 124, 232, [{ at: 1300, x: 180, y: 540, o: 0 }, { at: 2100, y: 300, o: 1, ease: "out" }, { at: 4500 }, { at: 5000, y: 336, s: 0.85 }, { at: 7000 }, { at: 7600, y: 540, o: 0, ease: "in" }],
      mini(stillPic(44) + '<i class="ex-shutter"></i>'));
    mv(dev.querySelector(".ex-mini-screen"), 60, 22, [{ at: 2300, x: 57, y: 30, o: 0 }, { at: 2500, o: 1 }],
      '<span class="ex-rec"><i></i><span dir="ltr">' + num(0, 2) + ":" + num(7, 2) + "</span></span>");
    var cards = [
      { kind: "video", x: 70, y: 112, at: 3900 },
      { kind: "voice", x: 180, y: 70, at: 4150 },
      { kind: "photo", x: 290, y: 112, at: 4400 },
    ];
    cards.forEach(function (c) {
      mv(S, 92, 72, [{ at: c.at, x: 180, y: 290, s: 0.3, o: 0 }, { at: c.at + 120, o: 1 }, { at: c.at + 650, x: c.x, y: c.y, s: 1, ease: "back" }, { at: 7000 }, { at: 7500, x: 180, y: 300, s: 0.3, o: 0, ease: "in" }], evidenceCard(c.kind));
    });
    cards.forEach(function (c, i) {
      ["clock", "pin", "fingerprint"].forEach(function (stamp, j) {
        mv(S, 26, 26, pop(c.x - 28 + j * 28, c.y + 52, 5000 + i * 380 + j * 130).concat([{ at: 7000 }, { at: 7300, o: 0, s: 0.5 }]), badge(stamp, 26, stamp === "fingerprint" ? "solid" : "surface"));
      });
    });
    mv(S, 300, 40, pop(180, 205, 6400, 7000),
      '<div class="ex-row-c">' + chip(T.time, { icon: "clock" }) + chip(T.place, { icon: "pin" }) + chip(T.fingerprint, { icon: "fingerprint", tone: "soft" }) + "</div>");
    var I = ink(S);
    ripple(I, { x: 180, y: 110, r: 60, at: 7700, color: C.electric });
    ripple(I, { x: 180, y: 110, r: 60, at: 8000, color: C.electric });
    wire(I, { from: [180, 160], to: [95, 226], bend: -20, at: 8200, color: C.success, width: 2.5 });
    wire(I, { from: [180, 160], to: [265, 226], bend: 20, at: 9200, color: C.danger, width: 2.5, dashed: true });
    mv(S, 96, 96, pop(180, 110, 7600), '<div class="ex-print">' + icon("fingerprint", 52) + "</div>");
    mv(S, 100, 74, pop(95, 264, 8000), evidenceCard("video"));
    mv(S, 100, 74, pop(265, 264, 8700), evidenceCard("video"));
    mv(S, 34, 34, [{ at: 8900, x: 300, y: 238, s: 0.4, o: 0 }, { at: 9200, s: 1, o: 1, ease: "back" }, { at: 9350, r: -15 }, { at: 9500, r: 10 }, { at: 9650, r: 0 }], badge("pencil", 34, "surface"));
    mv(S, 170, 36, pop(95, 330, 8600), chip(T.matches, { icon: "tick", tone: "success" }));
    mv(S, 170, 36, pop(265, 330, 9600), chip(T.noMatch, { icon: "close", tone: "danger" }));
  }

  // 2. Locked on your device
  function lock(S) {
    var COLS = 4;
    var ROWS = 3;
    var TILE = 34;
    mv(S, 136, 102, pop(180, 150, 0).concat([{ at: 900 }, { at: 1050, o: 0 }]), '<div class="ex-panel">' + stillPic(40) + "</div>");
    for (var index = 0; index < COLS * ROWS; index++) {
      var c = index % COLS;
      var r = Math.floor(index / COLS);
      var cx = 180 + (c - (COLS - 1) / 2) * TILE;
      var cy = 150 + (r - (ROWS - 1) / 2) * TILE;
      var flip = 2300 + index * 90;
      var spread = [{ at: 900, x: cx, y: cy, o: 0 }, { at: 1000, o: 1 }, { at: 1500 }, { at: 2000, x: 180 + (cx - 180) * 1.18, y: 150 + (cy - 150) * 1.18 }];
      var gather = [{ at: 7100 + index * 40 }, { at: 7900 + index * 40, x: 180 + (c - 1.5) * 15, y: 56 + (r - 1) * 13, s: 0.36, ease: "io" }];
      mv(S, TILE - 2, TILE - 2, spread.concat([{ at: flip }, { at: flip + 300, o: 0, r: 90 }]), '<div class="ex-tile" style="background:var(--tint-' + (((c + r * 2) % 6) + 1) + ')"></div>');
      var dots = "";
      for (var i = 0; i < 4; i++) dots += '<i style="opacity:' + (((index * 7 + i * 3) % 5) / 5 + 0.15) + '"></i>';
      mv(S, TILE - 2, TILE - 2, spread.map(function (k) {
        var n = {};
        for (var p in k) n[p] = k[p];
        n.o = 0;
        return n;
      }).concat([{ at: flip, r: -90 }, { at: flip + 300, o: 1, r: 0 }], gather), '<div class="ex-scrambled">' + dots + "</div>");
    }
    var I = ink(S);
    ripple(I, { x: 180, y: 150, r: 56, at: 3900, color: C.electric });
    wire(I, { from: [180, 176], to: [180, 300], at: 5000, dur: 700, color: C.electric, dashed: true, width: 2.5, out: 6600 });
    signal(I, { from: [180, 176], to: [180, 314], at: 5200, dur: 900, color: C.electric });
    mv(S, 60, 60, pop(180, 150, 3800).concat([{ at: 7000 }, { at: 7300, o: 0, s: 0.6 }]), badge("lock", 60, "solid"));
    mv(S, 300, 36, pop(180, 228, 4300, 6900), chip(T.encrypted, { icon: "lock" }));
    var dev = mv(S, 92, 164, [{ at: 4400, x: 180, y: 520, o: 0 }, { at: 5000, y: 336, o: 1, ease: "out" }], mini(""));
    mv(dev.querySelector(".ex-mini-screen"), 40, 40, pop(41, 77, 6050), badge("key", 40, "soft"));
    mv(S, 34, 34, [{ at: 5100, x: 180, y: 176, o: 0, s: 0.6 }, { at: 5250, o: 1, s: 1 }, { at: 6050, y: 330, s: 0.7, ease: "io" }, { at: 6150, o: 0 }], badge("key", 34, "solid"));
    mv(S, 132, 40, pop(290, 300, 6300), chip(T.keyStays, { icon: "key", tone: "soft" }));
    mv(S, 180, 92, pop(180, 58, 6800), '<div class="ex-cloud"><i></i><i></i><i></i></div>');
    mv(S, 300, 36, pop(180, 126, 8300), chip(T.unreadable, { icon: "eyeoff" }));
  }

  // 3. You decide when the AI looks
  function analysis(S) {
    mv(S, 312, 200, pop(180, 114, 0), '<div class="ex-room"></div>');
    var files = [
      { kind: "video", x: 92 },
      { kind: "voice", x: 180 },
      { kind: "photo", x: 268 },
    ];
    files.forEach(function (f, i) {
      mv(S, 60, 60, pop(f.x, 72, 300 + i * 120).concat([{ at: 2300 + i * 200 }, { at: 2550 + i * 200, o: 0 }]), '<div class="ex-locked">' + icon("lock", 20) + "</div>");
      mv(S, 70, 60, [{ at: 2300 + i * 200, x: f.x, y: 72, o: 0, s: 0.8 }, { at: 2600 + i * 200, o: 1, s: 1, ease: "back" }, { at: 9000 + i * 120 }, { at: 9400 + i * 120, o: 0, s: 0.5 }], evidenceCard(f.kind));
      mv(S, 24, 24, pop(f.x + 30, 46, 3000 + i * 350).concat([{ at: 3500 + i * 350 }, { at: 3600 + i * 350, o: 0 }]), badge("fingerprint", 24, "solid"));
      mv(S, 24, 24, pop(f.x + 30, 46, 3550 + i * 350).concat([{ at: 9000 }, { at: 9300, o: 0 }]), badge("tick", 24, "success"));
    });
    mv(S, 250, 4, [{ at: 4900, x: 180, y: 44, o: 0 }, { at: 5100, o: 0.9 }, { at: 5800, y: 100 }, { at: 6400, y: 44 }, { at: 6600, o: 0 }], '<div class="ex-scan"></div>');
    var I = ink(S);
    var seq = [
      { at: 5200, x: -1, y: -0.8 },
      { at: 5700, x: 0, y: -1 },
      { at: 6200, x: 1, y: -0.8 },
      { at: 6800, x: 0, y: 1 },
    ];
    mark(I, {
      x: 180, y: 160, size: 78, at: 4400,
      look: function (t) {
        var p = { x: 0, y: 0 };
        if (t < 4900) return p;
        seq.forEach(function (s) {
          if (t >= s.at) p = s;
        });
        return p;
      },
    });
    ripple(I, { x: 180, y: 160, r: 40, at: 6800, color: C.electric });
    wire(I, { from: [180, 196], to: [95, 262], bend: -18, at: 6900, color: C.electric, width: 2 });
    wire(I, { from: [180, 196], to: [265, 262], bend: 18, at: 7300, color: C.muted, width: 2, dashed: true });
    signal(I, { from: [180, 196], to: [95, 296], bend: -24, at: 7000, dur: 700, color: C.electric });
    signal(I, { from: [180, 196], to: [95, 336], bend: -30, at: 7400, dur: 700, color: C.electric });
    signal(I, { from: [180, 196], to: [265, 296], bend: 24, at: 7800, dur: 700, color: C.muted });
    wire(I, { from: [180, 336], to: [180, 200], at: 900, dur: 600, color: C.electric, dashed: true, width: 2.5, out: 3600 });
    mv(S, 84, 140, [{ at: 0, x: 180, y: 520, o: 0 }, { at: 500, y: 352, o: 1, ease: "out" }, { at: 4000 }, { at: 4500, y: 520, o: 0, ease: "in" }],
      mini('<div class="ex-ask"><span>' + icon("sparkle", 12, "#fff") + "</span></div>"));
    mv(S, 34, 34, [{ at: 1000, x: 180, y: 336, o: 0, s: 0.6 }, { at: 1150, o: 1, s: 1 }, { at: 1900, y: 176, ease: "io" }, { at: 3600 }, { at: 3900, o: 0, s: 0.5 }], badge("key", 34, "solid"));
    mv(S, 260, 36, pop(180, 236, 1500, 3800), chip(T.oneAnalysis, { icon: "key", tone: "soft" }));
    mv(S, 166, 36, pop(95, 262, 6700), chip(T.seen, { icon: "eye", tone: "solid" }));
    mv(S, 166, 36, pop(265, 262, 7100), chip(T.maybe, { icon: "bulb", dashed: true }));
    mv(S, 166, 40, pop(95, 304, 7600), chip(T.seen1));
    mv(S, 166, 40, pop(95, 346, 8000), chip(T.seen2));
    mv(S, 166, 40, pop(265, 304, 8400), chip(T.maybe1, { dashed: true }));
    mv(S, 300, 36, pop(180, 72, 9600), chip(T.deleted, { icon: "trash" }));
  }

  // 4. A report that shows its proof
  function report(S) {
    var STRIP = { x: 180, y: 54, w: 316, h: 56 };
    function markerX(sec) {
      return STRIP.x - STRIP.w / 2 + 8 + ((STRIP.w - 16) * sec) / 9;
    }
    function time(s) {
      return num(0, 2) + ":" + num(s, 2);
    }
    function row(t, label) {
      return '<div class="ex-rrow" dir="' + D.dir + '"><span class="ex-time" dir="ltr">' + t + "</span><span>" + esc(label) + "</span></div>";
    }
    var rowX = RTL ? 292 : 68;
    var frames = "";
    for (var i = 0; i < 7; i++) frames += '<div class="ex-frame-cell">' + stillPic(i % 2 ? 16 : 20) + "</div>";
    mv(S, STRIP.w, STRIP.h, pop(STRIP.x, STRIP.y, 0), '<div class="ex-strip">' + frames + "</div>");
    mv(S, 3, 66, [{ at: 300, x: markerX(0), y: STRIP.y, o: 0 }, { at: 400, o: 1 }, { at: 2200, x: markerX(9), ease: "linear" }, { at: 2400, o: 0 }], '<div class="ex-scan"></div>');
    var card = mv(S, 308, 176, pop(180, 214, 900), '<div class="ex-panel ex-pad"><p class="ex-h" dir="' + D.dir + '">' + esc(T.summary) + "</p></div>");
    var inner = card.querySelector(".ex-panel");
    mv(inner, 280, 40, [{ at: 2200, x: 154, y: 52, o: 0 }, { at: 2500, o: 1 }], row(time(3), T.moment1));
    mv(inner, 280, 40, [{ at: 3200, x: 154, y: 92, o: 0 }, { at: 3500, o: 1 }], row(time(6), T.moment2));
    mv(inner, 280, 40, [{ at: 8100, x: 154, y: 132, o: 0 }, { at: 8400, o: 1 }], '<div class="ex-rrow" dir="' + D.dir + '">' + badge("chat", 22, "soft") + "<span>" + esc(T.witness) + "</span></div>");
    var I = ink(S);
    wire(I, { from: [rowX, 178], to: [markerX(3), 84], bend: RTL ? -30 : 30, at: 2400, dur: 700, color: C.electric, width: 2 });
    wire(I, { from: [rowX, 218], to: [markerX(6), 84], bend: RTL ? -30 : 30, at: 3400, dur: 700, color: C.electric, width: 2 });
    ripple(I, { x: markerX(3), y: STRIP.y, r: 22, at: 3100, color: C.electric });
    ripple(I, { x: markerX(6), y: STRIP.y, r: 22, at: 4100, color: C.electric });
    ripple(I, { x: 180, y: 214, r: 120, at: 7700, color: C.success });
    [3, 6].forEach(function (s, i) {
      mv(S, 14, 14, pop(markerX(s), 84, 3000 + i * 1000), '<div class="ex-pin"></div>');
    });
    mv(S, 312, 40, pop(180, 338, 5000).concat([{ at: 7300 }, { at: 7700, x: 180, y: 260, s: 0.3, o: 0, ease: "in" }]), chip(T.question, { icon: "chat" }));
    mv(S, 312, 40, pop(180, 382, 6100).concat([{ at: 7300 }, { at: 7700, x: 180, y: 270, s: 0.3, o: 0, ease: "in" }]), chip(T.answer, { tone: "solid" }));
    mv(S, 40, 40, [{ at: 7600, x: 180, y: 214, s: 0.4, o: 0, r: 0 }, { at: 7900, s: 1, o: 1, r: 120, ease: "out" }, { at: 8400, r: 360, ease: "linear" }, { at: 8700, s: 0.85, o: 0 }], badge("refresh", 40, "solid"));
    mv(S, 312, 40, pop(180, 350, 8500), chip(T.updated, { icon: "tick", tone: "success" }));
  }

  // 5. Next steps, checked against official sources
  function plan(S) {
    var STEP_Y = [176, 214, 252];
    var endX = RTL ? 50 : 310;
    var safety = mv(S, 312, 64, pop(180, 46, 0),
      '<div class="ex-panel ex-safety" dir="' + D.dir + '">' + badge("shield", 36, "soft") + '<div class="ex-safety-text"><div class="ex-swap"></div><p class="ex-small">' + esc(T.onDevice) + "</p></div></div>");
    var swap = safety.querySelector(".ex-swap");
    mv(swap, 200, 22, [{ at: 0 }, { at: 1900 }, { at: 2100, o: 0 }], '<p class="ex-strong">' + esc(T.hurt) + "</p>");
    mv(swap, 200, 22, [{ at: 2000, o: 0 }, { at: 2300, o: 1 }], '<p class="ex-strong ex-ok">' + esc(T.safe) + "</p>");
    mv(S, 312, 158, pop(180, 210, 2400), '<div class="ex-panel ex-pad ex-pad-top"><p class="ex-h" dir="' + D.dir + '">' + esc(T.guidanceTitle) + "</p></div>");
    ["step1", "step2", "step3"].forEach(function (key, i) {
      mv(S, 300, 34, pop(174, STEP_Y[i], 2700 + i * 220), '<div class="ex-step" dir="' + D.dir + '"><span class="ex-stepnum">' + num(i + 1) + "</span><span>" + esc(T[key]) + "</span></div>");
    });
    [{ x: 95, at: 3800 }, { x: 265, at: 4100 }].forEach(function (doc) {
      mv(S, 124, 84, pop(doc.x, 352, doc.at),
        '<div class="ex-panel ex-doc"><div class="ex-doc-h" dir="' + D.dir + '">' + icon("bank", 14) + "<span>" + esc(T.official) + "</span></div>" + bar("92%") + bar("70%", "electric") + bar("84%") + "</div>");
    });
    mv(S, 34, 34, [{ at: 4600, x: 60, y: 352, o: 0 }, { at: 4800, o: 1 }, { at: 5500, x: 130, ease: "io" }, { at: 5800, o: 0 }], badge("search", 34, "surface"));
    var I = ink(S);
    wire(I, { from: [95, 310], to: [endX, STEP_Y[0]], bend: RTL ? 40 : -40, at: 5900, dur: 700, color: C.success, width: 2 });
    wire(I, { from: [265, 310], to: [endX, STEP_Y[1]], bend: RTL ? 30 : -30, at: 6600, dur: 700, color: C.success, width: 2 });
    signal(I, { from: [95, 310], to: [endX, STEP_Y[0]], bend: RTL ? 40 : -40, at: 6000, dur: 700, color: C.success });
    signal(I, { from: [265, 310], to: [endX, STEP_Y[1]], bend: RTL ? 30 : -30, at: 6700, dur: 700, color: C.success });
    mv(S, 24, 24, pop(endX, STEP_Y[0], 6600), badge("tick", 24, "success"));
    mv(S, 24, 24, pop(endX, STEP_Y[1], 7300), badge("tick", 24, "success"));
    mv(S, 24, 24, pop(endX, STEP_Y[2], 7800), badge("sparkle", 24, "soft"));
  }

  // 6. Documents and help nearby
  function act(S) {
    var LINES = [62, 86, 110, 134];
    var evX = RTL ? 318 : 42;
    var docEdge = RTL ? 300 : 60;
    ["video", "camera", "wave"].forEach(function (k, i) {
      mv(S, 34, 34, pop(evX, 70 + i * 40, i * 150), badge(k, 34, "soft"));
    });
    mv(S, 232, 160, pop(RTL ? 156 : 204, 104, 300), '<div class="ex-panel ex-pad-s"><div class="ex-doc-h ex-doc-big" dir="' + D.dir + '">' + icon("doc", 16) + "<span>" + esc(T.statement) + "</span></div></div>");
    LINES.forEach(function (y, i) {
      mv(S, 190, 8, [{ at: 800 + i * 380, x: RTL ? 160 : 200, y: y, o: 0, s: 0.6 }, { at: 1100 + i * 380, o: 1, s: 1, ease: "out" }], '<div class="ex-line" dir="' + D.dir + '">' + bar(i === 3 ? "60%" : "100%") + "</div>");
    });
    var I = ink(S);
    [0, 1, 2].forEach(function (i) {
      wire(I, { from: [evX + (RTL ? -17 : 17), 70 + i * 40], to: [docEdge + (RTL ? -50 : 50), LINES[i]], bend: RTL ? -12 : 12, at: 1000 + i * 380, dur: 500, color: C.electric, width: 1.6 });
    });
    mv(S, 96, 40, pop(RTL ? 92 : 268, 186, 2700), chip(T.pdf, { icon: "doc", tone: "solid" }));
    mv(S, 34, 34, [{ at: 3200, x: RTL ? 92 : 268, y: 186, o: 0 }, { at: 3350, o: 1 }, { at: 4000, y: 120, ease: "out" }, { at: 4300, o: 0 }], badge("share", 34, "surface"));
    mv(S, 324, 148, [{ at: 4400, x: 180, y: 480, o: 0 }, { at: 5100, y: 330, o: 1, ease: "out" }], '<div class="ex-map"><i class="ex-road-h"></i><i class="ex-road-v"></i><i class="ex-park"></i></div>');
    var I2 = ink(S);
    wire(I2, { from: [78, 352], to: [284, 318], bend: -36, at: 5800, dur: 1100, color: C.electric, width: 3.5, dashed: true });
    ripple(I2, { x: 78, y: 352, r: 16, at: 5400, color: C.electric });
    mv(S, 20, 20, pop(78, 352, 5300), '<div class="ex-pin ex-pin-l"></div>');
    mv(S, 40, 40, [{ at: 5500, x: 284, y: 230, o: 0 }, { at: 5800, y: 304, o: 1, ease: "back" }], badge("building", 40, "solid"));
    mv(S, 160, 36, pop(110, 284, 6900), chip(T.minutes.replace("{value}", num(6)), { icon: "car" }));
    mv(S, 170, 36, pop(250, 372, 7300), chip(T.police, { tone: "solid" }));
  }

  // 7. Ready the moment it happens
  function access(S) {
    var clock = new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit" }).format(new Date(2026, 0, 1, 9, 41));
    var tiles = "";
    for (var i = 0; i < 4; i++) tiles += '<span class="ex-sos">' + icon("phone", 13, "#fff") + "</span>";
    var dev = mv(S, 168, 318, pop(180, 206, 0), mini(
      '<div class="ex-lock"><p class="ex-clock">' + clock + '</p><div class="ex-widgets" dir="ltr"><div class="ex-widget"><span class="ex-recbtn"><i></i></span><span class="ex-wlabel">' + esc(T.record) + '</span></div><div class="ex-widget ex-sosgrid">' + tiles + "</div></div></div>"));
    mv(dev.querySelector(".ex-mini-screen"), 158, 308, [{ at: 3200, x: 79, y: 154, o: 0 }, { at: 3450, o: 1, ease: "out" }, { at: 5600 }, { at: 5900, o: 0 }], stillPic(46) + '<i class="ex-shutter ex-shutter-l"></i>');
    var I = ink(S);
    ripple(I, { x: 142, y: 183, r: 30, at: 2900, color: C.electric });
    ripple(I, { x: 218, y: 183, r: 30, at: 6300, color: C.danger });
    wire(I, { from: [56, 150], to: [96, 170], bend: -10, at: 1200, dur: 500, color: C.muted, width: 1.6, dashed: true });
    wire(I, { from: [304, 150], to: [264, 170], bend: 10, at: 1500, dur: 500, color: C.muted, width: 1.6, dashed: true });
    mv(S, 92, 80, pop(52, 118, 900), '<div class="ex-entry">' + badge("toggles", 40, "surface") + "<span>" + esc(T.controlCenter) + "</span></div>");
    mv(S, 92, 80, pop(308, 118, 1200), '<div class="ex-entry">' + badge("grid", 40, "surface") + "<span>" + esc(T.widgets) + "</span></div>");
    mv(S, 34, 34, [{ at: 2300, x: 160, y: 240, o: 0 }, { at: 2500, o: 0.9 }, { at: 2850, x: 142, y: 183 }, { at: 2950, s: 0.8 }, { at: 3100, s: 1, o: 0 }], '<div class="ex-tap"></div>');
    mv(S, 300, 36, pop(180, 394, 3600, 5700), chip(T.instant, { icon: "bolt", tone: "solid" }));
    mv(S, 34, 34, [{ at: 5800, x: 236, y: 240, o: 0 }, { at: 6000, o: 0.9 }, { at: 6250, x: 218, y: 183 }, { at: 6350, s: 0.8 }, { at: 6500, s: 1, o: 0 }], '<div class="ex-tap ex-tap-d"></div>');
    mv(S, 300, 36, pop(180, 394, 6600), chip(T.calling, { icon: "phone", tone: "danger" }));
  }

  // 8. Closing
  function outro(S) {
    var I = ink(S);
    mark(I, { x: 180, y: 150, size: 170, at: 100, shiftFrom: 1400 });
    mv(S, 330, 84, pop(180, 296, 900), '<p class="ex-slogan" dir="' + D.dir + '">' + esc(T.slogan).replace("\n", "<br>") + "</p>");
    mv(S, 330, 40, pop(180, 376, 1600), '<div class="ex-row-c">' + ["fingerprint", "lock", "sparkle", "bank", "phone"].map(function (n) {
      return badge(n, 34, "soft");
    }).join("") + "</div>");
  }

  var CHAPTERS = [
    { key: "evidence", duration: 11000, build: evidence },
    { key: "lock", duration: 9600, build: lock },
    { key: "analysis", duration: 10800, build: analysis },
    { key: "report", duration: 9800, build: report },
    { key: "plan", duration: 9400, build: plan },
    { key: "act", duration: 8800, build: act },
    { key: "access", duration: 8400, build: access },
    { key: "outro", duration: 5200, build: outro },
  ];

  // ---------------------------------------------------------- player

  var stage = root.querySelector(".ex-stage");
  var canvas = root.querySelector(".ex-canvas");
  var label = root.querySelector("[data-ex-label]");
  var title = root.querySelector("[data-ex-title]");
  var body = root.querySelector("[data-ex-body]");
  var playBtn = root.querySelector("[data-ex-play]");
  var segs = root.querySelectorAll("[data-ex-seg]");
  var list = root.querySelectorAll("[data-ex-go]");

  var index = 0;
  var clock = 0;
  var playing = !still.matches;
  var visible = false;
  var raf = 0;
  var last = 0;
  var advancing = false;

  function fit() {
    var k = stage.clientWidth / W;
    canvas.style.transform = "scale(" + k + ")";
  }
  if ("ResizeObserver" in window) new ResizeObserver(fit).observe(stage);
  window.addEventListener("resize", fit);

  function render() {
    items.forEach(function (it) {
      it.draw(clock);
    });
    var d = CHAPTERS[index].duration;
    segs.forEach(function (s, i) {
      s.style.setProperty("--fill", i < index ? 1 : i > index ? 0 : Math.min(1, clock / d));
    });
  }

  function load(i) {
    index = Math.max(0, Math.min(CHAPTERS.length - 1, i));
    var ch = CHAPTERS[index];
    items = [];
    canvas.textContent = "";
    ch.build(canvas);
    clock = still.matches ? ch.duration : 0;
    advancing = false;
    var c = D.text.items[ch.key];
    label.textContent = D.text.chapterLabel.replace("{current}", num(index + 1)).replace("{total}", num(CHAPTERS.length));
    title.textContent = c.title;
    body.textContent = c.body;
    list.forEach(function (b, j) {
      if (j === index) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    render();
    syncPlay();
  }

  function syncPlay() {
    var lastDone = index === CHAPTERS.length - 1 && clock >= CHAPTERS[index].duration && !playing;
    playBtn.querySelector("[data-icon-play]").hidden = playing;
    playBtn.querySelector("[data-icon-pause]").hidden = !playing;
    playBtn.setAttribute("aria-label", playing ? D.text.pause : lastDone ? D.text.replay : D.text.play);
    root.classList.toggle("is-playing", playing);
    loop();
  }

  function frame(now) {
    raf = 0;
    if (!playing || !visible || document.hidden || still.matches) return;
    var dt = last ? Math.min(64, now - last) : 16;
    last = now;
    clock += dt;
    var ch = CHAPTERS[index];
    if (clock >= ch.duration + HOLD && !advancing) {
      advancing = true;
      if (index === CHAPTERS.length - 1) {
        playing = false;
        render();
        syncPlay();
        return;
      }
      load(index + 1);
    }
    render();
    raf = requestAnimationFrame(frame);
  }
  function loop() {
    if (raf || !playing || !visible || document.hidden || still.matches) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  playBtn.addEventListener("click", function () {
    if (still.matches) return load(index + 1 < CHAPTERS.length ? index + 1 : 0);
    if (!playing && index === CHAPTERS.length - 1 && clock >= CHAPTERS[index].duration) load(0);
    playing = !playing;
    syncPlay();
  });
  root.querySelector("[data-ex-back]").addEventListener("click", function () {
    load(index - 1);
  });
  root.querySelector("[data-ex-next]").addEventListener("click", function () {
    load(index + 1);
  });
  list.forEach(function (b) {
    b.addEventListener("click", function () {
      load(Number(b.dataset.exGo));
    });
  });
  document.addEventListener("visibilitychange", loop);
  still.addEventListener("change", function () {
    playing = !still.matches;
    load(index);
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      function (en) {
        visible = en[0].isIntersecting;
        loop();
      },
      { threshold: 0.35 },
    ).observe(stage);
  } else visible = true;

  root.classList.add("is-ready");
  fit();
  load(0);

  // Review aid: ?exc=<chapter 1–8>&ext=<ms> freezes that frame.
  var q = new URLSearchParams(location.search);
  if (q.has("exc")) {
    playing = false;
    load(Number(q.get("exc")) - 1);
    clock = Number(q.get("ext") || 0);
    render();
    syncPlay();
  }
})();
