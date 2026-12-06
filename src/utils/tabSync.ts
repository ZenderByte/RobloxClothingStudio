import type { ClothingKind } from '../types/roblox';
import type { ClothingProjectState } from './robloxClothingEngine';

export interface SyncedWorkspaceSnapshot {
  revision: number;
  senderId: string;
  updatedAt: number;
  activeKind: ClothingKind;
  avatarSkinColor: string;
  wearShirt: boolean;
  wearPants: boolean;
  shirtState: ClothingProjectState;
  pantsState: ClothingProjectState;
  shirtPaintDataUrl: string;
  pantsPaintDataUrl: string;
  shirtMaskDataUrl: string;
  pantsMaskDataUrl: string;
}

type SyncChannelMessage =
  | { type: 'SYNC_SNAPSHOT'; snapshot: SyncedWorkspaceSnapshot }
  | { type: 'HELLO_SYNC'; senderId: string }
  | { type: 'TAB_PRESENCE'; tabId: string; kind: ClothingKind; regionId: string | null; closed?: boolean };

interface OpenTabEntry {
  tabId: string;
  kind: ClothingKind;
  regionId: string;
  lastSeen: number;
}

const CHANNEL_NAME = 'zenderbyte-clothing-sync-v1';
const DB_NAME = 'zenderbyte-studio-sync';
const STORE_NAME = 'workspace';
const DB_KEY = 'latest';
const REV_STORAGE_KEY = 'zenderbyte-sync-rev';
const OPEN_TABS_STORAGE_KEY = 'zenderbyte-open-section-tabs';
const LAST_BOOT_ID_KEY = 'zenderbyte-last-boot-id';
const SETTINGS_STORAGE_KEY = 'zenderbyte-studio-settings';
const TAB_TTL_MS = 4500;

export interface StudioUiSettings {
  leftPanelWidth: number;
  rightPanelWidth: number;
  coordPanelWidth: number;
  maskExportWithTemplate: boolean;
  mirrorSymmetry: boolean;
  showRegionOutlines: boolean;
  showPixelGrid: boolean;
}

export const DEFAULT_STUDIO_UI_SETTINGS: StudioUiSettings = {
  leftPanelWidth: 345,
  rightPanelWidth: 385,
  coordPanelWidth: 420,
  maskExportWithTemplate: true,
  mirrorSymmetry: true,
  showRegionOutlines: true,
  showPixelGrid: false,
};

export function loadStudioSettings(): StudioUiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STUDIO_UI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<StudioUiSettings>;
    return {
      ...DEFAULT_STUDIO_UI_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_STUDIO_UI_SETTINGS };
  }
}

