import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Device Storage & Persistence Utility for MyFinance Pro
 * Manages native smartphone persistent storage (navigator.storage.persist),
 * IndexedDB / OPFS synchronization, and dedicated device app folders
 * (MyFinance_Pro/Backups, Estratti_Conto, Report_PDF, Esportazioni_CSV, Documenti)
 * created automatically on install/startup.
 */

const DB_NAME = 'MyFinanceApp_DB';
const DB_VERSION = 1;
const STORE_NAME = 'finance_state';

export const APP_FOLDER_ROOT = 'MyFinance_Pro';
export const APP_FOLDERS = {
  backups: `${APP_FOLDER_ROOT}/Backups`,
  statements: `${APP_FOLDER_ROOT}/Estratti_Conto`,
  reports: `${APP_FOLDER_ROOT}/Report_PDF`,
  csv: `${APP_FOLDER_ROOT}/Esportazioni_CSV`,
  documents: `${APP_FOLDER_ROOT}/Documenti`,
} as const;

export type AppFolderCategory = keyof typeof APP_FOLDERS;

export interface SavedAppFileEntry {
  id: string;
  filename: string;
  folder: AppFolderCategory;
  folderPath: string;
  mimeType: string;
  isBase64: boolean;
  sizeBytes: number;
  createdAt: string;
  nativeLocation?: string;
  linkedFolderName?: string;
}

const SAVED_FILES_INDEX_KEY = 'myfinance_saved_files_index_v1';
const FOLDERS_INIT_STATUS_KEY = 'myfinance_app_folders_status_v1';
const DIR_HANDLE_IDB_KEY = 'myfinance_backup_dir_handle_v2';
const MAX_INDEXED_FILES = 120;

export function isCapacitorNative(): boolean {
  try {
    return typeof window !== 'undefined' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function inferAppFolderCategory(filename: string): AppFolderCategory {
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (
    lower.includes('estratto') ||
    lower.includes('statement') ||
    lower.includes('kontoauszug')
  ) {
    return 'statements';
  }
  if (
    lower.includes('guida') ||
    lower.includes('guide') ||
    lower.includes('anleitung') ||
    lower.includes('einfuehrung') ||
    lower.includes('introduzione') ||
    lower.includes('introduction') ||
    lower.includes('privacy') ||
    lower.includes('datenschutz') ||
    lower.endsWith('.html') ||
    lower.endsWith('.zip') ||
    lower.endsWith('.md') ||
    lower.includes('manifest')
  ) {
    return 'documents';
  }
  if (lower.includes('backup') || lower.endsWith('.json')) {
    return 'backups';
  }
  return 'reports';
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

async function deleteFromIndexedDB(key: string): Promise<void> {
  try {
    const db = await openDatabase();
    return new Promise((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

function notifyFilesUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('myfinance:files-updated'));
  }
}

export function getSavedAppFiles(folder?: AppFolderCategory): SavedAppFileEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SAVED_FILES_INDEX_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as SavedAppFileEntry[];
    if (!Array.isArray(list)) return [];
    return folder ? list.filter((item) => item.folder === folder) : list;
  } catch {
    return [];
  }
}

function setSavedAppFilesIndex(entries: SavedAppFileEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_FILES_INDEX_KEY, JSON.stringify(entries));
    notifyFilesUpdated();
  } catch (err) {
    console.warn('Unable to update saved files index:', err);
  }
}

