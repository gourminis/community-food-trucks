import React, { useState, useMemo } from 'react';
import {
  X, FileSpreadsheet, Download, Copy, CheckCircle2, Filter, Layers, SlidersHorizontal
} from 'lucide-react';
import {
  CrmContact,
  CRM_EXPORT_COLUMNS,
  generateCrmDelimitedExport
} from '../../services/masterCrmService';

interface CrmSpreadsheetExportModalProps {
  allContacts: CrmContact[];
  filteredContacts: CrmContact[];
  selectedContactIds: string[];
  onClose: () => void;
  titlePrefix?: string;
}

export const CrmSpreadsheetExportModal: React.FC<CrmSpreadsheetExportModalProps> = ({
  allContacts,
  filteredContacts,
  selectedContactIds,
  onClose,
  titlePrefix = 'master_crm'
}) => {
  const [rowScope, setRowScope] = useState<'FILTERED' | 'SELECTED' | 'ALL' | 'WITH_CATERING_LEADS' | 'WITH_FOLLOWED_TRUCKS'>(
    selectedContactIds.length > 0 ? 'SELECTED' : 'FILTERED'
  );
  const [expandMode, setExpandMode] = useState<'ONE_ROW_PER_CONTACT' | 'ONE_ROW_PER_CATERING_LEAD'>('ONE_ROW_PER_CONTACT');
  const [rawNumbersForFormulas, setRawNumbersForFormulas] = useState(true);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(
    CRM_EXPORT_COLUMNS.filter((c) => c.defaultSelected).map((c) => c.key)
  );
  const [copiedTsv, setCopiedTsv] = useState(false);

  const targetContacts = useMemo(() => {
    if (rowScope === 'SELECTED' && selectedContactIds.length > 0) {
      const set = new Set(selectedContactIds);
      return allContacts.filter((c) => set.has(c.id));
    }
    if (rowScope === 'WITH_CATERING_LEADS') {
      return allContacts.filter((c) => c.cateringLeadsCount > 0);
    }
    if (rowScope === 'WITH_FOLLOWED_TRUCKS') {
      return allContacts.filter((c) => c.followedTrucksCount > 0);
    }
    if (rowScope === 'ALL') {
      return allContacts;
    }
    return filteredContacts;
  }, [rowScope, allContacts, filteredContacts, selectedContactIds]);

  const applyPreset = (preset: 'FULL_360' | 'CATERING_BIDS' | 'FOLLOWED_TRUCKS' | 'MARKETING') => {
    if (preset === 'FULL_360') {
      setSelectedColumns(CRM_EXPORT_COLUMNS.map((c) => c.key));
    } else if (preset === 'CATERING_BIDS') {
      setSelectedColumns([
        'name',
        'email',
        'phone',
        'companyOrTruckName',
        'cateringLeadsCount',
        'wonBidsCount',
        'winningTruckNames',
        'totalWinningBidValue',
        'latestLeadSummary',
        'realizedPaidSpend',
        'lifetimeSpend',
        'adminNotes'
      ]);
    } else if (preset === 'FOLLOWED_TRUCKS') {
      setSelectedColumns([
        'name',
        'email',
        'phone',
        'vipTier',
        'followedTrucksCount',
        'followedTrucksList',
        'reviewsCount',
        'averageRatingGiven',
        'favoriteDish',
        'dietaryPreferences'
      ]);
    } else if (preset === 'MARKETING') {
      setSelectedColumns([
        'name',
        'email',
        'phone',
        'role',
        'vipTier',
        'location',
        'tags',
        'assignedDripSequence',
        'utmSource',
        'utmCampaign'
      ]);
    }
  };

  const toggleColumn = (key: string) => {
    if (selectedColumns.includes(key)) {
      if (selectedColumns.length > 1) {
        setSelectedColumns(selectedColumns.filter((k) => k !== key));
      }
    } else {
      setSelectedColumns([...selectedColumns, key]);
    }
  };

  const previewTsv = useMemo(() => {
    return generateCrmDelimitedExport(targetContacts.slice(0, 8), selectedColumns, {
      delimiter: '\t',
      rawNumbersForFormulas,
      expandMode
    });
  }, [targetContacts, selectedColumns, rawNumbersForFormulas, expandMode]);

  const previewRows = useMemo(() => {
    return previewTsv.split('\n').map((line) => line.split('\t'));
  }, [previewTsv]);

  const handleCopyTsvForGoogleSheets = async () => {
    const tsv = generateCrmDelimitedExport(targetContacts, selectedColumns, {
      delimiter: '\t',
      rawNumbersForFormulas,
      expandMode
    });
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 4000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = tsv;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 4000);
    }
  };

  const handleDownloadCsv = () => {
    const csv = generateCrmDelimitedExport(targetContacts, selectedColumns, {
      delimiter: ',',
      rawNumbersForFormulas,
      expandMode
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${titlePrefix}_google_sheets_export_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(targetContacts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${titlePrefix}_relational_crm_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-slate-50/90 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                Google Sheets &amp; Custom Data Manipulation Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize relational columns (catering leads, winning bids, followed trucks), preview rows, and export directly to Google Sheets CSV or TSV clipboard.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/40 dark:bg-slate-900">
          {/* 1. Scope & Row Granularity */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 shadow-xs">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">1. Contact Row Scope</label>
              <select
                value={rowScope}
                onChange={(e) => setRowScope(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="FILTERED">Current Filtered View ({filteredContacts.length} contacts)</option>
                {selectedContactIds.length > 0 && (
                  <option value="SELECTED">Checked / Selected Contacts ({selectedContactIds.length})</option>
                )}
                <option value="ALL">Entire CRM Directory ({allContacts.length} contacts)</option>
                <option value="WITH_CATERING_LEADS">
                  Only Contacts with Catering Leads ({allContacts.filter((c) => c.cateringLeadsCount > 0).length})
                </option>
                <option value="WITH_FOLLOWED_TRUCKS">
                  Only Contacts Following Trucks ({allContacts.filter((c) => c.followedTrucksCount > 0).length})
                </option>
              </select>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 shadow-xs">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">2. Relational Row Structure</label>
              <select
                value={expandMode}
                onChange={(e) => setExpandMode(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="ONE_ROW_PER_CONTACT">1 Row Per Contact (Aggregated Summary)</option>
                <option value="ONE_ROW_PER_CATERING_LEAD">1 Row Per Catering Lead &amp; Winning Bid (Detailed Breakdown)</option>
              </select>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 shadow-xs">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">3. Currency Formatting</label>
              <button
                type="button"
                onClick={() => setRawNumbersForFormulas(!rawNumbersForFormulas)}
                className="w-full py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-left flex items-center justify-between cursor-pointer"
              >
                <span className="text-slate-700 dark:text-slate-200">
                  {rawNumbersForFormulas ? 'Raw Numerals (3960.00 for SUM formulas)' : 'Formatted Currency ($3,960.00)'}
                </span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">Toggle</span>
              </button>
            </div>
          </div>

          {/* 2. Column Presets & Checkboxes */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Select Columns to Export ({selectedColumns.length} of {CRM_EXPORT_COLUMNS.length} selected)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset('FULL_360')}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  All 360° Columns
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('CATERING_BIDS')}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  Catering &amp; Winning Bids Preset
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('FOLLOWED_TRUCKS')}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-sky-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  Followed Trucks Preset
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('MARKETING')}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-purple-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                >
                  Marketing List Preset
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {CRM_EXPORT_COLUMNS.map((col) => {
                const checked = selectedColumns.includes(col.key);
                return (
                  <button
                    key={col.key}
                    type="button"
                    onClick={() => toggleColumn(col.key)}
                    className={`px-3 py-2 rounded-lg text-xs text-left border transition flex items-center justify-between cursor-pointer ${
                      checked
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-900 dark:text-white font-semibold'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate">{col.label}</span>
                    <span className={checked ? 'text-indigo-600 dark:text-indigo-400 font-bold ml-1' : 'text-slate-400 dark:text-slate-600 ml-1'}>
                      {checked ? '✓' : '+'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Live Spreadsheet Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Live Spreadsheet Preview (Showing first {Math.min(targetContacts.length, 8)} of {targetContacts.length} contacts)
              </span>
              <span className="font-mono">UTF-8 Tabular Output</span>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto max-h-64 shadow-xs">
              <table className="w-full text-left text-xs whitespace-nowrap font-mono tabular-nums">
                <thead className="bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                  <tr>
                    {(previewRows[0] || []).map((header, idx) => (
                      <th key={idx} className="px-3 py-2.5 font-bold border-r border-slate-200 dark:border-slate-800/80 last:border-r-0">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                  {previewRows.slice(1).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 border-r border-slate-100 dark:border-slate-800/40 last:border-r-0 max-w-xs truncate">
                          {cell || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-5 bg-slate-50/90 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Ready to export <strong className="text-slate-900 dark:text-white font-mono">{targetContacts.length}</strong> contact records with <strong className="text-slate-900 dark:text-white font-mono">{selectedColumns.length}</strong> relational columns.
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyTsvForGoogleSheets}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-2 cursor-pointer shadow-sm"
            >
              {copiedTsv ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedTsv ? 'Copied! Paste (Ctrl+V) into Google Sheets' : 'Copy TSV for Google Sheets'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download Google Sheets CSV (.csv)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="px-3.5 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition cursor-pointer shadow-xs"
            >
              Export JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
