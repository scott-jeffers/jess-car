// Hidden screen debug panel, for checking the header and bottom tab bar on a real iPhone.
//
// Open it by tapping the "Jess Car" logo in the header five times (works in Safari and in the
// Home Screen app, which always opens at the start URL), or with ?debug=screen in Safari.
// It stays on until closed, and can be shrunk to a small pill so the app stays usable while it
// keeps recording. Shows the safe-area insets, every viewport height iOS reports and where the
// tab bar sits; draws a red line at the layout viewport's bottom and a cyan box round the tab
// bar. It keeps the largest tab bar gap seen and the events around it, so a gap that only shows
// up after scrolling, typing or reopening the app is still caught. Ported from yugeweather.

const KEY = "jc-debug-screen";

const isOn = () => {
  try {
    if (new URLSearchParams(location.search).get("debug") === "screen") localStorage.setItem(KEY, "1");
    return localStorage.getItem(KEY) === "1";
  } catch { return false; }
};
const setOn = (on) => {
  try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch { /* private mode */ }
  on ? start() : stop();
};

const px = (n) => (n == null || Number.isNaN(n) ? "—" : String(Math.round(n * 10) / 10));
const signed = (g) => (g == null ? "—" : `${g > 0 ? "+" : ""}${g}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function probe(css, read) {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;" + css;
  document.body.appendChild(d);
  const v = read(d);
  d.remove();
  return v;
}
const insets = () => probe(
  "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)",
  (d) => { const s = getComputedStyle(d); return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat); });
const unit = (u) => probe(`height:${u}`, (d) => d.getBoundingClientRect().height);

function measure() {
  const [it, ir, ib, il] = insets();
  const vv = window.visualViewport;
  const navEl = document.querySelector(".tabbar");
  const nav = navEl ? navEl.getBoundingClientRect() : null;
  const shown = nav && nav.height > 0 && getComputedStyle(navEl).position === "fixed";
  const top = document.querySelector(".top")?.getBoundingClientRect();
  const layoutBottom = document.documentElement.clientHeight;
  const standalone = matchMedia("(display-mode: standalone)").matches;
  const rows = [
    ["installed app", `${standalone || navigator.standalone === true ? "yes" : "no"} (navigator.standalone ${String(navigator.standalone)}, display-mode ${standalone ? "standalone" : "browser"})`],
    ["safe-area top / bottom", `${px(it)} / ${px(ib)}`],
    ["safe-area left / right", `${px(il)} / ${px(ir)}`],
    ["screen w × h", `${screen.width} × ${screen.height}`],
    ["innerWidth × innerHeight", `${innerWidth} × ${innerHeight}`],
    ["html clientHeight", `${layoutBottom}`],
    ["visualViewport h / top", vv ? `${px(vv.height)} / ${px(vv.offsetTop)}` : "—"],
    ["100vh / dvh / svh / lvh", ["100vh", "100dvh", "100svh", "100lvh"].map((u) => px(unit(u))).join(" / ")],
    ["header top → bottom", top ? `${px(top.top)} → ${px(top.bottom)} (h ${px(top.height)})` : "—"],
    ["tab bar top → bottom", shown ? `${px(nav.top)} → ${px(nav.bottom)} (h ${px(nav.height)})` : "not shown"],
    ["tab bar padding-bottom", navEl ? px(parseFloat(getComputedStyle(navEl).paddingBottom)) : "—"],
    ["tab bar fix (moved down)", navEl?.dataset.lift || "0"],
    ["gap under tab bar", shown ? `${px(innerHeight - nav.bottom)} (vs innerHeight), ${px(screen.height - nav.bottom)} (vs screen)` : "—"],
    ["scrollY / body scrollTop", `${px(scrollY)} / ${px(document.body.scrollTop)}`],
    ["body classes", document.body.className || "(none)"],
    ["DPR", String(devicePixelRatio)],
    ["iOS (from UA)", /OS (\d+[_\d]*) like Mac/.exec(navigator.userAgent)?.[1]?.replace(/_/g, ".") ?? "not iOS"],
  ];
  const gap = shown ? Math.round((innerHeight - nav.bottom) * 10) / 10 : null;
  const brief = `inner ${innerHeight}, vv ${vv ? `${px(vv.height)}@${px(vv.offsetTop)}` : "—"}, bar ${shown ? `${px(nav.top)}→${px(nav.bottom)}` : "—"}, scroll ${px(scrollY + document.body.scrollTop)}`;
  return { rows, nav: shown ? nav : null, layoutBottom, gap, brief };
}

let root = null, raf = 0, poll = 0, timers = [], small = false, worst = null, log = [], lastGap = null, last = null, copied = false;
const EVENTS = [[window, "resize"], [window, "scroll"], [window, "orientationchange"], [window, "pageshow"], [window, "focusout"],
  [document, "visibilitychange"], [document.body, "scroll"], [window.visualViewport, "resize"], [window.visualViewport, "scroll"]];
const handlers = new Map();

function update(why) {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const r = measure();
    const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
    const entry = { at, why, gap: r.gap, brief: r.brief };
    if (r.gap != null && Math.abs(r.gap) >= 1 && (!worst || Math.abs(r.gap) > Math.abs(worst.gap ?? 0))) worst = entry;
    // Log real events; scrolls and the timer only when the gap changed.
    if ((why !== "scroll" && why !== "tick") || r.gap !== lastGap) log = [entry, ...log].slice(0, 10);
    lastGap = r.gap;
    last = r;
    render();
  });
}

const worstText = () => (worst ? `${signed(worst.gap)} at ${worst.at} after ${worst.why} (${worst.brief})` : "none yet");
const asText = () => [...last.rows.map(([k, v]) => `${k}: ${v}`), `worst gap: ${worstText()}`, "recent:",
  ...log.map((e) => `  ${e.at} ${e.why}: gap ${signed(e.gap)} (${e.brief})`)].join("\n");

const BTN = "min-height:36px;padding:0 12px;border:0;border-radius:8px;background:rgba(255,255,255,.15);color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer";
const BOX = "position:absolute;top:calc(env(safe-area-inset-top) + 8px);pointer-events:auto;background:rgba(0,0,0,.85);color:#fff;border:1px solid rgba(255,255,255,.2);box-shadow:0 10px 30px rgba(0,0,0,.5);font:12px/1.35 ui-monospace,Menlo,monospace";

function render() {
  if (!root || !last) return;
  const r = last;
  const line = `<div style="position:absolute;left:0;right:0;height:0;border-top:2px solid #ef4444;top:${r.layoutBottom - 1}px"></div>`;
  const box = r.nav ? `<div style="position:absolute;border:2px dashed #67e8f9;top:${r.nav.top}px;left:${r.nav.left}px;width:${r.nav.width}px;height:${r.nav.height}px;box-sizing:border-box"></div>` : "";
  const panel = small
    ? `<button data-a="grow" style="${BOX};right:8px;min-height:36px;padding:0 12px;border-radius:999px;cursor:pointer">gap ${signed(r.gap)} · worst ${signed(worst?.gap ?? null)}</button>`
    : `<div style="${BOX};left:8px;right:8px;max-height:70dvh;overflow-y:auto;border-radius:12px;padding:10px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;font-family:system-ui,sans-serif">
          <strong style="font-size:13px">Screen debug</strong>
          <div style="display:flex;gap:6px"><button data-a="copy" style="${BTN}">${copied ? "Copied" : "Copy"}</button><button data-a="shrink" style="${BTN}">Shrink</button><button data-a="close" style="${BTN}">Close</button></div>
        </div>
        <dl style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 8px;margin:0">
          ${r.rows.map(([k, v]) => `<dt style="color:rgba(255,255,255,.6)">${esc(k)}</dt><dd style="margin:0;overflow-wrap:anywhere">${esc(v)}</dd>`).join("")}
          <dt style="color:#fcd34d">worst gap</dt><dd style="margin:0;color:#fde68a;overflow-wrap:anywhere">${esc(worstText())}</dd>
        </dl>
        <p style="margin:6px 0 2px;color:rgba(255,255,255,.6)">recent</p>
        <ul style="margin:0;padding:0;list-style:none">${log.map((e) => `<li style="overflow-wrap:anywhere">${esc(e.at)} ${esc(e.why)}: gap ${signed(e.gap)} <span style="color:rgba(255,255,255,.6)">(${esc(e.brief)})</span></li>`).join("")}</ul>
        <p style="margin:6px 0 0;font:12px system-ui,sans-serif;color:rgba(255,255,255,.6)">Red line: bottom of the layout viewport. Cyan box: the tab bar. Gap: how far the bar sits above the bottom (+) or below it (−). Shrink keeps recording while you use the app.</p>
      </div>`;
  root.innerHTML = line + box + panel;
}

function start() {
  if (root) return;
  root = document.createElement("div");
  root.id = "screen-debug";
  root.style.cssText = "position:fixed;inset:0;z-index:1000;pointer-events:none;color-scheme:dark";
  root.addEventListener("click", (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "close") setOn(false);
    else if (a === "shrink") { small = true; render(); }
    else if (a === "grow") { small = false; render(); }
    else if (a === "copy" && last) navigator.clipboard?.writeText(asText()).then(() => { copied = true; render(); setTimeout(() => { copied = false; render(); }, 1500); }, () => {});
  });
  document.body.appendChild(root);
  EVENTS.forEach(([t, type]) => { if (!t) return; const fn = () => update(type); handlers.set(t.constructor.name + type, [t, type, fn]); t.addEventListener(type, fn, { passive: true }); });
  // Fonts and late layout land after first paint; re-measure a few times early on.
  timers = [300, 1000, 2500].map((ms) => setTimeout(() => update("settle"), ms));
  // Catch slow drifts that fire no event.
  poll = setInterval(() => update("tick"), 2000);
  update("open");
}

function stop() {
  if (!root) return;
  cancelAnimationFrame(raf);
  timers.forEach(clearTimeout);
  clearInterval(poll);
  handlers.forEach(([t, type, fn]) => t.removeEventListener(type, fn));
  handlers.clear();
  root.remove();
  root = null; small = false; worst = null; log = []; lastGap = null; last = null;
}

// Five quick taps on the logo/title toggle the panel.
let taps = 0, tapAt = 0;
document.getElementById("title")?.addEventListener("click", () => {
  const now = Date.now();
  taps = now - tapAt < 800 ? taps + 1 : 1;
  tapAt = now;
  if (taps >= 5) { taps = 0; setOn(!root); }
});

if (isOn()) start();