async function archiveSavedFile(
  entry: Omit<SavedAppFileEntry, 'id' | 'createdAt'>,
  storedPayload: string
): Promise<SavedAppFileEntry> {
  const existing = getSavedAppFiles();
  const duplicate = existing.find(
    (item) => item.folder === entry.folder && item.filename === entry.filename
  );
  const id = duplicate?.id || `${entry.folder}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const fullEntry: SavedAppFileEntry = {
    ...entry,
    id,
    createdAt: new Date().toISOString(),
  };

  await saveToIndexedDB(`saved_file_${id}`, storedPayload);

  const filtered = existing.filter(
    (item) => !(item.folder === entry.folder && item.filename === entry.filename)
  );
  const updated = [fullEntry, ...filtered];
  const dropped = updated.slice(MAX_INDEXED_FILES);
  const kept = updated.slice(0, MAX_INDEXED_FILES);
  setSavedAppFilesIndex(kept);

  for (const oldEntry of dropped) {
    void deleteFromIndexedDB(`saved_file_${oldEntry.id}`);
  }
  return fullEntry;
}

async function getSilentGrantedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const handle = await loadFromIndexedDB<FileSystemDirectoryHandle>(DIR_HANDLE_IDB_KEY);
    if (!handle) return null;
    const queryable = handle as unknown as {
      queryPermission?: (opt: { mode: string }) => Promise<string>;
    };
    if (typeof queryable.queryPermission === 'function') {
      const perm = await queryable.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted') return null;
    }
    return handle;
  } catch {
    return null;
  }
}

async function ensureSubfolderInHandle(
  rootHandle: FileSystemDirectoryHandle,
  folderPath: string
): Promise<FileSystemDirectoryHandle> {
  const parts = folderPath.split('/').filter(Boolean);
  let current = rootHandle;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  return current;
}

async function writeToLinkedWebFolder(
  folderPath: string,
  filename: string,
  data: string | Blob
): Promise<string | undefined> {
  try {
    const rootHandle = await getSilentGrantedDirectoryHandle();
    if (!rootHandle) return undefined;
    const targetDir = await ensureSubfolderInHandle(rootHandle, folderPath);
    const fileHandle = await targetDir.getFileHandle(filename, { create: true });
    const writable = await (
      fileHandle as unknown as {
        createWritable: () => Promise<{
          write: (chunk: string | Blob) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }
    ).createWritable();
    await writable.write(data);
    await writable.close();
    return rootHandle.name;
  } catch (err) {
    console.warn('Scrittura nella cartella collegata saltata:', err);
    return undefined;
  }
}

async function ensureCapacitorDirectory(
  directory: Directory,
  path: string
): Promise<boolean> {
  try {
    await Filesystem.mkdir({
      path,
      directory,
      recursive: true,
    });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/exist/i.test(msg)) return true;
    return false;
  }
}

/**
 * Creates dedicated app folders on install / startup:
 * - Android Native: Documenti/MyFinance_Pro/... + Private Data/MyFinance_Pro/...
 * - Web/PWA: Subfolders inside any linked File System directory handle
 */
export async function initializeAppFolders(): Promise<{
  initialized: boolean;
  publicDocumentsReady: boolean;
  folders: string[];
}> {
  const folderList = Object.values(APP_FOLDERS);
  let publicDocumentsReady = false;

  if (isCapacitorNative()) {
    for (const folderPath of folderList) {
      await ensureCapacitorDirectory(Directory.Data, folderPath);
      const docOk = await ensureCapacitorDirectory(Directory.Documents, folderPath);
      if (docOk) {
        publicDocumentsReady = true;
      } else {
        await ensureCapacitorDirectory(Directory.External, folderPath);
      }
    }
  } else {
    const rootHandle = await getSilentGrantedDirectoryHandle();
    if (rootHandle) {
      for (const folderPath of folderList) {
        try {
          await ensureSubfolderInHandle(rootHandle, folderPath);
          publicDocumentsReady = true;
        } catch {
          // ignore if folder handle temporarily unavailable
        }
      }
    }
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(
        FOLDERS_INIT_STATUS_KEY,
        JSON.stringify({
          initialized: true,
          isNative: isCapacitorNative(),
          publicDocumentsReady,
          folders: folderList,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // ignore quota errors
    }
  }

  return {
    initialized: true,
    publicDocumentsReady,
    folders: folderList,
  };
}

export function getAppFoldersStatus(): {
  initialized: boolean;
  isNative: boolean;
  publicDocumentsReady: boolean;
  rootFolder: string;
} {
  const fallback = {
    initialized: false,
    isNative: isCapacitorNative(),
    publicDocumentsReady: false,
    rootFolder: APP_FOLDER_ROOT,
  };
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(FOLDERS_INIT_STATUS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      initialized: Boolean(parsed?.initialized),
      isNative: isCapacitorNative(),
      publicDocumentsReady: Boolean(parsed?.publicDocumentsReady),
      rootFolder: APP_FOLDER_ROOT,
    };
  } catch {
    return fallback;
  }
}

async function writeToCapacitorAppFolders(
  folder: AppFolderCategory,
  filename: string,
  data: string,
  isBase64: boolean
): Promise<string> {
  const folderPath = APP_FOLDERS[folder];
  const fullRelativePath = `${folderPath}/${filename}`;
  const encodingOption = isBase64 ? {} : { encoding: Encoding.UTF8 };
  let primaryLocation = `App/${fullRelativePath}`;

  try {
    await ensureCapacitorDirectory(Directory.Data, folderPath);
    await Filesystem.writeFile({
      path: fullRelativePath,
      data,
      directory: Directory.Data,
      recursive: true,
      ...encodingOption,
    });
  } catch (err) {
    console.warn('Capacitor Directory.Data write failed:', err);
  }

  try {
    await ensureCapacitorDirectory(Directory.Documents, folderPath);
    await Filesystem.writeFile({
      path: fullRelativePath,
      data,
      directory: Directory.Documents,
      recursive: true,
      ...encodingOption,
    });
    primaryLocation = `Documenti/${fullRelativePath}`;
    return primaryLocation;
  } catch {
    try {
      await ensureCapacitorDirectory(Directory.External, folderPath);
      await Filesystem.writeFile({
        path: fullRelativePath,
        data,
        directory: Directory.External,
        recursive: true,
        ...encodingOption,
      });
      primaryLocation = `Android/data/com.pontedoro.myfinancepro/files/${fullRelativePath}`;
      return primaryLocation;
    } catch (extErr) {
      console.warn('Capacitor External fallback write failed:', extErr);
    }
  }

  return primaryLocation;
}

export interface SaveDeviceFileOptions {
  silent?: boolean;
  folder?: AppFolderCategory;
  shareAfterSave?: boolean;
  skipBrowserDownload?: boolean;
  title?: string;
  text?: string;
}

/**
 * Save text file (JSON backup, CSV, HTML, Markdown) directly into the dedicated app folder
 * on phone storage + IndexedDB archive (and linked File System folder or browser download on Web).
 */
export function exportFileToDevice(
  content: string,
  filename: string,
  mimeType: string = 'application/json',
  options?: SaveDeviceFileOptions
): boolean {
  const folder = options?.folder || inferAppFolderCategory(filename);
  const folderPath = APP_FOLDERS[folder];
  const sizeBytes = new Blob([content], { type: mimeType }).size;

  if (isCapacitorNative()) {
    void (async () => {
      const nativeLocation = await writeToCapacitorAppFolders(folder, filename, content, false);
      await archiveSavedFile(
        {
          filename,
          folder,
          folderPath,
          mimeType,
          isBase64: false,
          sizeBytes,
          nativeLocation,
        },
        content
      );

      if (options?.shareAfterSave) {
        try {
          const written = await Filesystem.writeFile({
            path: filename,
            data: content,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
          });
          await Share.share({
            title: options.title || filename,
            text: options.text || `MyFinance Pro - ${filename}`,
            url: written.uri,
            dialogTitle: options.title || filename,
          });
        } catch {
          // user cancelled share sheet, file is already safely stored in phone folder
        }
      }
    })();
    return true;
  }

  void (async () => {
    const linkedFolderName = await writeToLinkedWebFolder(folderPath, filename, content);
    await archiveSavedFile(
      {
        filename,
        folder,
        folderPath,
        mimeType,
        isBase64: false,
        sizeBytes,
        linkedFolderName,
      },
      content
    );
  })();

  if (options?.silent || options?.skipBrowserDownload) {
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

function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  return new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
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
 * Save any Blob (ZIP, PDF, binary, HTML, JSON) directly into the dedicated app folder
 * on phone storage + IndexedDB archive (and linked File System folder or browser download on Web).
 */
export async function exportBlobToDevice(
  blob: Blob,
  filename: string,
  options?: SaveDeviceFileOptions
): Promise<boolean> {
  const folder = options?.folder || inferAppFolderCategory(filename);
  const folderPath = APP_FOLDERS[folder];
  const mimeType = blob.type || 'application/octet-stream';

  try {
    const base64Data = await blobToBase64(blob);

    if (isCapacitorNative()) {
      const nativeLocation = await writeToCapacitorAppFolders(
        folder,
        filename,
        base64Data,
        true
      );
      await archiveSavedFile(
        {
          filename,
          folder,
          folderPath,
          mimeType,
          isBase64: true,
          sizeBytes: blob.size,
          nativeLocation,
        },
        base64Data
      );

      if (options?.shareAfterSave && !options?.silent) {
        await shareCapacitorBinaryFile(base64Data, filename, options.title, options.text);
      }
      return true;
    }

    const linkedFolderName = await writeToLinkedWebFolder(folderPath, filename, blob);
    await archiveSavedFile(
      {
        filename,
        folder,
        folderPath,
        mimeType,
        isBase64: true,
        sizeBytes: blob.size,
        linkedFolderName,
      },
      base64Data
    );
  } catch (err) {
    console.warn('App folder blob save warning:', err);
  }

  if (options?.silent || options?.skipBrowserDownload) {
    return true;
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

/**
 * Save a jsPDF document directly into the dedicated app folder (Estratti_Conto, Report_PDF, or Documenti)
 * on Android phone storage & IndexedDB archive, plus browser download on Web.
 */
export function savePdfDocument(
  doc: PdfDocLike,
  filename: string,
  options?: { folder?: AppFolderCategory; shareAfterSave?: boolean; skipBrowserDownload?: boolean }
): void {
  const folder = options?.folder || inferAppFolderCategory(filename);
  const folderPath = APP_FOLDERS[folder];

  try {
    const dataUri = doc.output('datauristring');
    const base64Data = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
    const pdfBlob = base64ToBlob(base64Data, 'application/pdf');

    if (isCapacitorNative()) {
      void (async () => {
        const nativeLocation = await writeToCapacitorAppFolders(
          folder,
          filename,
          base64Data,
          true
        );
        await archiveSavedFile(
          {
            filename,
            folder,
            folderPath,
            mimeType: 'application/pdf',
            isBase64: true,
            sizeBytes: pdfBlob.size,
            nativeLocation,
          },
          base64Data
        );

        if (options?.shareAfterSave) {
          await shareCapacitorBinaryFile(base64Data, filename, filename, `MyFinance Pro - ${filename}`);
        }
      })();
      return;
    }

    void (async () => {
      const linkedFolderName = await writeToLinkedWebFolder(folderPath, filename, pdfBlob);
      await archiveSavedFile(
        {
          filename,
          folder,
          folderPath,
          mimeType: 'application/pdf',
          isBase64: true,
          sizeBytes: pdfBlob.size,
          linkedFolderName,
        },
        base64Data
      );
    })();
  } catch (err) {
    console.warn('Fallback to doc.save for PDF:', err);
  }

  if (!options?.skipBrowserDownload) {
    doc.save(filename);
  }
}

/**
 * Opens, downloads, or shares a previously saved file from the app folders archive
 */
export async function openOrShareSavedFile(
  entry: SavedAppFileEntry
): Promise<{ ok: boolean; method: 'share' | 'download' | 'error' }> {
  try {
    let payload = await loadFromIndexedDB<string>(`saved_file_${entry.id}`);

    if (!payload && isCapacitorNative()) {
      const fullPath = `${entry.folderPath}/${entry.filename}`;
      for (const dir of [Directory.Documents, Directory.Data, Directory.External]) {
        try {
          const readRes = await Filesystem.readFile({
            path: fullPath,
            directory: dir,
            ...(entry.isBase64 ? {} : { encoding: Encoding.UTF8 }),
          });
          if (typeof readRes.data === 'string' && readRes.data.length > 0) {
            payload = readRes.data;
            break;
          }
        } catch {
          // try next directory
        }
      }
    }

    if (!payload) {
      return { ok: false, method: 'error' };
    }

    if (isCapacitorNative()) {
      if (entry.isBase64) {
        const res = await shareCapacitorBinaryFile(payload, entry.filename, entry.filename);
        return { ok: res.shared || Boolean(res.cancelled), method: 'share' };
      }
      const written = await Filesystem.writeFile({
        path: entry.filename,
        data: payload,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: entry.filename,
        text: `MyFinance Pro - ${entry.filename}`,
        url: written.uri,
        dialogTitle: entry.filename,
      });
      return { ok: true, method: 'share' };
    }

    const blob = entry.isBase64
      ? base64ToBlob(payload, entry.mimeType || 'application/octet-stream')
      : new Blob([payload], { type: entry.mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = entry.filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
    return { ok: true, method: 'download' };
  } catch (err) {
    console.warn('Error opening saved file:', err);
    return { ok: false, method: 'error' };
  }
}

export async function readSavedTextFileContent(
  entry: SavedAppFileEntry
): Promise<string | null> {
  const payload = await loadFromIndexedDB<string>(`saved_file_${entry.id}`);
  if (payload && !entry.isBase64) return payload;
  if (payload && entry.isBase64) {
    try {
      return await base64ToBlob(payload, entry.mimeType).text();
    } catch {
      return null;
    }
  }
  if (isCapacitorNative()) {
    const fullPath = `${entry.folderPath}/${entry.filename}`;
    for (const dir of [Directory.Documents, Directory.Data, Directory.External]) {
      try {
        const readRes = await Filesystem.readFile({
          path: fullPath,
          directory: dir,
          encoding: Encoding.UTF8,
        });
        if (typeof readRes.data === 'string') return readRes.data;
      } catch {
        // continue
      }
    }
  }
  return null;
}

export async function deleteSavedAppFile(entry: SavedAppFileEntry): Promise<SavedAppFileEntry[]> {
  const remaining = getSavedAppFiles().filter((item) => item.id !== entry.id);
  setSavedAppFilesIndex(remaining);
  await deleteFromIndexedDB(`saved_file_${entry.id}`);

  if (isCapacitorNative()) {
    const fullPath = `${entry.folderPath}/${entry.filename}`;
    for (const dir of [Directory.Documents, Directory.Data, Directory.External]) {
      try {
        await Filesystem.deleteFile({ path: fullPath, directory: dir });
      } catch {
        // ignore if absent in this directory
      }
    }
  }
  return remaining;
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
