import { openUrl } from "@tauri-apps/plugin-opener";
import "./style.css";

const DB_NAME = "barkalmo-connect-device";
const STORE = "local-drafts";

function showStartupError(message: string) {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) return;
  root.innerHTML = `
    <main class="shell">
      <header class="brand"><span class="mark">B</span><span><b>BARKALMO</b><small>CONNECT</small></span></header>
      <section class="hero">
        <p class="eyebrow">STARTUP DIAGNOSTICS</p>
        <h1>We couldn't finish opening Barkalmo Connect.</h1>
        <p class="intro">The app loaded, but an internal startup step failed. Please share the diagnostic message below with Barkalmo support.</p>
        <pre id="startup-error" style="white-space:pre-wrap;overflow-wrap:anywhere;color:#ffd08a;background:#111f3b;padding:16px;border-radius:12px"></pre>
        <button id="retry-start" class="primary">Try again</button>
        <button id="open-online-error" class="secondary">Open the online platform</button>
      </section>
    </main>`;
  const detail = root.querySelector("#startup-error");
  if (detail) detail.textContent = message;
  root.querySelector("#retry-start")?.addEventListener("click", () => window.location.reload());
  root.querySelector("#open-online-error")?.addEventListener("click", () => {
    window.location.href = "https://barkalmo-connect.onrender.com/community";
  });
}

window.addEventListener("error", (event) => {
  showStartupError(`JavaScript error: ${event.message || "Unknown error"}${event.filename ? `\\nFile: ${event.filename}` : ""}`);
});
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  showStartupError(`Startup promise rejected: ${reason instanceof Error ? reason.message : String(reason)}`);
});

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open device storage."));
  });
}

async function readDraft(): Promise<string> {
  const db = await openLocalDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get("composer");
      request.onsuccess = () => resolve((request.result?.body as string | undefined) ?? "");
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function writeDraft(body: string): Promise<void> {
  const db = await openLocalDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE, "readwrite").objectStore(STORE).put({
        id: "composer", body, updatedAt: new Date().toISOString()
      });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function clearDraft(): Promise<void> {
  const db = await openLocalDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete("composer");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function start() {
  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) throw new Error("Application root was not found");
  root.innerHTML = `
    <main class="shell">
      <header class="brand"><span class="mark">B</span><span><b>BARKALMO</b><small>CONNECT</small></span><span class="status" id="network">Checking connection…</span></header>
      <section class="hero">
        <p class="eyebrow">ONE ACCOUNT. ONE WORLD. CONNECTED.</p>
        <h1>Your social world.<br><em>Always within reach.</em></h1>
        <p class="intro">Your local workspace remains available offline. Drafts are stored in this device's persistent browser database and can be synchronized after you sign in when online.</p>
        <button id="open-online" class="primary">Open Barkalmo Connect online <span>↗</span></button>
      </section>
      <section class="offline">
        <div><p class="eyebrow">LOCAL WORKSPACE</p><h2>Offline draft</h2><p class="muted">Write and keep a draft on this device. Publishing and synchronization require a network connection and an authenticated account.</p></div>
        <textarea id="draft" placeholder="Write a post draft to keep on this device…"></textarea>
        <div class="save-row"><span id="save-state">Loading local draft…</span><button id="clear-draft" class="secondary">Clear draft</button></div>
      </section>
      <footer>© Barkalmo Digital Platform · Local drafts are not uploaded or published automatically.</footer>
    </main>
  `;

  const network = document.querySelector<HTMLElement>("#network")!;
  const draft = document.querySelector<HTMLTextAreaElement>("#draft")!;
  const saveState = document.querySelector<HTMLElement>("#save-state")!;
  try {
    draft.value = await readDraft();
    saveState.textContent = "Stored on this device";
  } catch {
    saveState.textContent = "Device storage unavailable — other features remain available";
  }

  function updateNetwork() {
    network.textContent = navigator.onLine ? "● Online" : "● Offline mode";
    network.classList.toggle("offline-status", !navigator.onLine);
  }
  window.addEventListener("online", updateNetwork);
  window.addEventListener("offline", updateNetwork);
  updateNetwork();

  let saveTimer: number | undefined;
  draft.addEventListener("input", () => {
    if (saveTimer !== undefined) window.clearTimeout(saveTimer);
    saveState.textContent = "Saving to this device…";
    saveTimer = window.setTimeout(() => {
      void writeDraft(draft.value).then(
        () => { saveState.textContent = "Saved on this device"; },
        () => { saveState.textContent = "Could not save — check device storage"; }
      );
    }, 250);
  });

  document.querySelector("#clear-draft")?.addEventListener("click", () => {
    draft.value = "";
    void clearDraft().then(
      () => { saveState.textContent = "Draft cleared from this device"; },
      () => { saveState.textContent = "Could not clear local draft"; }
    );
  });

  document.querySelector("#open-online")?.addEventListener("click", async () => {
    if (!navigator.onLine) {
      saveState.textContent = "Connect to the internet to open the online platform.";
      return;
    }
    await openUrl("https://barkalmo-connect.onrender.com/community");
  });
}

void start().catch((error: unknown) => {
  showStartupError(error instanceof Error ? error.stack ?? error.message : String(error));
});
