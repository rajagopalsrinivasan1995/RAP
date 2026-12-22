const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const draftroomDependencies = [
  "pdf-lib/dist/pdf-lib.min.js",
  "pdf-lib/LICENSE.md",
  "pdfjs-dist/build/pdf.min.mjs",
  "pdfjs-dist/build/pdf.worker.min.mjs",
  "pdfjs-dist/cmaps",
  "pdfjs-dist/standard_fonts",
  "pdfjs-dist/LICENSE"
];

function packageSite(target = "_site") {
  if (target !== "_site" && target !== "mobile/www") throw new Error("Unknown build target");
  const dependencies = path.join(root, "node_modules");
  if (draftroomDependencies.some(asset => !fs.existsSync(path.join(dependencies, asset)))) {
    throw new Error("Install the RAP dependencies with npm ci --omit=optional before packaging.");
  }
  const output = path.join(root, target);
  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(path.join(output, "assets"), { recursive: true });
  for (const file of [
    "index.html", "styles.css", "login.css", "bbs.css", "app.js", "domain.js", "config.js", "install-app.js",
    "manifest.webmanifest", "assets/rap-192.png", "assets/rap-512.png", "assets/rap-maskable-512.png",
    "assets/login-engineer.jpg", "README.md", ".nojekyll"
  ]) {
    fs.copyFileSync(path.join(root, file), path.join(output, file));
  }
  fs.cpSync(path.join(root, "rebar-takeoff"), path.join(output, "rebar-takeoff"), { recursive: true });
  const draftroom = path.join(output, "draftroom");
  fs.cpSync(path.join(root, "draftroom"), draftroom, { recursive: true });
  for (const asset of draftroomDependencies) {
    fs.cpSync(path.join(dependencies, asset), path.join(draftroom, "vendor", asset), { recursive: true });
  }
  return output;
}

if (require.main === module) {
  packageSite();
  console.log("Prepared GitHub Pages static site in _site/.");
}
module.exports = { packageSite, draftroomDependencies };
