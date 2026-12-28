// Terms of use: the first screen, shown until the person taps "I agree".
//
// The wording lives in index.html (#terms), so it can be read without running any code. Its version
// is <html data-terms="...">: change that whenever the wording changes and everyone is asked again.
// A small script in <head> adds .terms-open before the first paint, so the app never flashes up
// behind the terms. The agreement is kept on this device only.
const KEY = "jc:terms";
const root = document.documentElement;
const page = document.getElementById("terms");
const heading = page.querySelector("h1");
const agreeBtn = document.getElementById("terms-agree");
const backBtn = document.getElementById("terms-back");

let agreed = false; // also covers browsers that refuse localStorage: they are asked on each visit
try { agreed = JSON.parse(localStorage.getItem(KEY))?.v === root.dataset.terms; } catch { /* ask */ }

let waiting = [];
let backTo = null;

// Runs fn now, or once the terms are agreed to.
export function whenAgreed(fn) { agreed ? fn() : waiting.push(fn); }

// Read the terms again later (from Garage, About).
export function openTerms() {
  backTo = { y: scrollY, focus: document.activeElement };
  root.classList.add("terms-open", "terms-reread");
  scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

agreeBtn.addEventListener("click", () => {
  agreed = true;
  try { localStorage.setItem(KEY, JSON.stringify({ v: root.dataset.terms, at: new Date().toISOString() })); } catch { /* asked again next visit */ }
  root.classList.remove("terms-open");
  scrollTo(0, 0);
  const run = waiting;
  waiting = [];
  run.forEach((fn) => fn());
});

backBtn.addEventListener("click", () => {
  root.classList.remove("terms-open", "terms-reread");
  scrollTo(0, backTo?.y ?? 0);
  backTo?.focus?.focus({ preventScroll: true });
});

root.classList.toggle("terms-open", !agreed);
