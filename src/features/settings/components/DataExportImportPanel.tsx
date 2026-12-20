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

  const btnClass = "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all active:scale-95";
  const secondaryBtn = `${btnClass} border-ui border-(--border-primary) text-(--text-primary) hover:bg-(--bg-secondary)/50`;

  return (
    <div className="space-y-6">
      {/* Export Section */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Download size={18} className="text-(--accent-primary)" />
          <h4 className="text-sm font-bold text-(--text-primary)">{t('dataTransfer.exportTitle')}</h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Tasks */}
          <div className="border-ui border-(--border-primary) rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-(--text-secondary)">
              <FileText size={14} />
              {t('dataTransfer.tasks')}
            </div>
            <button
              onClick={() => handleExportClick('tasks', 'csv')}
              disabled={exporting}
              className={secondaryBtn + ' w-full justify-center'}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>

          {/* Sessions */}
          <div className="border-ui border-(--border-primary) rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-(--text-secondary)">
              <Clock size={14} />
              {t('dataTransfer.sessions')}
            </div>
            <button
              onClick={() => handleExportClick('sessions', 'csv')}
              disabled={exporting}
              className={secondaryBtn + ' w-full justify-center'}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>

          {/* Stats */}
          <div className="border-ui border-(--border-primary) rounded-xl p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-(--text-secondary)">
              <Database size={14} />
              {t('dataTransfer.stats')}
            </div>
            <button
              onClick={() => handleExportClick('stats', 'csv')}
              disabled={exporting}
              className={secondaryBtn + ' w-full justify-center'}
            >
              {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              CSV
            </button>
          </div>
        </div>
      </div>

      {/* Backup / Restore Section */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Database size={18} className="text-(--accent-primary)" />
          <h4 className="text-sm font-bold text-(--text-primary)">{t('dataTransfer.backupTitle')}</h4>
        </div>
        <div className="flex flex-wrap gap-3">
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
        <p className="text-xs text-(--text-secondary) mt-2">
          {t('dataTransfer.backupHint')}
        </p>
      </div>
    </div>
  );
};

export default DataExportImportPanel;
