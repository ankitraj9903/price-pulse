import React from 'react';
import { MessageSquare } from 'lucide-react';

export type NavTab = 'queue' | 'matches' | 'import' | 'sources';

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenAdvisor: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'queue', label: 'Pricing Queue' },
  { id: 'matches', label: 'Unit Matches' },
  { id: 'import', label: 'Import & Rules' },
  { id: 'sources', label: 'Sources & Alerts' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenAdvisor,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-wrap md:flex-nowrap items-center justify-between gap-x-8">
        <button
          type="button"
          onClick={() => onSelectTab('queue')}
          className="h-12 md:h-14 inline-flex items-center text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded"
        >
          Price Pulse
        </button>

        <nav
          aria-label="Primary"
          className="order-3 md:order-2 w-full md:w-auto flex items-center justify-between md:justify-center gap-2 md:gap-7 border-t border-slate-200 md:border-t-0 h-10 md:h-14"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`h-full inline-flex items-center px-1 md:px-0 text-[11px] sm:text-xs md:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  isActive
                    ? 'border-teal-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="order-2 md:order-3 h-12 md:h-14 flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenAdvisor}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700"
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span>Ask Advisor</span>
          </button>
        </div>
      </div>
    </header>
  );
};

