import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shortCategoryLabel } from '../constants/categories';
import { useCategories } from '../contexts/CategoriesContext';
import { getCategoryIconColor } from './WeekView';
import CategoryIcon from './CategoryIcon';

interface CategoryPillsProps {
  selected?: string;
  onSelect: (category: string | undefined) => void;
  className?: string;
}

const pillClass = (active: boolean) =>
  `flex-shrink-0 inline-flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
    active
      ? 'bg-brand-600 text-white shadow-sm'
      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
  }`;

const FADE = {
  both: '[mask-image:linear-gradient(to_right,transparent,#000_2.5rem,#000_calc(100%-2.5rem),transparent)]',
  left: '[mask-image:linear-gradient(to_right,transparent,#000_2.5rem)]',
  right: '[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]'
};

/**
 * Quick category filter: one compact row of short names (full names in the tooltip). When it doesn't
 * fit it scrolls sideways, with an arrow at each end that has more (a mouse has no sideways swipe)
 */
const CategoryPills: React.FC<CategoryPillsProps> = ({ selected, onSelect, className = '' }) => {
  const { categories } = useCategories();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  // Fade an edge, and give it an arrow, only while some categories are hidden there
  useEffect(() => {
    const scroller = scrollerRef.current;
    const row = rowRef.current;
    if (!scroller || !row) return;
    const update = () => {
      const left = scroller.scrollLeft > 1;
      const right = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
      setMore((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    observer.observe(row);
    return () => {
      scroller.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [categories.length]);

  // The category picked is in sight, also when it comes from the address or was half hidden
  useEffect(() => {
    const scroller = scrollerRef.current;
    const pill = scroller?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!scroller || !pill) return;
    const from = pill.offsetLeft - 40;
    const to = pill.offsetLeft + pill.offsetWidth + 40;
    if (from < scroller.scrollLeft) scroller.scrollTo({ left: Math.max(0, from) });
    else if (to > scroller.scrollLeft + scroller.clientWidth) scroller.scrollTo({ left: to - scroller.clientWidth });
  }, [selected, categories.length]);

  const scrollBy = (direction: 1 | -1) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollBy({ left: direction * scroller.clientWidth * 0.7, behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  // For the mouse only: the keyboard moves through the categories themselves, which scroll into view
  const arrow = (side: 'left' | 'right') => {
    const Icon = side === 'left' ? ChevronLeft : ChevronRight;
    return more[side] && (
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        title={side === 'left' ? 'Previous categories' : 'More categories'}
        onClick={() => scrollBy(side === 'left' ? -1 : 1)}
        className={`absolute top-1/2 -translate-y-1/2 ${side === 'left' ? 'left-1' : 'right-1'} min-w-0 min-h-0 w-7 h-8 flex items-center justify-center rounded bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:text-brand-600 hover:bg-brand-50 dark:hover:text-brand-300 dark:hover:bg-slate-700 transition-colors`}
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  };
  const fade = more.left && more.right ? FADE.both : more.left ? FADE.left : more.right ? FADE.right : '';

  return (
    <div className={`relative min-w-0 min-h-10 sm:h-10 py-1 sm:py-0 flex items-center px-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 ${className}`}>
      <div
        ref={scrollerRef}
        className={`relative min-w-0 w-full overflow-x-auto no-scrollbar touch-pan-x ${fade}`}
        role="group"
        aria-label="Filter by category"
      >
        <div ref={rowRef} className="flex w-max items-center gap-0.5">
          <button type="button" onClick={() => onSelect(undefined)} aria-pressed={!selected} className={pillClass(!selected)}>
            All
          </button>
          {categories.map((cat) => {
            const isSelected = selected === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => onSelect(isSelected ? undefined : cat.name)}
                aria-pressed={isSelected}
                title={cat.name}
                className={pillClass(isSelected)}
              >
                <CategoryIcon
                  category={cat.name}
                  className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : getCategoryIconColor(cat.name)}`}
                />
                {shortCategoryLabel(cat.name)}
              </button>
            );
          })}
        </div>
      </div>
      {arrow('left')}
      {arrow('right')}
    </div>
  );
};

export default CategoryPills;
