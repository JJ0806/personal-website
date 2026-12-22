// Optional regeneration from the repository root after changing the h1 text or font.
// python -m pip install "fonttools[woff]"
// npm install --no-save --package-lock=false opentype.js@2.0.2
// node tools/greeting.cjs
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const opentype = require("opentype.js");

// Decode the site's WOFF2 and freeze the same weight used by h1.
const bytes = execFileSync(process.env.PYTHON || "python", ["-c", `
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
import sys
font = TTFont("static/assets/inter-latin.woff2")
instantiateVariableFont(font, {"wght": 700}, inplace=True)
font.flavor = None
font.save(sys.stdout.buffer)
`]);
const font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const file = "templates/home.html";
const template = fs.readFileSync(file, "utf8");
const title = template.match(/<span class="greeting-text">([^<]+)<\/span>/)[1];
let order = 0;
function wordSvg(word) {
  let paths = "";
  // Use 100 units per em and match the heading's -0.02em tracking.
  let i = 0;
  const advance = font.forEachGlyph(word, 0, 96, 100, {}, (glyph, x) => {
    if (!glyph.index) throw Error("Missing glyph in " + word);
    const path = glyph.getPath(x - 2 * i++, 96, 100);
    paths += `<path style="--i:${order++}" d="${path.toPathData({decimalPlaces: 2, flipY: false})}"/>`;
  });
  const width = +(advance - 2 * i).toFixed(2);
  return `<svg viewBox="0 0 ${width} 120" width="${(width/100).toFixed(4)}em" height="1.2em">${paths}</svg>`;
}
const words = title.split(" ").map(wordSvg);
const face = words.pop();
const artwork = [...words.slice(0,-1), `<span>${words.at(-1)} ${face}</span>`].join(" ");
fs.writeFileSync(file, template.replace(/<!-- letters -->.*?<!-- end letters -->/s,
  `<!-- letters -->${artwork}<!-- end letters -->`));
