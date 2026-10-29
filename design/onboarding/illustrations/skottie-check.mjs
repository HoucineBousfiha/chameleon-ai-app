// Renders Lottie frames with Skia's Skottie (CanvasKit, the renderer the app
// uses) and checks that the first and last frames of `loop` match.
//
//   node design/onboarding/illustrations/skottie-check.mjs <file.json> [outDir frame...]
import { createRequire } from "module";
import fs from "fs";
import path from "path";

const require = createRequire(import.meta.url);
const root = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../../../node_modules/canvaskit-wasm/bin/full/",
) + "/";
const CK = await require(root + "canvaskit.js")({ locateFile: (f) => root + f });

const [file, outDir, ...frames] = process.argv.slice(2);
const json = fs.readFileSync(file, "utf8");
const anim = CK.MakeManagedAnimation(json);
if (!anim) {
  console.error("Skottie could not load", file);
  process.exit(1);
}
const { w, h } = JSON.parse(json);
const canvasColor = file.includes("dark") ? "#0A1228" : "#EDF1F5";
const surface = CK.MakeSurface(w, h);
const canvas = surface.getCanvas();

function draw(frame, bg) {
  canvas.clear(bg);
  anim.seekFrame(frame);
  anim.render(canvas, CK.LTRBRect(0, 0, w, h));
  surface.flush();
  return surface.makeImageSnapshot();
}

function pixels(frame) {
  const img = draw(frame, CK.TRANSPARENT);
  const px = img.readPixels(0, 0, {
    width: w, height: h, colorType: CK.ColorType.RGBA_8888,
    alphaType: CK.AlphaType.Unpremul, colorSpace: CK.ColorSpace.SRGB,
  });
  img.delete();
  return px;
}

const total = anim.duration() * anim.fps();
const loop = anim.getMarkers().find((m) => m.name === "loop");
const start = Math.round(loop.t0 * total);
const a = pixels(start);
const b = pixels(total - 0.001);
let max = 0, off = 0;
const box = [w, h, 0, 0];
for (let i = 0; i < a.length; i++) {
  const d = Math.abs(a[i] - b[i]);
  max = Math.max(max, d);
  if (d > 16) {
    off++;
    const p = i >> 2, x = p % w, y = Math.floor(p / w);
    box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
  }
}
console.log(`${path.basename(file)}: loop ${start}-${total}, seam max channel diff ${max}` +
  (off ? `, ${off} channels > 16 in [${box}]` : ""));

if (outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of frames) {
    const img = draw(Number(f), CK.parseColorString(canvasColor));
    const out = path.join(outDir, `${path.basename(file, ".json")}-f${f}.png`);
    fs.writeFileSync(out, img.encodeToBytes());
    img.delete();
    console.log(out);
  }
}
// Constant-speed orbits move a hair between the last frame and the wrap: allow antialiasing noise.
process.exit(max <= 8 ? 0 : 1);
