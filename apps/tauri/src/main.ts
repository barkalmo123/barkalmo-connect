import { openUrl } from "@tauri-apps/plugin-opener";
import "./style.css";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("Application root was not found");

const saved = localStorage.getItem("barkalmo-connect-offline-draft") ?? "";
root.innerHTML = `
  <main class="shell">
    <header class="brand"><span class="mark">B</span><span><b>BARKALMO</b><small>CONNECT</small></span><span class="status" id="network">Checking connection…</span></header>
    <section class="hero">
      <p class="eyebrow">ONE ACCOUNT. ONE WORLD. CONNECTED.</p>
      <h1>Your social world.<br><em>Always within reach.</em></h1>
      <p class="intro">Barkalmo Connect opens from this device, even when you're offline. Your saved draft stays on this device until you choose to use the online platform.</p>
      <button id="open-online" class="primary">Open Barkalmo Connect online <span>↗</span></button>
    </section>
    <section class="offline">
      <div><p class="eyebrow">LOCAL WORKSPACE</p><h2>Offline draft</h2><p class="muted">Write and keep a draft on this device. Online publishing and synchronisation require an internet connection.</p></div>
      <textarea id="draft" placeholder="Write a post draft to keep on this device…"></textarea>
      <div class="save-row"><span id="save-state">Stored locally on this device</span><button id="clear-draft" class="secondary">Clear draft</button></div>
    </section>
    <footer>© Barkalmo Digital Platform · Your local draft is not uploaded automatically.</footer>
  </main>
`;

const network = document.querySelector<HTMLElement>("#network")!;
const draft = document.querySelector<HTMLTextAreaElement>("#draft")!;
const saveState = document.querySelector<HTMLElement>("#save-state")!;
draft.value = saved;

function updateNetwork() {
  network.textContent = navigator.onLine ? "● Online" : "● Offline mode";
  network.classList.toggle("offline-status", !navigator.onLine);
}
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);
updateNetwork();

draft.addEventListener("input", () => {
  localStorage.setItem("barkalmo-connect-offline-draft", draft.value);
  saveState.textContent = "Saved on this device";
});

document.querySelector("#clear-draft")?.addEventListener("click", () => {
  draft.value = "";
  localStorage.removeItem("barkalmo-connect-offline-draft");
  saveState.textContent = "Draft cleared from this device";
});

document.querySelector("#open-online")?.addEventListener("click", async () => {
  if (!navigator.onLine) {
    saveState.textContent = "Connect to the internet to open the online platform.";
    return;
  }
  await openUrl("https://barkalmo-connect.onrender.com/community");
});
