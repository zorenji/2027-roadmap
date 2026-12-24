import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { buildExportZip } from '../lib/csvExport';
import { fetchExportData } from '../lib/dataService';
import { formatIsoDate } from '../types/life';

export function ExportDataButton({ uid }: { uid: string }) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const zip = buildExportZip(await fetchExportData(uid));
      const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `horizon-2027-${formatIsoDate(new Date())}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      console.error(err);
      setError(
        navigator.onLine
          ? 'Could not download your data. Please try again.'
          : 'Connect to the internet to download your data.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => void handleExport()}
        disabled={exporting}
        className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
      >
        <FileDown className="w-4 h-4" />
        <span>{exporting ? 'Preparing download...' : 'Download my data (CSV)'}</span>
      </button>
      {error && (
        <p className="px-3 pb-1 text-[11px] text-[#B91C1C] dark:text-[#F87171]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
