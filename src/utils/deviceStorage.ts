import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Device Storage & Persistence Utility for MyFinance
 * Manages native smartphone persistent storage (navigator.storage.persist),
 * IndexedDB / OPFS synchronization, and Capacitor native Android internal sandbox
 * (Directory.Data) so clearing Chrome history or cookies never affects native app data.
 */

const DB_NAME = 'MyFinanceApp_DB';
const DB_VERSION = 1;
const STORE_NAME = 'finance_state';

export function isCapacitorNative(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

interface StorageStats {
  isPersisted: boolean;
  canPersist: boolean;
  usageBytes: number;
  quotaBytes: number;
  isStandalone: boolean;
}

// Open or initialize IndexedDB
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB non supportato'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Request persistent storage on the smartphone
 */
export async function requestDeviceStoragePersistence(): Promise<boolean> {
  if (isCapacitorNative()) {
    return true;
  }
  if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.persist) {
    return false;
  }
  try {
    const isAlreadyPersisted = await navigator.storage.persisted();
    if (isAlreadyPersisted) {
      return true;
    }
    const granted = await navigator.storage.persist();
    return granted;
  } catch (error) {
    console.warn('Impossibile richiedere persistenza storage:', error);
    return false;
  }
}

/**
 * Check if smartphone storage persistence is active
 */
export async function checkStoragePersistence(): Promise<boolean> {
  if (isCapacitorNative()) {
    return true;
  }
  if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.persisted) {
    return false;
  }
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

/**
 * Retrieve storage statistics (usage and quota in bytes)
 */
export async function getDeviceStorageStats(): Promise<StorageStats> {
  const native = isCapacitorNative();
  let isPersisted = native;
  let canPersist = native;
  let usageBytes = 0;
  let quotaBytes = 0;
  const isStandalone =
    native ||
    (typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true));

  if (typeof navigator !== 'undefined' && navigator.storage) {
    if (!native) {
      canPersist = typeof navigator.storage.persist === 'function';
      if (navigator.storage.persisted) {
        try {
          isPersisted = await navigator.storage.persisted();
        } catch {
          isPersisted = false;
        }
      }
    }

    if (navigator.storage.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        usageBytes = estimate.usage || 0;
        quotaBytes = estimate.quota || 0;
      } catch {
        // Fallback approximation from localStorage
      }
    }
  }

  if (usageBytes === 0 && typeof localStorage !== 'undefined') {
    let totalLen = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('myfinance')) {
        totalLen += (key.length + (localStorage.getItem(key)?.length || 0)) * 2;
      }
    }
    usageBytes = totalLen;
  }

  return {
    isPersisted,
    canPersist,
    usageBytes,
    quotaBytes,
    isStandalone,
  };
}

/**
 * Save complete application payload to native phone IndexedDB
 */
export async function saveToIndexedDB(key: string, data: unknown): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.put(data, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`Salvataggio IndexedDB (${key}) fallito:`, err);
  }
}

/**
 * Read data from native phone IndexedDB
 */
export async function loadFromIndexedDB<T>(key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function writeSilentCapacitorBackup(content: string, filename: string): Promise<void> {
  try {
    await Filesystem.writeFile({
      path: `backups/${filename}`,
      data: content,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
      recursive: true,
    });
  } catch (err) {
    console.warn('Capacitor Directory.Data backup write skipped:', err);
  }
  try {
    await Filesystem.writeFile({
      path: `MyFinance_Backups/${filename}`,
      data: content,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
  } catch {
    // External Documents write may require permission on older Android OS versions
  }
}

async function exportNativeCapacitorFile(content: string, filename: string): Promise<void> {
  try {
    const written = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: filename,
      text: `MyFinance Pro - ${filename}`,
      url: written.uri,
      dialogTitle: filename,
    });
  } catch (err) {
    console.warn('Capacitor native export fallback:', err);
    try {
      await Filesystem.writeFile({
        path: `MyFinance_Backups/${filename}`,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    } catch {
      // ignore if user cancelled share sheet
    }
  }
}

/**
 * Save complete backup file directly onto smartphone storage (Downloads / Native Android Share/Documents)
 */
export function exportFileToDevice(
  content: string,
  filename: string,
  mimeType: string = 'application/json',
  options?: { silent?: boolean }
): boolean {
  if (isCapacitorNative()) {
    if (options?.silent) {
      void writeSilentCapacitorBackup(content, filename);
    } else {
      void exportNativeCapacitorFile(content, filename);
    }
    return true;
  }
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
    return true;
  } catch (error) {
    console.error('Errore durante il download del file sul dispositivo:', error);
    return false;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsDataURL(blob);
  });
}

export async function shareCapacitorBinaryFile(
  base64Data: string,
  filename: string,
  title?: string,
  text?: string
): Promise<{ shared: boolean; cancelled?: boolean }> {
  try {
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: title || filename,
      text: text || `MyFinance Pro - ${filename}`,
      url: written.uri,
      dialogTitle: title || filename,
    });
    return { shared: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/cancel|abort/i.test(msg)) {
      return { shared: false, cancelled: true };
    }
    console.warn('Capacitor binary share error:', err);
    return { shared: false };
  }
}

