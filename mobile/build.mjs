// Copies the website into www/ and adds the iPhone-only Bluetooth layer. The site itself is not changed.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const here = new URL("./", import.meta.url), site = new URL("../", here), www = new URL("www/", here);
await rm(www, { recursive: true, force: true });
await mkdir(www);
for (const d of ["css", "js", "fonts", "icons", "data", "vendor", "manifest.webmanifest"]) await cp(new URL(d, site), new URL(d, www), { recursive: true });
await build({ entryPoints: [new URL("src/native.js", here).pathname], outfile: new URL("native.js", www).pathname, bundle: true, minify: true, format: "iife", target: "safari16" });
await cp(new URL("src/native.css", here), new URL("native.css", www));

// The app fills the screen like the Home Screen version, so drop the layout made for Safari's toolbar.
const css = new URL("css/app.css", www), sheet = await readFile(css, "utf8");
if (!sheet.includes("(display-mode: browser)")) throw new Error("app.css: Safari-tab layout rule not found");
await writeFile(css, sheet.replaceAll("(display-mode: browser)", "(max-width: 0px)"));

const html = await readFile(new URL("index.html", site), "utf8");
const out = html.replace("</head>", `  <link rel="stylesheet" href="native.css">\n  <script src="native.js"></script>\n</head>`);
if (out === html) throw new Error("index.html has no </head>");
await writeFile(new URL("index.html", www), out);
console.log("Built www/");
