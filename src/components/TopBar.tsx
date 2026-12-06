import React from 'react';
import { Download, Plus, RefreshCw } from 'lucide-react';

export type WorkspaceTab = 'telemetry' | 'studio' | 'templates';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onPrimaryAction: () => void;
  isBusy?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onPrimaryAction,
  isBusy = false,
}) => {
  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'studio', label: 'Clothing Studio' },
    { id: 'telemetry', label: 'Asset Telemetry' },
    { id: 'templates', label: 'Template Cuts' },
  ];

  const actionMeta =
    activeTab === 'studio'
      ? { label: 'Export 585×559 PNG', icon: Download }
      : activeTab === 'telemetry'
        ? { label: 'Track Asset ID', icon: Plus }
        : { label: 'Sync Official ZIP', icon: RefreshCw };

  const ActionIcon = actionMeta.icon;

  return (
    <header className="h-16 border-b border-slate-800/90 bg-[#0D131F] px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: ZENDERBYTE Brand Logo & Lockup */}
      <button
        type="button"
        onClick={() => onSelectTab('studio')}
        className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg pr-1"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          className="w-9 h-9 shrink-0"
          aria-hidden="true"
        >
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="18"
            ry="18"
            fill="#141414"
            stroke="#38383a"
            strokeWidth="2"
          />
          <circle
            cx="32"
            cy="32"
            r="20"
            fill="none"
            stroke="#3b82f6"
            strokeWidth="4"
          />
        </svg>
        <span className="flex flex-col">
          <span className="font-display text-[17px] font-extrabold italic tracking-tight leading-none">
            <span className="text-white">ZENDER</span>
            <span className="text-blue-500">BYTE</span>
          </span>
          <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-slate-400 leading-none mt-1">
            Roblox Clothing Studio
          </span>
        </span>
      </button>

      {/* Zone 2: Clean single-line text navigation links */}
      <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Primary sections">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive
                  ? 'text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-blue-500"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary action button */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onPrimaryAction}
          disabled={isBusy}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <ActionIcon className={`w-3.5 h-3.5 ${isBusy && activeTab === 'templates' ? 'animate-spin' : ''}`} />
          <span>{actionMeta.label}</span>
        </button>
      </div>
    </header>
  );
};
