const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const defaultConfigPath = path.join(projectRoot, "config.json");
const fallbackConfigPath = path.join(projectRoot, "config.example.json");

function usage() {
  console.log(`Usage:
  node scripts/patch-codex-asar.js --source <app.asar> --output <app.asar> [--config <config.json>]

Example:
  node scripts/patch-codex-asar.js --source build/app.asar.original --output build/app.asar.modified`);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
      continue;
    }
    if (!arg.startsWith("--")) throw new Error(`Unexpected argument: ${arg}`);
    const key = arg.slice(2);
    const value = argv[++i];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${key}`);
    args[key] = value;
  }
  return args;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function clamp01(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0, number));
}

function numberValue(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function cssRgba(rgb, opacity) {
  return `rgba(${rgb}, ${opacity})`;
}

function cssUrl(value) {
  return JSON.stringify(`./${value}`);
}

function readHeader(buffer) {
  const headerSize = buffer.readUInt32LE(12);
  const headerEnd = 16 + headerSize;
  const dataStart = 16 + Math.ceil(headerSize / 4) * 4;
  const header = JSON.parse(buffer.slice(16, headerEnd).toString("utf8"));
  return { header, headerSize, dataStart };
}

function walk(node, filePath, visitor) {
  if (node.files) {
    for (const [name, child] of Object.entries(node.files)) {
      walk(child, filePath ? `${filePath}/${name}` : name, visitor);
    }
    return;
  }
  visitor(node, filePath);
}

function getNode(root, filePath, createDirs = false) {
  const parts = filePath.split("/");
  let node = root;
  for (const part of parts.slice(0, -1)) {
    if (!node.files[part]) {
      if (!createDirs) return undefined;
      node.files[part] = { files: {} };
    }
    node = node.files[part];
  }
  return { parent: node, name: parts[parts.length - 1], node: node.files[parts[parts.length - 1]] };
}

function cloneHeader(header) {
  return JSON.parse(JSON.stringify(header));
}

function align4(value) {
  return Math.ceil(value / 4) * 4;
}

function makeHeaderBuffer(header) {
  const headerJson = Buffer.from(JSON.stringify(header), "utf8");
  const alignedHeaderSize = align4(headerJson.length);
  const sizeBuf = Buffer.alloc(16);
  sizeBuf.writeUInt32LE(4, 0);
  sizeBuf.writeUInt32LE(alignedHeaderSize + 8, 4);
  sizeBuf.writeUInt32LE(alignedHeaderSize + 4, 8);
  sizeBuf.writeUInt32LE(headerJson.length, 12);
  const padding = Buffer.alloc(alignedHeaderSize - headerJson.length);
  return Buffer.concat([sizeBuf, headerJson, padding]);
}

function stripOldPatch(css) {
  const start = css.indexOf("/* codex-custom-background:");
  if (start === -1) return css;
  return css.slice(0, start).trimEnd() + "\n";
}

function findMainCss(files) {
  const cssFiles = files
    .filter((file) => file.filePath.startsWith("webview/assets/") && file.filePath.endsWith(".css"))
    .filter((file) => !file.node.unpacked)
    .sort((a, b) => b.node.size - a.node.size);
  const appCss = cssFiles.find((file) => /^webview\/assets\/app-[^/]+\.css$/.test(file.filePath));
  return appCss ?? cssFiles[0];
}

function buildCss(config, assetName) {
  const overlay = config.overlay ?? {};
  const surfaces = config.surfaces ?? {};
  const left = clamp01(overlay.leftOpacity, 0.74);
  const center = clamp01(overlay.centerOpacity, 0.54);
  const right = clamp01(overlay.rightOpacity, 0.64);
  const top = clamp01(overlay.topOpacity, 0.46);
  const bottom = clamp01(overlay.bottomOpacity, 0.54);
  const sidebar = clamp01(surfaces.sidebarOpacity, 0.66);
  const input = clamp01(surfaces.inputOpacity, 0.82);
  const titlebar = clamp01(surfaces.titlebarOpacity, 0.18);
  const dropdown = clamp01(surfaces.dropdownOpacity, 0.9);
  const border = clamp01(surfaces.borderOpacity, 0.12);
  const saturation = numberValue(config.backgroundSaturation, 0.82);
  const contrast = numberValue(config.backgroundContrast, 0.96);
  const brightness = numberValue(config.backgroundBrightness, 0.9);
  const position = config.backgroundPosition ?? "center";
  const size = config.backgroundSize ?? "cover";

  return `/* codex-custom-background:generated */
