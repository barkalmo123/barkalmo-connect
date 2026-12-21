export type OfflineItemKind = "post" | "story" | "reel" | "comment" | "profile-update";
export type OfflineItemStatus = "draft" | "queued" | "syncing" | "synced" | "needs-attention" | "failed";

export interface OfflineMedia {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
}

export interface OfflineOutboxItem {
  id: string;
  accountSubject: string;
  kind: OfflineItemKind;
  status: OfflineItemStatus;
  payload: Record<string, unknown>;
  media: OfflineMedia[];
  createdAt: string;
  updatedAt: string;
  attempts: number;
  lastError?: string;
  serverId?: string;
  version: 1;
}

const DB_NAME = "barkalmo-connect-device";
const DB_VERSION = 1;
const STORE = "outbox";

function assertAccountSubject(subject: string): void {
  if (typeof subject !== "string" || subject.trim().length < 1 || subject.length > 256) {
    throw new TypeError("A valid signed-in account subject is required.");
  }
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Device storage is unavailable in this browser."));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("accountSubject", "accountSubject", { unique: false });
        store.createIndex("status", "status", { unique: false });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open device storage."));
    request.onblocked = () => reject(new Error("Device storage is busy in another tab. Close older Barkalmo Connect tabs and retry."));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Device storage transaction was aborted."));
    tx.onerror = () => reject(tx.error ?? new Error("Device storage transaction failed."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Device storage request failed."));
  });
}

export async function saveOfflineItem(input: Omit<OfflineOutboxItem, "id" | "status" | "createdAt" | "updatedAt" | "attempts" | "version"> & { id?: string }): Promise<OfflineOutboxItem> {
  assertAccountSubject(input.accountSubject);
  if (!Array.isArray(input.media) || !input.payload || typeof input.payload !== "object" || Array.isArray(input.payload)) {
    throw new TypeError("Offline draft content is invalid.");
  }
  const db = await openDatabase();
  const now = new Date().toISOString();
  const item: OfflineOutboxItem = {
    ...input,
    id: input.id ?? crypto.randomUUID(),
    status: "draft",
    createdAt: now,
    updatedAt: now,
    attempts: 0,
    version: 1
  };
  try {
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    tx.objectStore(STORE).put(item);
    await done;
    return item;
  } finally {
    db.close();
  }
}

export async function listOfflineItems(accountSubject: string): Promise<OfflineOutboxItem[]> {
  assertAccountSubject(accountSubject);
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readonly");
    const done = transactionDone(tx);
    const rows = await requestResult(tx.objectStore(STORE).index("accountSubject").getAll(accountSubject)) as OfflineOutboxItem[];
    await done;
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export async function updateOfflineItem(
  id: string,
  accountSubject: string,
  patch: Partial<Pick<OfflineOutboxItem, "status" | "payload" | "media" | "attempts" | "lastError" | "serverId">>
): Promise<OfflineOutboxItem> {
  assertAccountSubject(accountSubject);
  if (!id || id.length > 128) throw new TypeError("Offline draft ID is invalid.");
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const updated = await new Promise<OfflineOutboxItem>((resolve, reject) => {
      const get = store.get(id);
      get.onerror = () => reject(get.error ?? new Error("Could not read offline draft."));
      get.onsuccess = () => {
        const current = get.result as OfflineOutboxItem | undefined;
        if (!current || current.accountSubject !== accountSubject) {
          reject(new Error("Offline item was not found for this account."));
          return;
        }
        const next: OfflineOutboxItem = { ...current, ...patch, updatedAt: new Date().toISOString() };
        const put = store.put(next);
        put.onsuccess = () => resolve(next);
        put.onerror = () => reject(put.error ?? new Error("Could not update offline draft."));
      };
    });
    await done;
    return updated;
  } finally {
    db.close();
  }
}

export async function deleteOfflineItem(id: string, accountSubject: string): Promise<void> {
  assertAccountSubject(accountSubject);
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const get = store.get(id);
    get.onsuccess = () => {
      const current = get.result as OfflineOutboxItem | undefined;
      if (current?.accountSubject === accountSubject) store.delete(id);
    };
    await done;
  } finally {
    db.close();
  }
}

export async function clearAccountOfflineItems(accountSubject: string): Promise<void> {
  assertAccountSubject(accountSubject);
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const cursorRequest = tx.objectStore(STORE).index("accountSubject").openCursor(IDBKeyRange.only(accountSubject));
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
    await done;
  } finally {
    db.close();
  }
}

export async function syncOfflineItems(accountSubject: string): Promise<{ synced: number; needsAttention: number; failed: number }> {
  assertAccountSubject(accountSubject);
  if (typeof navigator !== "undefined" && !navigator.onLine) return { synced: 0, needsAttention: 0, failed: 0 };
  const pending = (await listOfflineItems(accountSubject)).filter(item => item.status !== "synced");
  const textOnly: OfflineOutboxItem[] = [];
  let needsAttention = 0;
  for (const item of pending) {
    if (item.media.length > 0) {
      await updateOfflineItem(item.id, accountSubject, {
        status: "needs-attention",
        lastError: "Media synchronization is not enabled yet. The original media remains on this device."
      });
      needsAttention++;
    } else {
      textOnly.push(item);
    }
  }
  if (!textOnly.length) return { synced: 0, needsAttention, failed: 0 };
  let synced = 0;
  let failed = 0;
  for (let offset = 0; offset < textOnly.length; offset += 25) {
    const batch = textOnly.slice(offset, offset + 25);
    for (const item of batch) await updateOfflineItem(item.id, accountSubject, { status: "syncing", attempts: item.attempts + 1, lastError: undefined });
    try {
      const response = await fetch("/api/v1/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          items: batch.map(item => ({
            id: item.id,
            kind: item.kind,
            payload: item.payload,
            media: [],
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
          }))
        })
      });
      const data = await response.json().catch(() => null) as { results?: Array<{ id: string; status: string }>; error?: string } | null;
      if (!response.ok || !Array.isArray(data?.results)) throw new Error(data?.error || "The server could not synchronize drafts.");
      const results = new Map(data.results.map(result => [result.id, result.status]));
      for (const item of batch) {
        const status = results.get(item.id);
        if (status === "synced") {
          await updateOfflineItem(item.id, accountSubject, { status: "synced", lastError: undefined });
          synced++;
        } else if (status === "stale") {
          await updateOfflineItem(item.id, accountSubject, { status: "needs-attention", lastError: "A newer server version exists. Review both versions before replacing either one." });
          needsAttention++;
        } else {
          await updateOfflineItem(item.id, accountSubject, { status: "failed", lastError: "The server did not confirm this draft." });
          failed++;
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 300) : "Synchronization failed.";
      for (const item of batch) {
        await updateOfflineItem(item.id, accountSubject, { status: "failed", lastError: message });
        failed++;
      }
    }
  }
  return { synced, needsAttention, failed };
}
