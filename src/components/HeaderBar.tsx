import { useRef } from 'react';
import type { Category } from '../engine';

interface HeaderBarProps {
  category: Category;
  raceName: string;
  onExportBundle: () => void;
  onExportResultsJson: () => void;
  onExportCsv: () => void;
  onImportFile: (file: File) => void;
  statusMessage: { tone: 'info' | 'error'; text: string } | null;
  onDismissStatus: () => void;
}

export function HeaderBar({
  category,
  raceName,
  onExportBundle,
  onExportResultsJson,
  onExportCsv,
  onImportFile,
  statusMessage,
  onDismissStatus,
}: HeaderBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="sticky top-0 z-30 border-b border-carbon-700/80 bg-carbon-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-apex/50 bg-gradient-to-br from-apex/25 to-carbon-900 shadow-sm">
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-apex" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 18L10 6l5 8 5-9" />
              <circle cx="20" cy="5" r="2" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-carbon-100">
                APEX <span className="text-apex">STRATEGY</span>
              </h1>
              <span
                className={`chip ${
                  category === 'F1'
                    ? 'border-apex/50 bg-apex/15 text-red-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                {category}
              </span>
              <span className="hidden text-xs text-carbon-400 sm:inline">· {raceName}</span>
            </div>
            <p className="text-[11px] text-carbon-400">
              Interactive F1 &amp; GT3 Race Strategy &amp; Telemetry Simulator
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportFile(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
            title="Import a strategy or full session bundle from JSON"
          >
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 3v10m0 0l-3.5-3.5M10 13l3.5-3.5M4 16h12" />
            </svg>
            Import JSON
          </button>
          <button
            type="button"
            className="btn"
            onClick={onExportBundle}
            title="Download race config and both strategies as JSON"
          >
            Export Plan
          </button>
          <button
            type="button"
            className="btn"
            onClick={onExportResultsJson}
            title="Download full simulation telemetry as JSON"
          >
            Results JSON
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onExportCsv}
            title="Download lap-by-lap telemetry for both strategies as CSV"
          >
            Export CSV
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`border-t px-4 py-1.5 text-xs ${
            statusMessage.tone === 'error'
              ? 'border-red-500/40 bg-red-950/60 text-red-200'
              : 'border-stratA/30 bg-stratA/10 text-cyan-100'
          }`}
        >
          <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-2">
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={onDismissStatus}
              className="rounded px-1.5 py-0.5 text-[11px] opacity-80 hover:bg-white/10 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