[data-codex-window-type=electron],
html[data-codex-window-type=electron] body,
body[data-codex-window-type=electron],
html[data-codex-window-type=electron] #root,
body[data-codex-window-type=electron] #root {
  background: transparent !important;
  background-color: transparent !important;
}

html[data-codex-window-type=electron] body::before,
body[data-codex-window-type=electron]::before,
[data-codex-window-type=electron] body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    linear-gradient(90deg, ${cssRgba("8, 9, 12", left)} 0%, ${cssRgba("8, 9, 12", center)} 36%, ${cssRgba("8, 9, 12", right)} 100%),
    linear-gradient(${cssRgba("7, 8, 11", top)}, ${cssRgba("7, 8, 11", bottom)}),
    url(${cssUrl(assetName)}) ${position} / ${size} no-repeat;
  filter: saturate(${saturation}) contrast(${contrast}) brightness(${brightness});
  opacity: 1;
}

html[data-codex-window-type=electron] body > *,
body[data-codex-window-type=electron] > * {
  position: relative;
  z-index: 1;
}

html[data-codex-window-type=electron],
body[data-codex-window-type=electron],
[data-codex-window-type=electron] {
  --color-token-bg-primary: transparent !important;
  --color-token-bg-secondary: transparent !important;
  --color-token-bg-tertiary: rgba(255, 255, 255, 0.075) !important;
  --color-token-side-bar-background: ${cssRgba("9, 10, 14", sidebar)} !important;
  --color-token-main-surface-primary: transparent !important;
  --color-token-input-background: ${cssRgba("10, 11, 15", input)} !important;
  --color-token-dropdown-background: ${cssRgba("14, 15, 20", dropdown)} !important;
  --color-token-border: ${cssRgba("255, 255, 255", Math.max(0.1, border))} !important;
  --color-token-border-default: ${cssRgba("255, 255, 255", Math.max(0.1, border))} !important;
  --color-token-border-heavy: ${cssRgba("255, 255, 255", Math.max(0.16, border))} !important;
  --color-token-list-hover-background: rgba(255, 255, 255, 0.08) !important;
  --color-background-surface: transparent !important;
  --color-background-surface-under: transparent !important;
  --color-background-elevated-primary: rgba(14, 15, 20, 0.88) !important;
  --color-background-elevated-primary-opaque: rgba(14, 15, 20, 0.94) !important;
  --codex-titlebar-tint: ${cssRgba("8, 9, 12", titlebar)} !important;
}

[data-codex-window-type=electron] [class*="bg-token-bg-primary"],
[data-codex-window-type=electron] [class*="bg-token-bg-secondary"],
[data-codex-window-type=electron] [class*="bg-token-main-surface-primary"] {
  background-color: transparent !important;
}

[data-codex-window-type=electron] [class*="bg-token-side-bar-background"] {
  background-color: ${cssRgba("9, 10, 14", sidebar)} !important;
}

[data-codex-window-type=electron] textarea,
[data-codex-window-type=electron] [contenteditable="true"] {
  background: transparent !important;
  background-color: transparent !important;
}

[data-codex-window-type=electron] [class*="bg-token-input-background"],
[data-codex-window-type=electron] ._multilineSurface_g1iow_2 {
  background-color: ${cssRgba("10, 11, 15", input)} !important;
  border-color: ${cssRgba("255, 255, 255", border)} !important;
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.30) !important;
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}

[data-codex-window-type=electron] ._footer_g1iow_2 {
  background: transparent !important;
  box-shadow: none !important;
}

[data-codex-window-type=electron] .app-header-tint,
[data-codex-window-type=electron] .app-header-tint[data-app-shell-header-edge-scroll=true] {
  background: ${cssRgba("8, 9, 12", titlebar)} !important;
  background-color: ${cssRgba("8, 9, 12", titlebar)} !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}

