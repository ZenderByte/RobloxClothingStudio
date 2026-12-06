import type { ClothingKind } from '../types/roblox';
import type { ClothingProjectState } from './robloxClothingEngine';

export interface SavedOutfitRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  previewDataUrl: string;
  activeKind: ClothingKind;
  wearShirt: boolean;
  wearPants: boolean;
  avatarSkinColor: string;
  shirtState: ClothingProjectState;
  pantsState: ClothingProjectState;
  shirtPaintDataUrl: string;
  pantsPaintDataUrl: string;
  shirtMaskDataUrl: string;
  pantsMaskDataUrl: string;
}

const OUTFITS_DB_NAME = 'zenderbyte-outfits-db';
const OUTFITS_STORE_NAME = 'outfits';

function openOutfitsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OUTFITS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OUTFITS_STORE_NAME)) {
          db.createObjectStore(OUTFITS_STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listSavedOutfits(): Promise<SavedOutfitRecord[]> {
  const db = await openOutfitsDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(OUTFITS_STORE_NAME, 'readonly');
      const store = tx.objectStore(OUTFITS_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as SavedOutfitRecord[] | undefined) ?? [];
        db.close();
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveOutfitRecord(outfit: SavedOutfitRecord): Promise<void> {
  const db = await openOutfitsDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(OUTFITS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(OUTFITS_STORE_NAME);
      store.put(outfit);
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

export async function deleteSavedOutfitRecord(id: string): Promise<void> {
  const db = await openOutfitsDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(OUTFITS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(OUTFITS_STORE_NAME);
      store.delete(id);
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
