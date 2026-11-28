import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  HardDrive,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useLibrary } from '../hooks/useLibrary';
import { useToast } from '../hooks/useToast';
import {
  APP_VERSION,
  clearAllUserData,
  exportImagesArchiveZip,
  exportLibraryJson,
  getStorageStats,
  importLibraryJson,
} from '../services/importExportService';
import {
  detectLocalMigrationStatus,
  LocalMigrationStatus,
  migrateLocalToCloud,
} from '../services/migrationService';
import {
  CardDensity,
  MigrationReport,
  SortOption,
  StorageStats,
  ViewMode,
} from '../types';
import { getSupabaseEnvConfig } from '../utils/env';
import { formatBytes } from '../utils/format';
import { validateImportPayload } from '../utils/validation';

export function Settings() {
  const {
    activeBookmarks,
    trashedBookmarks,
    collections,
    settings,
    syncStatus,
    syncNow,
    updateSettings,
    refresh,
  } = useLibrary();
  const { showToast } = useToast();
  const envConfig = getSupabaseEnvConfig();

  const [stats, setStats] = useState<StorageStats | null>(null);
  const [migrationStatus, setMigrationStatus] = useState<LocalMigrationStatus | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationReport, setMigrationReport] = useState<MigrationReport | null>(null);
  const [includeImagesInJson, setIncludeImagesInJson] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [pendingImportRaw, setPendingImportRaw] = useState<unknown | null>(null);
  const [pendingImportSummary, setPendingImportSummary] = useState<{
    bookmarks: number;
    collections: number;
    images: number;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const refreshStats = async () => {
    const [next, mig] = await Promise.all([getStorageStats(), detectLocalMigrationStatus()]);
    setStats(next);
    setMigrationStatus(mig);
  };

  useEffect(() => {
    void refreshStats();
  }, [activeBookmarks.length, trashedBookmarks.length, collections.length]);

  const handleMigrateToCloud = async (retryOnlyIds?: string[]) => {
    setMigrating(true);
    try {
      const report = await migrateLocalToCloud(retryOnlyIds ? { retryOnlyIds } : undefined);
      setMigrationReport(report);
      await refresh();
      await refreshStats();
      if (report.failedRecords === 0) {
        showToast(
          `Migrated ${report.successfulRecords} records (${report.uploadedImages} images) to Supabase.`,
          'success'
        );
      } else {
        showToast(
          `Migrated ${report.successfulRecords} records, ${report.failedRecords} failed.`,
          'warning'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Migration failed.', 'error');
    } finally {
      setMigrating(false);
    }
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    setExporting(true);
    try {
      const payload = await exportLibraryJson({
        includeUploadedImages: includeImagesInJson,
      });
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `savealink-backup-${dateStr}.json`);
      showToast('JSON backup exported.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportImagesZip = async () => {
    setExporting(true);
    try {
      const { blob, count } = await exportImagesArchiveZip();
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `savealink-images-${dateStr}.zip`);
      showToast(`Exported image archive (${count} items).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleSelectImportFile = async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validation = validateImportPayload(parsed);
      if (!validation.valid || !validation.payload) {
        setImportError(validation.error ?? 'Invalid JSON backup structure.');
        return;
      }
      setPendingImportRaw(parsed);
      setPendingImportSummary({
        bookmarks: validation.payload.bookmarks.length,
        collections: validation.payload.collections.length,
        images: validation.payload.embeddedImages?.length ?? 0,
      });
    } catch {
      setImportError('Could not read file. Make sure it is a valid savealink JSON backup.');
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImportRaw) return;
    try {
      const summary = await importLibraryJson(pendingImportRaw, importMode);
      await refresh();
      await refreshStats();
      setPendingImportRaw(null);
      setPendingImportSummary(null);
      showToast(
        `Imported ${summary.bookmarksAdded} bookmarks, ${summary.collectionsImported} collections (${summary.bookmarksSkippedDuplicates} duplicates skipped).`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-[26px] sm:text-[28px] font-bold text-slate-900 dark:text-white tracking-[-0.025em] leading-tight text-balance">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Customize your workspace, manage local browser storage, and back up your library.
        </p>
      </div>

      {/* Display preferences */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-4">
        <div>
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Display preferences
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Set default layout, sorting, and card density across your library.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="settings-default-view"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Default view
            </label>
            <select
              id="settings-default-view"
              value={settings.defaultView}
              onChange={(e) => void updateSettings({ defaultView: e.target.value as ViewMode })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="grid">Grid</option>
              <option value="list">List</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-default-sort"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Default sorting
            </label>
            <select
              id="settings-default-sort"
              value={settings.defaultSort}
              onChange={(e) => void updateSettings({ defaultSort: e.target.value as SortOption })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="alpha-asc">Alphabetical A–Z</option>
              <option value="alpha-desc">Alphabetical Z–A</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-card-density"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Card density
            </label>
            <select
              id="settings-card-density"
              value={settings.cardDensity}
              onChange={(e) =>
                void updateSettings({ cardDensity: e.target.value as CardDensity })
              }
              className="w-full px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              <option value="comfortable">Comfortable</option>
              <option value="compact">Compact</option>
            </select>
          </div>
        </div>
      </section>

      {/* Data Backup & Restore */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-5">
        <div>
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Backup &amp; Restore
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Export your entire library to JSON or download uploaded images in a ZIP archive.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            id="embed-images-checkbox"
            type="checkbox"
            checked={includeImagesInJson}
            onChange={(e) => setIncludeImagesInJson(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <label htmlFor="embed-images-checkbox" className="cursor-pointer">
            Embed uploaded image files inside JSON backup (for full 1-file restore)
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white shadow-[0_1px_2px_rgba(79,70,229,0.25)] transition-all duration-150"
          >
            <Download className="w-4 h-4" />
            Export JSON backup
          </button>

          <button
            type="button"
            onClick={() => void handleExportImagesZip()}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Archive className="w-4 h-4" />
            Export images (ZIP)
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer">
            <Upload className="w-4 h-4" />
            Restore / Import JSON
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                void handleSelectImportFile(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {importError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
          >
            {importError}
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-red-600 dark:text-red-400">Clear all local data</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Removes all bookmarks, collections, tags, and uploaded images from this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium rounded-xl border border-red-200 dark:border-red-900 bg-red-50/90 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            Clear all data
          </button>
        </div>
      </section>

      {/* Cloud Sync & Local-to-Cloud Migration */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cloud className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                Cloud Storage &amp; Sync (Supabase)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {envConfig.isConfigured
                  ? `Connected to ${envConfig.url} · Status: ${syncStatus.state}`
                  : `Missing ${envConfig.missingVars.join(', ')} in .env — running in local-only mode.`}
              </p>
            </div>
          </div>

          {envConfig.isConfigured && (
            <button
              type="button"
              onClick={() => void syncNow().then(() => refreshStats())}
              disabled={syncStatus.state === 'syncing'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncStatus.state === 'syncing' ? 'animate-spin' : ''}`}
              />
              Sync now
            </button>
          )}
        </div>

        {migrationStatus?.hasLocalData && (
          <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                  Local IndexedDB data detected ({migrationStatus.unmigratedCount} items)
                </div>
                <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80">
                  {migrationStatus.localCollections} collections, {migrationStatus.localBookmarks}{' '}
                  bookmarks, and {migrationStatus.localImages} local images can be migrated to
                  Supabase without deleting your local copy.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleMigrateToCloud()}
                disabled={migrating || !envConfig.isConfigured}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shrink-0"
              >
                {migrating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                {migrating ? 'Migrating...' : 'Migrate to cloud'}
              </button>
            </div>
          </div>
        )}

        {migrationReport && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">
                Migration report
              </span>
              {migrationReport.failedRecords > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void handleMigrateToCloud(migrationReport.errors.map((e) => e.localId))
                  }
                  disabled={migrating}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 hover:bg-amber-200 font-medium"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry failed ({migrationReport.failedRecords})
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-slate-600 dark:text-slate-300">
              <div>Total: {migrationReport.totalRecords}</div>
              <div>Succeeded: {migrationReport.successfulRecords}</div>
              <div>Images: {migrationReport.uploadedImages}</div>
              <div>Skipped: {migrationReport.skippedDuplicates}</div>
              <div>Failed: {migrationReport.failedRecords}</div>
            </div>
            {migrationReport.errors.length > 0 && (
              <div className="pt-2 space-y-1 text-red-600 dark:text-red-400">
                {migrationReport.errors.map((err) => (
                  <div key={`${err.entityType}-${err.localId}`} className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      [{err.entityType}] {err.label}: {err.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Storage usage */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HardDrive className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Browser storage
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Stored records</div>
            <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {stats?.bookmarkCount ?? '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Uploaded images</div>
            <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {stats ? formatBytes(stats.estimatedImageBytes) : '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">IndexedDB usage</div>
            <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {stats ? formatBytes(stats.totalUsedBytes) : '—'}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Browser quota</div>
            <div className="mt-1 font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">
              {stats ? formatBytes(stats.totalQuotaBytes) : '—'}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          All data belongs exclusively to this browser and device via IndexedDB and is not automatically synchronized across devices. Export a JSON backup regularly to keep a portable copy.
        </p>
      </section>

      {/* About & Privacy */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Privacy &amp; About savealink
          </h2>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-2 leading-relaxed">
          <p className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            savealink · Version {APP_VERSION} · Local-first digital library
          </p>
          <p>
            savealink requires no account, password, or login. Your bookmarks, notes, tags, collections, and uploaded images stay inside your browser’s local IndexedDB storage.
          </p>
          <p>
            Note: When you fetch metadata for a new URL or display external website preview images and favicons, your browser contacts those external websites directly. Saved page HTML or scripts are never executed inside savealink.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingImportSummary)}
        title="Restore backup file?"
        description={
          pendingImportSummary
            ? `Validated backup containing ${pendingImportSummary.bookmarks} bookmarks, ${pendingImportSummary.collections} collections, and ${pendingImportSummary.images} embedded images.`
            : ''
        }
        confirmLabel="Apply import"
        onCancel={() => {
          setPendingImportRaw(null);
          setPendingImportSummary(null);
        }}
        onConfirm={() => void handleConfirmImport()}
      >
        <div className="space-y-2 text-sm">
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'merge'}
              onChange={() => setImportMode('merge')}
              className="mt-0.5 text-indigo-600"
            />
            <div>
              <div className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                Merge with existing data
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Keeps your current library and skips duplicate URLs.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            <input
              type="radio"
              name="import-mode"
              checked={importMode === 'replace'}
              onChange={() => setImportMode('replace')}
              className="mt-0.5 text-red-600"
            />
            <div>
              <div className="font-medium text-slate-900 dark:text-white">
                Replace existing data
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Clears current bookmarks and collections before restoring the backup.
              </div>
            </div>
          </label>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all savealink data?"
        description="This permanently deletes every bookmark, collection, tag, and uploaded image stored in this browser. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Yes, clear everything"
        destructive
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={async () => {
          await clearAllUserData();
          await refresh();
          await refreshStats();
          setConfirmClearOpen(false);
          showToast('All local data cleared.', 'info');
        }}
      />
    </div>
  );
}