[data-codex-window-type=electron] .app-shell-main-content-viewport {
  background: transparent !important;
}

[data-codex-window-type=electron] [cmdk-root],
[data-codex-window-type=electron] [data-cmdk-root] {
  border-color: ${cssRgba("255, 255, 255", border)} !important;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.34) !important;
}
`;
}

function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    usage();
    return;
  }

  const sourceAsar = args.source ? path.resolve(args.source) : null;
  const outputAsar = args.output ? path.resolve(args.output) : null;
  const configPath = path.resolve(args.config ?? (fs.existsSync(defaultConfigPath) ? defaultConfigPath : fallbackConfigPath));

  if (!sourceAsar || !outputAsar) {
    usage();
    throw new Error("--source and --output are required");
  }
  if (!fs.existsSync(sourceAsar)) throw new Error(`Source app.asar not found: ${sourceAsar}`);
  if (!fs.existsSync(configPath)) throw new Error(`Config not found: ${configPath}`);

  const config = readJson(configPath);
  const backgroundPath = path.resolve(projectRoot, config.backgroundImage ?? "assets/background.png");
  if (!fs.existsSync(backgroundPath)) {
    throw new Error(`Background image not found: ${backgroundPath}. Put your image there or edit ${configPath}.`);
  }

  const assetName = config.backgroundAssetName ?? `custom-codex-background${path.extname(backgroundPath) || ".png"}`;
  const assetPath = `webview/assets/${assetName}`;
  const original = fs.readFileSync(sourceAsar);
  const { header, dataStart } = readHeader(original);
  const nextHeader = cloneHeader(header);

  const files = [];
  walk(nextHeader, "", (node, filePath) => {
    if (node.unpacked) return;
    files.push({ node, filePath });
  });

  const cssFile = findMainCss(files);
  if (!cssFile) throw new Error("Could not find the main Codex CSS file in app.asar.");
  const cssStart = dataStart + Number(cssFile.node.offset);
  const css = original.slice(cssStart, cssStart + cssFile.node.size).toString("utf8");
  const nextCss = `${stripOldPatch(css)}\n${buildCss(config, assetName)}`;

  const image = fs.readFileSync(backgroundPath);
  const assetEntry = getNode(nextHeader, assetPath, true);
  if (!assetEntry.node) {
    assetEntry.parent.files[assetEntry.name] = { size: image.length, offset: "0" };
    files.push({ node: assetEntry.parent.files[assetEntry.name], filePath: assetPath });
  }

  const buffersByPath = new Map();
  buffersByPath.set(cssFile.filePath, Buffer.from(nextCss, "utf8"));
  buffersByPath.set(assetPath, image);

  let cursor = 0;
  const chunks = [];
  for (const file of files) {
    let content = buffersByPath.get(file.filePath);
    if (!content) {
      const start = dataStart + Number(file.node.offset);
      content = original.slice(start, start + file.node.size);
    }
    file.node.size = content.length;
    file.node.offset = String(cursor);
    chunks.push(content);
    cursor += content.length;
  }

  fs.mkdirSync(path.dirname(outputAsar), { recursive: true });
  fs.writeFileSync(outputAsar, Buffer.concat([makeHeaderBuffer(nextHeader), ...chunks]));

  const written = fs.readFileSync(outputAsar);
  const { header: verifyHeader, dataStart: verifyDataStart } = readHeader(written);
  const verifyCssNode = getNode(verifyHeader, cssFile.filePath).node;
  const verifyImageNode = getNode(verifyHeader, assetPath).node;
  const verifyCss = written
    .slice(verifyDataStart + Number(verifyCssNode.offset), verifyDataStart + Number(verifyCssNode.offset) + verifyCssNode.size)
    .toString("utf8");
  if (!verifyCss.includes("/* codex-custom-background:generated */")) throw new Error("Patched CSS marker missing after repack.");
  if (verifyImageNode.size !== image.length) throw new Error("Background image size mismatch after repack.");

  console.log(JSON.stringify({
    source: sourceAsar,
    output: outputAsar,
    config: configPath,
    cssPath: cssFile.filePath,
    assetPath,
    originalBytes: original.length,
    modifiedBytes: written.length,
    imageBytes: image.length
  }, null, 2));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
