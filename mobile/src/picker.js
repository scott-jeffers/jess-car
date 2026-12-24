// The "choose your reader" sheet. Uses the site's own dialog and button styles.
export function readerPicker() {
  const d = document.createElement("dialog");
  d.className = "reader-picker";
  d.setAttribute("aria-label", "Choose your reader");
  d.innerHTML = `<div class="obd-sheet"><div class="grab"></div><h2>Choose your reader</h2>
    <p class="small muted" role="status">Looking for readers nearby…</p><ul class="list"></ul>
    <button type="button" class="btn-s">Cancel</button></div>`;
  document.body.append(d);
  const list = d.querySelector("ul"), status = d.querySelector("[role=status]"), seen = new Map();
  let done;
  const result = new Promise((ok) => { done = ok; });
  d.querySelector(".btn-s").addEventListener("click", () => done(null));
  d.addEventListener("cancel", (e) => { e.preventDefault(); done(null); });
  const slow = setTimeout(() => {
    if (!seen.size) status.textContent = "No reader found yet. Check that it's plugged in, the key is ON, and no other app is connected to it.";
  }, 8000);
  d.showModal();
  return {
    result,
    add(r) {
      if (seen.has(r.id)) { seen.get(r.id).textContent = r.name; return; }
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button"; b.className = "reader-row"; b.textContent = r.name;
      b.addEventListener("click", () => done(r));
      li.append(b); list.append(li); seen.set(r.id, b);
      status.textContent = "Tap your reader to connect.";
    },
    close() { clearTimeout(slow); if (d.open) d.close(); d.remove(); },
  };
}
