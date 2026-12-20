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
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Device storage request failed."));
  });
}

export async function saveOfflineItem(input: Omit<OfflineOutboxItem, "id" | "status" | "createdAt" | "updatedAt" | "attempts" | "version"> & { id?: string }): Promise<OfflineOutboxItem> {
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
    await requestResult(db.transaction(STORE, "readwrite").objectStore(STORE).put(item));
    return item;
  } finally {
    db.close();
  }
}

export async function listOfflineItems(accountSubject: string): Promise<OfflineOutboxItem[]> {
  const db = await openDatabase();
  try {
    const rows = await requestResult(db.transaction(STORE, "readonly").objectStore(STORE).index("accountSubject").getAll(accountSubject));
    return (rows as OfflineOutboxItem[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } finally {
    db.close();
  }
}

export async function updateOfflineItem(id: string, accountSubject: string, patch: Partial<Pick<OfflineOutboxItem, "status" | "payload" | "media" | "attempts" | "lastError" | "serverId">>): Promise<OfflineOutboxItem> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const current = await requestResult(store.get(id)) as OfflineOutboxItem | undefined;
    if (!current || current.accountSubject !== accountSubject) throw new Error("Offline item was not found for this account.");
    const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
    await requestResult(store.put(updated));
    return updated;
  } finally {
    db.close();
  }
}

export async function deleteOfflineItem(id: string, accountSubject: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const current = await requestResult(store.get(id)) as OfflineOutboxItem | undefined;
    if (current?.accountSubject === accountSubject) await requestResult(store.delete(id));
  } finally {
    db.close();
  }
}

export async function clearAccountOfflineItems(accountSubject: string): Promise<void> {
  const rows = await listOfflineItems(accountSubject);
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    await Promise.all(rows.map(row => requestResult(store.delete(row.id))));
  } finally {
    db.close();
  }
}

export async function syncOfflineItems(accountSubject: string): Promise<{ synced: number; needsAttention: number; failed: number }> {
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
  let synced = 0, failed = 0;
  // The API accepts at most 25 items per request. Chunk larger local outboxes
  // so reconnecting after a long offline period does not fail the entire queue.
  for (let offset = 0; offset < textOnly.length; offset += 25) {
    const batch = textOnly.slice(offset, offset + 25);
    for (const item of batch) await updateOfflineItem(item.id, accountSubject, { status: "syncing", lastError: undefined });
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
      for (const item of batch) {
        const result = data.results.find(entry => entry.id === item.id);
        if (result?.status === "synced") {
          await updateOfflineItem(item.id, accountSubject, { status: "synced", lastError: undefined });
          synced++;
        } else if (result?.status === "stale") {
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