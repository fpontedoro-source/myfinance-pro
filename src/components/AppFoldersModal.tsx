import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Folder,
  FolderOpen,
  FolderPlus,
  FileText,
  FileSpreadsheet,
  FileJson,
  FileArchive,
  Download,
  Share2,
  Trash2,
  RotateCcw,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import {
  APP_FOLDERS,
  AppFolderCategory,
  SavedAppFileEntry,
  deleteSavedAppFile,
  getAppFoldersStatus,
  getSavedAppFiles,
  initializeAppFolders,
  isCapacitorNative,
  openOrShareSavedFile,
  readSavedTextFileContent,
} from '../utils/deviceStorage';
import {
  getAutoBackupSettings,
  isDirectoryPickerSupported,
  pickDirectoryHandle,
  saveAutoBackupSettings,
} from '../utils/autoBackup';
import { Language } from '../utils/translations';

interface AppFoldersModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast: (msg: string) => void;
  onRestoreJson?: (jsonData: unknown) => boolean;
  language: Language;
}

const FOLDER_KEYS: AppFolderCategory[] = [
  'backups',
  'statements',
  'reports',
  'csv',
  'documents',
];

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AppFoldersModal: React.FC<AppFoldersModalProps> = ({
  isOpen,
  onClose,
  onShowToast,
  onRestoreJson,
  language,
}) => {
  const [files, setFiles] = useState<SavedAppFileEntry[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<'ALL' | AppFolderCategory>('ALL');
  const [foldersStatus, setFoldersStatus] = useState(getAppFoldersStatus);
  const [linkedFolderName, setLinkedFolderName] = useState<string | undefined>(
    () => getAutoBackupSettings().directoryName
  );
  const [canPickDir, setCanPickDir] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isDe = language === 'de';
  const isEn = language === 'en';
  const isNative = isCapacitorNative();

  const refreshArchive = () => {
    setFiles(getSavedAppFiles());
    setFoldersStatus(getAppFoldersStatus());
    setLinkedFolderName(getAutoBackupSettings().directoryName);
  };

  useEffect(() => {
    if (!isOpen) return;
    setCanPickDir(!isCapacitorNative() && isDirectoryPickerSupported());
    refreshArchive();

    const handleUpdated = () => refreshArchive();
    window.addEventListener('myfinance:files-updated', handleUpdated);
    return () => window.removeEventListener('myfinance:files-updated', handleUpdated);
  }, [isOpen]);

  const folderCounts = useMemo(() => {
    const counts: Record<'ALL' | AppFolderCategory, number> = {
      ALL: files.length,
      backups: 0,
      statements: 0,
      reports: 0,
      csv: 0,
      documents: 0,
    };
    files.forEach((f) => {
      counts[f.folder] = (counts[f.folder] || 0) + 1;
    });
    return counts;
  }, [files]);

  const visibleFiles = useMemo(() => {
    if (selectedFolder === 'ALL') return files;
    return files.filter((f) => f.folder === selectedFolder);
  }, [files, selectedFolder]);

  if (!isOpen) return null;

  const getFolderLabel = (cat: AppFolderCategory): string => {
    if (cat === 'backups') return isDe ? 'Backups (.json)' : isEn ? 'Backups (.json)' : 'Backups (.json)';
    if (cat === 'statements') return isDe ? 'Kontoauszüge' : isEn ? 'Statements' : 'Estratti Conto';
    if (cat === 'reports') return isDe ? 'PDF-Berichte' : isEn ? 'PDF Reports' : 'Report PDF';
    if (cat === 'csv') return 'CSV / Excel';
    return isDe ? 'Dokumente' : isEn ? 'Documents' : 'Documenti';
  };

  const handleVerifyOrCreateFolders = async () => {
    setIsRefreshing(true);
    try {
      await initializeAppFolders();
      refreshArchive();
      onShowToast(
        isDe
          ? 'App-Ordner auf dem Gerät erstellt & überprüft!'
          : isEn
            ? 'App folders created & verified on device!'
            : 'Cartelle dedicate create e verificate sul dispositivo!'
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLinkDeviceFolder = async () => {
    try {
      const picked = await pickDirectoryHandle();
      if (!picked) return;
      const current = getAutoBackupSettings();
      saveAutoBackupSettings({
        ...current,
        destinationType: 'device_folder',
        directoryName: picked.name,
        customPath: `${picked.name}/MyFinance_Pro/Backups`,
      });
      await initializeAppFolders();
      refreshArchive();
      onShowToast(
        isDe
          ? `Ordner „${picked.name}/MyFinance_Pro“ verknüpft!`
          : isEn
            ? `Linked folder "${picked.name}/MyFinance_Pro"!`
            : `Cartella "${picked.name}/MyFinance_Pro" collegata!`
      );
    } catch {
      onShowToast(
        isDe
          ? 'Ordner konnte nicht verknüpft werden.'
          : isEn
            ? 'Could not link folder.'
            : 'Impossibile collegare la cartella.'
      );
    }
  };

  const handleOpenOrShare = async (entry: SavedAppFileEntry) => {
    const res = await openOrShareSavedFile(entry);
    if (res.ok) {
      if (res.method === 'download') {
        onShowToast(
          isDe
            ? `Datei geöffnet: ${entry.filename}`
            : isEn
              ? `Opened file: ${entry.filename}`
              : `File scaricato/aperto: ${entry.filename}`
        );
      }
    } else {
      onShowToast(
        isDe
          ? 'Datei im lokalen Archiv nicht mehr vorhanden.'
          : isEn
            ? 'File no longer available in local archive.'
            : 'File non più disponibile nell’archivio locale.'
      );
    }
  };

  const handleRestoreFile = async (entry: SavedAppFileEntry) => {
    if (!onRestoreJson) return;
    try {
      const text = await readSavedTextFileContent(entry);
      if (!text) {
        onShowToast(
          isDe
            ? 'Backup-Datei konnte nicht gelesen werden.'
            : isEn
              ? 'Could not read backup file.'
              : 'Impossibile leggere il file di backup.'
        );
        return;
      }
      const parsed = JSON.parse(text);
      const ok = onRestoreJson(parsed);
      if (ok) {
        onClose();
      }
    } catch {
      onShowToast(
        isDe
          ? 'Ungültiges Backup-JSON-Format.'
          : isEn
            ? 'Invalid JSON backup format.'
            : 'Formato file JSON non valido.'
      );
    }
  };

  const handleDelete = async (entry: SavedAppFileEntry) => {
    const next = await deleteSavedAppFile(entry);
    setFiles(next);
    onShowToast(
      isDe
        ? `Gelöscht: ${entry.filename}`
        : isEn
          ? `Deleted: ${entry.filename}`
          : `Eliminato: ${entry.filename}`
    );
  };

  const renderFileIcon = (entry: SavedAppFileEntry) => {
    const lower = entry.filename.toLowerCase();
    if (lower.endsWith('.json')) return <FileJson className="w-4 h-4 text-emerald-400" />;
    if (lower.endsWith('.csv')) return <FileSpreadsheet className="w-4 h-4 text-teal-400" />;
    if (lower.endsWith('.zip') || lower.endsWith('.html')) {
      return <FileArchive className="w-4 h-4 text-cyan-400" />;
    }
    return <FileText className="w-4 h-4 text-indigo-400" />;
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/90 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-3xl w-full max-w-lg md:max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center flex-shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-white truncate">
                {isDe
                  ? 'App-Ordner & Gespeicherte Dateien'
                  : isEn
                    ? 'App Folders & Saved Files'
                    : 'Cartelle App & File Salvati'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {isNative
                  ? 'Documenti/MyFinance_Pro/ (Backups · Estratti Conto · Report PDF)'
                  : linkedFolderName
                    ? `${linkedFolderName}/MyFinance_Pro/ · Archivio Locale`
                    : isDe
                      ? 'Dedizierte lokale Ordnerstruktur · Backups, Auszüge & PDFs'
                      : isEn
                        ? 'Dedicated local folder structure · Backups, Statements & PDFs'
                        : 'Cartelle dedicate sul dispositivo · Backups, Estratti Conto & PDF'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Folder Status & Link Actions */}
        <div className="p-3.5 bg-slate-950/60 border-b border-slate-800/80 space-y-2.5 flex-shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span className="font-semibold text-slate-200">
                {isNative
                  ? foldersStatus.publicDocumentsReady
                    ? isDe
                      ? 'Ordner aktiv: Dokumente/MyFinance_Pro'
                      : isEn
                        ? 'Active: Documents/MyFinance_Pro'
                        : 'Cartelle attive: Documenti/MyFinance_Pro'
                    : 'Memoria App: MyFinance_Pro/'
                  : linkedFolderName
                    ? `${linkedFolderName}/MyFinance_Pro/`
                    : isDe
                      ? 'Lokales App-Archiv aktiv'
                      : isEn
                        ? 'Local App Archive active'
                        : 'Archivio Locale App attivo'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {canPickDir && (
                <button
                  type="button"
                  onClick={handleLinkDeviceFolder}
                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>
                    {linkedFolderName
                      ? isDe
                        ? 'Ordner ändern'
                        : isEn
                          ? 'Change Folder'
                          : 'Cambia Cartella'
                      : isDe
                        ? 'Handy-Ordner wählen'
                        : isEn
                          ? 'Link Phone Folder'
                          : 'Collega Cartella Telefono'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleVerifyOrCreateFolders}
                disabled={isRefreshing}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-750 text-emerald-300 border border-slate-700 text-[11px] font-bold flex items-center gap-1 transition active:scale-95 disabled:opacity-50"
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>
                  {isDe ? 'Ordner prüfen' : isEn ? 'Verify Folders' : 'Crea/Verifica Cartelle'}
                </span>
              </button>
            </div>
          </div>

          {/* 5 Folders Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedFolder('ALL')}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition ${
                selectedFolder === 'ALL'
                  ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {isDe ? 'Alle' : isEn ? 'All' : 'Tutte'} ({folderCounts.ALL})
            </button>

            {FOLDER_KEYS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedFolder(cat)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border flex items-center gap-1 transition ${
                  selectedFolder === cat
                    ? 'bg-indigo-600/25 border-indigo-500/60 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <Folder className="w-3 h-3" />
                <span>{getFolderLabel(cat)}</span>
                <span className="opacity-75">({folderCounts[cat]})</span>
              </button>
            ))}
          </div>
        </div>

        {/* File List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {selectedFolder !== 'ALL' && (
            <div className="text-[10px] font-mono text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-1.5">
              {isNative
                ? `Documenti/${APP_FOLDERS[selectedFolder]}/`
                : linkedFolderName
                  ? `${linkedFolderName}/${APP_FOLDERS[selectedFolder]}/`
                  : `${APP_FOLDERS[selectedFolder]}/`}
            </div>
          )}

          {visibleFiles.length === 0 ? (
            <div className="p-6 text-center bg-slate-950/50 border border-dashed border-slate-800 rounded-2xl space-y-1.5">
              <Folder className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs font-semibold text-slate-300">
                {isDe
                  ? 'Noch keine Dateien in diesem Ordner'
                  : isEn
                    ? 'No files saved in this folder yet'
                    : 'Nessun file salvato in questa cartella'}
              </p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                {isDe
                  ? 'Backups, Kontoauszüge, PDF-Berichte und CSV-Exporte werden hier automatisch im passenden Ordner abgelegt.'
                  : isEn
                    ? 'Backups, account statements, PDF reports, and CSV exports are automatically organized into these folders when saved.'
                    : 'Ogni volta che crei un Backup, un Estratto Conto PDF, un Report o un file CSV, l’app lo salva automaticamente nella relativa cartella.'}
              </p>
            </div>
          ) : (
            visibleFiles.map((entry) => {
              const dateObj = new Date(entry.createdAt);
              const dateLabel = Number.isNaN(dateObj.getTime())
                ? entry.createdAt
                : `${dateObj.toLocaleDateString()} ${dateObj.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`;
              const isJsonBackup =
                entry.folder === 'backups' && entry.filename.toLowerCase().endsWith('.json');

              return (
                <div
                  key={entry.id}
                  className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-2.5 transition"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                      {renderFileIcon(entry)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        {entry.filename}
                      </div>
                      <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                        <span className="text-indigo-300 font-semibold">
                          {entry.folderPath}
                        </span>
                        <span>·</span>
                        <span>{formatFileSize(entry.sizeBytes)}</span>
                        <span>·</span>
                        <span>{dateLabel}</span>
                      </div>
                      {(entry.nativeLocation || entry.linkedFolderName) && (
                        <div className="text-[9px] text-emerald-400/90 font-mono truncate mt-0.5">
                          {entry.nativeLocation || `${entry.linkedFolderName}/${entry.folderPath}/${entry.filename}`}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 flex-shrink-0">
                    {isJsonBackup && onRestoreJson && (
                      <button
                        type="button"
                        onClick={() => handleRestoreFile(entry)}
                        title={isDe ? 'Wiederherstellen' : isEn ? 'Restore' : 'Ripristina'}
                        className="p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenOrShare(entry)}
                      title={
                        isNative
                          ? isDe
                            ? 'Teilen / Öffnen'
                            : isEn
                              ? 'Share / Open'
                              : 'Apri / Condividi'
                          : isDe
                            ? 'Herunterladen'
                            : isEn
                              ? 'Download'
                              : 'Scarica / Apri'
                      }
                      className="p-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 transition active:scale-95"
                    >
                      {isNative ? <Share2 className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(entry)}
                      title={isDe ? 'Löschen' : isEn ? 'Delete' : 'Elimina'}
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/25 transition active:scale-95"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 px-4">
          <span>
            {isDe
              ? `${files.length} Dateien in 5 App-Ordnern`
              : isEn
                ? `${files.length} files across 5 app folders`
                : `${files.length} file salvati nelle 5 cartelle dell’app`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white font-semibold"
          >
            {isDe ? 'Schließen' : isEn ? 'Close' : 'Chiudi'}
          </button>
        </div>
      </div>
    </div>
  );
};
