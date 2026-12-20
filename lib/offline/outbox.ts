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
