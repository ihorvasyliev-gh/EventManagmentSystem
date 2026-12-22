import React, { useCallback, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Grid, Calendar as CalendarIcon, List as ListIcon } from 'lucide-react';
import { type ViewMode } from '../../types';
import { APP_LOCALE } from '../../utils/date';
import MonthPicker from './MonthPicker';

interface CalendarHeaderProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  /** The month, or the week's dates */
  title: string;
  currentDate: Date;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  today: Date;
  /** Shows the month picked from the title's list of months */
  onJumpToMonth: (firstOfMonth: Date) => void;
}

const VIEWS = [
  ['grid', 'Month', Grid, 'M'],
  ['week', 'Week', CalendarIcon, 'W'],
  ['agenda', 'Agenda', ListIcon, 'A']
] as const;

/**
 * The period shown, previous / next / Today, and Month / Week / Agenda, in one row from tablets up.
 * On phones the views get a row of their own, with their names, so the period isn't cut short and
 * every button is a full 44px to tap.
 */
const CalendarHeader: React.FC<CalendarHeaderProps> = ({ viewMode, onViewModeChange, title, currentDate, onPrev, onNext, onToday, today, onJumpToMonth }) => {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const closePicker = useCallback(() => setIsPickerOpen(false), []);
  const titleRef = useRef<HTMLButtonElement>(null);
  return (
  <div className="px-3 pt-2 sm:px-4 sm:py-3 lg:px-6 flex flex-wrap sm:flex-nowrap items-center justify-between border-b border-slate-100 dark:border-slate-800 gap-x-2 gap-y-1 sm:gap-4">
    <h2 className="min-w-0 flex-1 flex text-sm min-[360px]:text-base sm:text-xl lg:text-2xl font-medium text-slate-900 dark:text-white">
      {/* The title opens the list of months: any month in two clicks */}
      <button
        ref={titleRef}
        type="button"
        onClick={() => setIsPickerOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isPickerOpen}
        title="Choose a month"
        className="group min-w-0 min-h-[44px] sm:min-h-0 -mx-1.5 px-1.5 sm:py-0.5 flex items-center gap-1 rounded-md text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <span className="truncate" aria-live="polite" aria-atomic="true">
          {viewMode === 'week' ? title : (
            <>
              {/* The full month where it fits beside the buttons */}
              <span className="min-[360px]:hidden">{currentDate.toLocaleString(APP_LOCALE, { month: 'short', year: 'numeric' })}</span>
              <span className="hidden min-[360px]:inline">{title}</span>
            </>
          )}
        </span>
        <ChevronDown data-print-hide className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200 transition-transform ${isPickerOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    </h2>
    {isPickerOpen && titleRef.current && (
      <MonthPicker anchor={titleRef.current} currentDate={currentDate} today={today} onPick={onJumpToMonth} onClose={closePicker} />
    )}
    <div data-print-hide className="flex items-center gap-1.5 sm:gap-3 shrink-0">
      <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
        <button
          type="button"
          onClick={onPrev}
          className="w-9 min-[360px]:w-11 h-11 sm:w-8 sm:h-8 min-w-0 min-h-0 flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm active:bg-white dark:active:bg-slate-700 rounded-md text-slate-600 dark:text-slate-300 transition-all"
          aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
        >
          <ChevronLeft className="h-5 w-5 sm:h-4 sm:w-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          className="w-9 min-[360px]:w-11 h-11 sm:w-8 sm:h-8 min-w-0 min-h-0 flex items-center justify-center hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm active:bg-white dark:active:bg-slate-700 rounded-md text-slate-600 dark:text-slate-300 transition-all"
          aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
        >
          <ChevronRight className="h-5 w-5 sm:h-4 sm:w-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={onToday}
        title="Go to today (T)"
        className="cta !text-xs !tracking-[0.06em] px-3 h-11 sm:h-8 min-h-0 rounded border border-brand-600 text-brand-600 hover:bg-brand-600 hover:text-white dark:border-brand-400 dark:text-brand-300 dark:hover:bg-brand-400 dark:hover:text-slate-900 transition-colors"
      >
        Today
      </button>
    </div>

    {/* Month / Week / Agenda, styled like the site's menu: the current view in raspberry, underlined */}
    <div data-print-hide className="flex w-full sm:w-auto shrink-0" role="group" aria-label="Calendar view">
      {VIEWS.map(([mode, label, Icon, key]) => (
        <button
          key={mode}
          type="button"
          onClick={() => onViewModeChange(mode)}
          aria-pressed={viewMode === mode}
          aria-keyshortcuts={key.toLowerCase()}
          title={`${label} view (${key})`}
          className={`relative flex-1 sm:flex-none h-11 sm:h-8 px-2 sm:px-3 min-w-0 min-h-0 flex items-center justify-center gap-1.5 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-current after:transition-opacity ${viewMode === mode ? 'text-brand-600 dark:text-brand-300 after:opacity-100' : 'text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-300 after:opacity-0'}`}
        >
          <Icon className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  </div>
  );
};

export default CalendarHeader;
