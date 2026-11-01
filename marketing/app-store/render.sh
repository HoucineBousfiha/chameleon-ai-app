#!/bin/sh
# Renders src/index.html (one 7236 × 2622 panorama) with headless Chrome and
# slices it into the six App Store screenshots (1206 × 2622, iPhone 6.3").
set -e
cd "$(dirname "$0")"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
mkdir -p build en
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --allow-file-access-from-files --virtual-time-budget=8000 \
  --window-size=7236,2622 --screenshot="$PWD/build/panorama.png" "file://$PWD/src/index.html" 2>/dev/null
python3 - <<'EOF'
from PIL import Image
names = ["01-guide", "02-capture", "03-report", "04-next-steps", "05-documents-help", "06-privacy"]
pano = Image.open("build/panorama.png").convert("RGB")
assert pano.size == (7236, 2622), pano.size
for i, name in enumerate(names):
    pano.crop((i * 1206, 0, (i + 1) * 1206, 2622)).save(f"en/{name}.png", optimize=True)
pano.resize((7236 // 4, 2622 // 4), Image.LANCZOS).save("build/overview.png")
print("ok")
EOF
