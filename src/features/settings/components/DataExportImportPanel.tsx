import {
  Clock,
  Database,
  Download,
  FileText,
  FileSpreadsheet,
  HardDriveDownload,
  HardDriveUpload,
  Loader2,
} from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useDataExportImport } from '@/features/settings/hooks/useDataExportImport';

const DataExportImportPanel = () => {
  const { t } = useTranslation();
  const {
    exporting,
    importing,
    exportData,
    exportBackup,
    restoreBackup,
  } = useDataExportImport();

  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleExportClick = (dataType: 'tasks' | 'sessions' | 'stats', format: 'csv' | 'pdf') => {
    void exportData(dataType, format);
  };

  const handleBackupSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await restoreBackup(file);
  };

  // Rework: text buttons in the accent color (no fills, no borders, no motion)
  const secondaryBtn = "inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[17px] font-semibold tracking-tight text-(--accent-primary) disabled:opacity-50";
  const groupClass = "overflow-hidden rounded-3xl border border-(--text-primary)/15";
  const captionClass = "mb-2 px-1 text-[15px] font-semibold tracking-tight text-(--text-secondary)";

  return (
    <div className="space-y-6">
      {/* Export Section */}
      <div>
        <h4 className={captionClass}>{t('dataTransfer.exportTitle')}</h4>
        <div className={`grid grid-cols-1 divide-y divide-(--text-primary)/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0 ${groupClass}`}>
          {/* Tasks */}
          <div className="flex items-center justify-between gap-2 px-5 py-4 sm:flex-col sm:items-center sm:justify-center">
            <div className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-primary)">
              <FileText size={18} className="text-(--text-secondary)" />
              {t('dataTransfer.tasks')}
            </div>
            <button
              onClick={() => handleExportClick('tasks', 'csv')}
              disabled={exporting}
              className={secondaryBtn}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>

          {/* Sessions */}
          <div className="flex items-center justify-between gap-2 px-5 py-4 sm:flex-col sm:items-center sm:justify-center">
            <div className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-primary)">
              <Clock size={18} className="text-(--text-secondary)" />
              {t('dataTransfer.sessions')}
            </div>
            <button
              onClick={() => handleExportClick('sessions', 'csv')}
              disabled={exporting}
              className={secondaryBtn}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>

          {/* Stats */}
          <div className="flex items-center justify-between gap-2 px-5 py-4 sm:flex-col sm:items-center sm:justify-center">
            <div className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-(--text-primary)">
              <Database size={18} className="text-(--text-secondary)" />
              {t('dataTransfer.stats')}
            </div>
            <button
              onClick={() => handleExportClick('stats', 'csv')}
              disabled={exporting}
              className={secondaryBtn}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>
        </div>
      </div>

      {/* Backup / Restore Section */}
      <div>
        <h4 className={captionClass}>{t('dataTransfer.backupTitle')}</h4>
        <div className={`flex flex-wrap items-center gap-2 px-3 py-3 ${groupClass}`}>
          <button
            onClick={() => void exportBackup()}
            disabled={exporting}
            className={secondaryBtn}
          >
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <HardDriveDownload size={14} />}
            {t('dataTransfer.downloadBackup')}
          </button>
          <button
            onClick={() => backupInputRef.current?.click()}
            disabled={importing}
            className={secondaryBtn}
          >
            {importing ? <Loader2 size={14} className="animate-spin" /> : <HardDriveUpload size={14} />}
            {t('dataTransfer.restoreBackup')}
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupSelected}
            className="hidden"
          />
        </div>
        <p className="mt-2 px-1 text-[13px] tracking-tight text-(--text-secondary)">
          {t('dataTransfer.backupHint')}
        </p>
      </div>
    </div>
  );
};

export default DataExportImportPanel;
