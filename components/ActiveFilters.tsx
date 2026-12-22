import React from 'react';
import { CalendarDays, CircleDot, MapPin, User, X } from 'lucide-react';
import { type EventFilters } from '../types';
import { shortCategoryLabel } from '../constants/categories';
import { rangeLabel } from '../utils/dateFilter';
import CategoryIcon from './CategoryIcon';
import { type Submitter } from './EventFilters';

interface ActiveFiltersProps {
  filters: EventFilters;
  onChange: (filters: EventFilters) => void;
  submitters: Submitter[];
  /** Phones: the category is picked in Filters, so it is listed here too */
  showCategory: boolean;
}

/** The filters that are on, each with a button that takes just that one off */
const ActiveFilters: React.FC<ActiveFiltersProps> = ({ filters, onChange, submitters, showCategory }) => {
  const iconClass = 'w-3.5 h-3.5 shrink-0';
  const chips: Array<{ key: string; label: string; icon: React.ReactNode; without: EventFilters }> = [];
  if (showCategory && filters.category) {
    chips.push({
      key: 'category', label: shortCategoryLabel(filters.category),
      icon: <CategoryIcon category={filters.category} className={iconClass} />, without: { ...filters, category: undefined }
    });
  }
  if (filters.dateRange) {
    chips.push({ key: 'dates', label: rangeLabel(filters.dateRange), icon: <CalendarDays className={iconClass} aria-hidden="true" />, without: { ...filters, dateRange: undefined } });
  }
  if (filters.status) {
    chips.push({
      key: 'status', label: filters.status === 'draft' ? 'Pending review' : 'Published',
      icon: <CircleDot className={iconClass} aria-hidden="true" />, without: { ...filters, status: undefined }
    });
  }
  if (filters.location) {
    chips.push({ key: 'location', label: filters.location, icon: <MapPin className={iconClass} aria-hidden="true" />, without: { ...filters, location: undefined } });
  }
  if (filters.submitterEmail) {
    const email = filters.submitterEmail.toLowerCase();
    chips.push({
      key: 'submitter', label: submitters.find((s) => s.email.toLowerCase() === email)?.name ?? filters.submitterEmail,
      icon: <User className={iconClass} aria-hidden="true" />, without: { ...filters, submitterEmail: undefined }
    });
  }
  if (chips.length === 0) return null;

  return (
    <ul aria-label="Filters that are on" className="w-full flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <li key={chip.key} className="max-w-full">
          <button
            type="button"
            onClick={() => onChange(chip.without)}
            aria-label={`Remove filter: ${chip.label}`}
            title="Remove this filter"
            className="max-w-full min-h-0 h-9 sm:h-7 inline-flex items-center gap-1.5 pl-2 pr-1.5 rounded border border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-brand-400 dark:hover:border-brand-500 transition-colors"
          >
            {chip.icon}
            <span className="truncate">{chip.label}</span>
            <X className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
};

export default ActiveFilters;