export function saveStudioSettings(patch: Partial<StudioUiSettings>) {
  try {
    const merged = { ...loadStudioSettings(), ...patch };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}

export function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readOpenTabsMap(): Record<string, OpenTabEntry> {
  try {
    const raw = localStorage.getItem(OPEN_TABS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OpenTabEntry>;
    const now = Date.now();
    const cleaned: Record<string, OpenTabEntry> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (entry && now - entry.lastSeen <= TAB_TTL_MS) {
        cleaned[key] = entry;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeOpenTabsMap(map: Record<string, OpenTabEntry>) {
  try {
    localStorage.setItem(OPEN_TABS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function isSectionOpenInAnyTab(kind: ClothingKind, regionId: string): boolean {
  const map = readOpenTabsMap();
  const now = Date.now();
  return Object.values(map).some(
    (entry) =>
      entry.kind === kind &&
      entry.regionId === regionId &&
      now - entry.lastSeen <= TAB_TTL_MS,
  );
}

function openSyncDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveSnapshotToIndexedDb(snapshot: SyncedWorkspaceSnapshot): Promise<void> {
  const db = await openSyncDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, DB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadSnapshotFromIndexedDb(): Promise<SyncedWorkspaceSnapshot | null> {
  const db = await openSyncDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(DB_KEY);
      req.onsuccess = () => {
        const res = req.result as SyncedWorkspaceSnapshot | undefined;
        db.close();
        resolve(res ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearSyncSnapshotInIndexedDb(): Promise<void> {
  const db = await openSyncDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(DB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

let bootCheckPromise: Promise<{ resetToDefault: boolean; bootId: string | null }> | null = null;

/**
 * Checks the backend daemon's SERVER_BOOT_ID. Whenever the app comes up for the first time
 * since the last daemon bootup, clears active session settings & transient sync cache so
 * settings reset cleanly to defaults (while preserving Saved Outfits library).
 */
export function ensureDaemonBootSession(): Promise<{
  resetToDefault: boolean;
  bootId: string | null;
}> {
  if (bootCheckPromise) return bootCheckPromise;

  bootCheckPromise = (async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (!res.ok) return { resetToDefault: false, bootId: null };
      const data = (await res.json()) as { bootId?: string };
      const serverBootId = typeof data.bootId === 'string' ? data.bootId : null;
      if (!serverBootId) return { resetToDefault: false, bootId: null };

      const lastBootId = localStorage.getItem(LAST_BOOT_ID_KEY);
      if (lastBootId !== serverBootId) {
        localStorage.setItem(LAST_BOOT_ID_KEY, serverBootId);
        localStorage.removeItem(SETTINGS_STORAGE_KEY);
        localStorage.removeItem(REV_STORAGE_KEY);
        localStorage.removeItem(OPEN_TABS_STORAGE_KEY);
        await clearSyncSnapshotInIndexedDb();
        return { resetToDefault: true, bootId: serverBootId };
      }

      return { resetToDefault: false, bootId: serverBootId };
    } catch {
      return { resetToDefault: false, bootId: null };
    }
  })();

  return bootCheckPromise;
}

export class StudioTabSyncClient {
  public readonly tabId: string;
  private channel: BroadcastChannel | null = null;
  private onRemoteSnapshot: (snapshot: SyncedWorkspaceSnapshot) => void;
  private getLocalSnapshot: () => SyncedWorkspaceSnapshot | null;
  private sectionFocus: { kind: ClothingKind; regionId: string } | undefined;
  private heartbeatTimer: number | null = null;
  private peerSections = new Map<string, OpenTabEntry>();

  constructor(
    onRemoteSnapshot: (snapshot: SyncedWorkspaceSnapshot) => void,
    getLocalSnapshot: () => SyncedWorkspaceSnapshot | null,
    sectionFocus?: { kind: ClothingKind; regionId: string },
  ) {
    this.tabId = createTabId();
    this.onRemoteSnapshot = onRemoteSnapshot;
    this.getLocalSnapshot = getLocalSnapshot;
    this.sectionFocus = sectionFocus;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<SyncChannelMessage>) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'SYNC_SNAPSHOT') {
          if (msg.snapshot.senderId !== this.tabId) {
            this.onRemoteSnapshot(msg.snapshot);
          }
        } else if (msg.type === 'HELLO_SYNC') {
          if (msg.senderId !== this.tabId) {
            const local = this.getLocalSnapshot();
            if (local) {
              this.channel?.postMessage({
                type: 'SYNC_SNAPSHOT',
                snapshot: local,
              } satisfies SyncChannelMessage);
            }
            if (this.sectionFocus) {
              this.channel?.postMessage({
                type: 'TAB_PRESENCE',
                tabId: this.tabId,
                kind: this.sectionFocus.kind,
                regionId: this.sectionFocus.regionId,
              } satisfies SyncChannelMessage);
            }
          }
        } else if (msg.type === 'TAB_PRESENCE') {
          if (msg.tabId === this.tabId) return;
          if (msg.closed || !msg.regionId) {
            this.peerSections.delete(msg.tabId);
          } else {
            this.peerSections.set(msg.tabId, {
              tabId: msg.tabId,
              kind: msg.kind,
              regionId: msg.regionId,
              lastSeen: Date.now(),
            });
          }
        }
      };
    }

    if (this.sectionFocus) {
      this.registerPresence();
      this.heartbeatTimer = window.setInterval(() => this.registerPresence(), 1500);
    }

    window.addEventListener('storage', this.handleStorageEvent);
    window.addEventListener('pagehide', this.unregisterPresence);
    window.addEventListener('beforeunload', this.unregisterPresence);
  }

  private registerPresence = () => {
    if (!this.sectionFocus) return;
    const map = readOpenTabsMap();
    map[this.tabId] = {
      tabId: this.tabId,
      kind: this.sectionFocus.kind,
      regionId: this.sectionFocus.regionId,
      lastSeen: Date.now(),
    };
    writeOpenTabsMap(map);
    this.channel?.postMessage({
      type: 'TAB_PRESENCE',
      tabId: this.tabId,
      kind: this.sectionFocus.kind,
      regionId: this.sectionFocus.regionId,
    } satisfies SyncChannelMessage);
  };

  private unregisterPresence = () => {
    if (!this.sectionFocus) return;
    const map = readOpenTabsMap();
    delete map[this.tabId];
    writeOpenTabsMap(map);
    this.channel?.postMessage({
      type: 'TAB_PRESENCE',
      tabId: this.tabId,
      kind: this.sectionFocus.kind,
      regionId: this.sectionFocus.regionId,
      closed: true,
    } satisfies SyncChannelMessage);
  };

  public isSectionOpenElsewhere(kind: ClothingKind, regionId: string): boolean {
    const now = Date.now();
    for (const [id, entry] of this.peerSections.entries()) {
      if (now - entry.lastSeen > TAB_TTL_MS) {
        this.peerSections.delete(id);
      } else if (entry.kind === kind && entry.regionId === regionId) {
        return true;
      }
    }
    const map = readOpenTabsMap();
    return Object.values(map).some(
      (entry) =>
        entry.tabId !== this.tabId &&
        entry.kind === kind &&
        entry.regionId === regionId &&
        now - entry.lastSeen <= TAB_TTL_MS,
    );
  }

  private handleStorageEvent = (e: StorageEvent) => {
    if (e.key !== REV_STORAGE_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue) as { senderId?: string; revision?: number };
      if (parsed.senderId && parsed.senderId !== this.tabId) {
        void loadSnapshotFromIndexedDb().then((snap) => {
          if (snap && snap.senderId !== this.tabId) {
            this.onRemoteSnapshot(snap);
          }
        });
      }
    } catch {
      // ignore malformed storage ping
    }
  };

  public requestSyncFromPeers() {
    this.channel?.postMessage({
      type: 'HELLO_SYNC',
      senderId: this.tabId,
    } satisfies SyncChannelMessage);
  }

  public async publish(snapshot: SyncedWorkspaceSnapshot): Promise<void> {
    await saveSnapshotToIndexedDb(snapshot);
    try {
      this.channel?.postMessage({
        type: 'SYNC_SNAPSHOT',
        snapshot,
      } satisfies SyncChannelMessage);
    } catch {
      // BroadcastChannel clone fallback handled by IndexedDB + storage event below
    }
    try {
      localStorage.setItem(
        REV_STORAGE_KEY,
        JSON.stringify({
          revision: snapshot.revision,
          senderId: snapshot.senderId,
          updatedAt: snapshot.updatedAt,
        }),
      );
    } catch {
      // ignore storage availability errors
    }
  }

  public dispose() {
    this.unregisterPresence();
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.channel?.close();
    this.channel = null;
    window.removeEventListener('storage', this.handleStorageEvent);
    window.removeEventListener('pagehide', this.unregisterPresence);
    window.removeEventListener('beforeunload', this.unregisterPresence);
  }
}