/**
 * Save any Blob (ZIP, PDF, binary, HTML, JSON) onto Web download or Capacitor Android Share/Documents
 */
export async function exportBlobToDevice(
  blob: Blob,
  filename: string,
  options?: { silent?: boolean; title?: string; text?: string }
): Promise<boolean> {
  if (isCapacitorNative()) {
    try {
      const base64Data = await blobToBase64(blob);
      if (options?.silent) {
        await Filesystem.writeFile({
          path: `backups/${filename}`,
          data: base64Data,
          directory: Directory.Data,
          recursive: true,
        });
        return true;
      }
      const shareRes = await shareCapacitorBinaryFile(
        base64Data,
        filename,
        options?.title,
        options?.text
      );
      if (shareRes.shared) return true;
      if (shareRes.cancelled) return false;

      // Fallback to Documents/MyFinance_Backups if share sheet unavailable
      await Filesystem.writeFile({
        path: `MyFinance_Backups/${filename}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      return true;
    } catch (err) {
      console.warn('Capacitor native blob export fallback error:', err);
      return false;
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
    return true;
  } catch (error) {
    console.error('Errore durante il download Blob sul dispositivo:', error);
    return false;
  }
}

interface PdfDocLike {
  output: (type: 'datauristring') => string;
  save: (filename: string) => void;
}

async function exportNativeCapacitorPdf(base64Data: string, filename: string): Promise<void> {
  try {
    const written = await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });
    await Share.share({
      title: filename,
      text: `MyFinance Pro - ${filename}`,
      url: written.uri,
      dialogTitle: filename,
    });
  } catch (err) {
    console.warn('Capacitor native PDF share fallback:', err);
    try {
      await Filesystem.writeFile({
        path: `MyFinance_Backups/${filename}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
    } catch {
      // ignore if user cancelled share sheet
    }
  }
}

/**
 * Save a jsPDF document on Web (download) or Capacitor Android (Share sheet / Documents)
 */
export function savePdfDocument(doc: PdfDocLike, filename: string): void {
  if (isCapacitorNative()) {
    try {
      const dataUri = doc.output('datauristring');
      const base64Data = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
      void exportNativeCapacitorPdf(base64Data, filename);
      return;
    } catch (err) {
      console.warn('Fallback to doc.save for PDF:', err);
    }
  }
  doc.save(filename);
}

const OPFS_BACKUP_FILE = 'myfinance_state_mirror_v1.json';
const IDB_MIRROR_KEY = 'full_state_mirror_v1';

/**
 * Mirror full state to IndexedDB + OPFS + Capacitor native internal Android storage (Directory.Data)
 */
export async function saveStateMirror(snapshot: Record<string, unknown>): Promise<void> {
  await saveToIndexedDB(IDB_MIRROR_KEY, snapshot);
  const serialized = JSON.stringify(snapshot);

  if (isCapacitorNative()) {
    try {
      await Filesystem.writeFile({
        path: OPFS_BACKUP_FILE,
        data: serialized,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
    } catch (err) {
      console.warn('Capacitor Directory.Data mirror write skipped:', err);
    }
  }

  if (typeof navigator === 'undefined' || !navigator.storage) return;
  const storageWithDir = navigator.storage as StorageManager & {
    getDirectory?: () => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof storageWithDir.getDirectory !== 'function') return;

  try {
    const rootDir = await storageWithDir.getDirectory();
    const fileHandle = await rootDir.getFileHandle(OPFS_BACKUP_FILE, { create: true });
    const writable = await (
      fileHandle as unknown as {
        createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
      }
    ).createWritable();
    await writable.write(serialized);
    await writable.close();
  } catch {
    // OPFS unavailable (e.g. file:// or restricted WebView)
  }
}

/**
 * Load full state mirror from IndexedDB, Capacitor Directory.Data, or OPFS fallback
 */
export async function loadStateMirror<T = Record<string, unknown>>(): Promise<T | null> {
  const fromIdb = await loadFromIndexedDB<T>(IDB_MIRROR_KEY);
  if (fromIdb && typeof fromIdb === 'object') {
    return fromIdb;
  }

  if (isCapacitorNative()) {
    try {
      const nativeFile = await Filesystem.readFile({
        path: OPFS_BACKUP_FILE,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      if (typeof nativeFile.data === 'string' && nativeFile.data.length > 0) {
        const parsed = JSON.parse(nativeFile.data);
        if (parsed && typeof parsed === 'object') {
          return parsed as T;
        }
      }
    } catch {
      // First launch or mirror not yet created
    }
  }

  if (typeof navigator === 'undefined' || !navigator.storage) return null;
  const storageWithDir = navigator.storage as StorageManager & {
    getDirectory?: () => Promise<FileSystemDirectoryHandle>;
  };
  if (typeof storageWithDir.getDirectory !== 'function') return null;

  try {
    const rootDir = await storageWithDir.getDirectory();
    const fileHandle = await rootDir.getFileHandle(OPFS_BACKUP_FILE, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    if (!text) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as T) : null;
  } catch {
    return null;
  }
}
