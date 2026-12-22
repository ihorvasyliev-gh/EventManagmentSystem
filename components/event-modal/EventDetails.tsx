import React from 'react';
import { MapPin, Calendar as CalendarIcon, Download, Tag, User, Link2, Repeat, Maximize2, Mail } from 'lucide-react';
import type { Attachment, Event, EventHistoryEntry } from '../../types';
import { formatDate, formatTime, isSameDay, formatClock, APP_LOCALE } from '../../utils/date';
import { PosterDownloadButton } from '../PosterLightbox';
import EventHistory from '../EventHistory';
import { getCategoryColor } from '../WeekView';
import CategoryIcon from '../CategoryIcon';
import LinkedText from '../LinkedText';
import { isOnlinePlace, linkify } from '../../utils/linkify';
import AddToCalendarMenu from './AddToCalendarMenu';
import { eventContacts } from '../../utils/contacts';
import { describeRepeat } from '../../utils/repeat';
import { posterVariantUrl } from '../../utils/posterVariants';

interface EventDetailsProps {
  event: Event;
  attachments: Attachment[];
  history: EventHistoryEntry[];
  /** The other upcoming dates of a series */
  seriesDates: { upcoming: Event[]; more: number };
  onOpenPoster: () => void;
  /** Copies a link to the event (absent: no button) */
  onCopyLink?: () => void;
  calendarOpen: boolean;
  onToggleCalendar: () => void;
  onCloseCalendar: () => void;
  /** Shows another date of the series in this window */
  onOpenDate?: (occurrence: Event) => void;
}

const label = 'text-[11px] text-brand-600 dark:text-brand-300 font-bold uppercase tracking-[0.14em]';

/**
 * The event window's read-only view: the poster whole (beside the details on larger screens),
 * when, where and who to contact, details, add to calendar, history
 */
const EventDetails: React.FC<EventDetailsProps> = ({
  event, attachments, history, seriesDates, onOpenPoster, onCopyLink, calendarOpen, onToggleCalendar, onCloseCalendar, onOpenDate
}) => {
  // An online event, or one that gives its meeting's address, isn't a place on a map
  const placeHasLink = linkify(event.location).some((part) => part.href);
  const contacts = eventContacts(event).filter((c) => c.name || c.email);
  const hasMedia = !!event.posterUrl || attachments.length > 0;
  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 flex-wrap">
          {event.status === 'draft' && (
            <span
              title="Not published yet: only admins and the person who submitted it can see it"
              className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 rounded-full"
            >
              Pending review
            </span>
          )}
          {event.category && (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold rounded uppercase tracking-[0.12em] ${getCategoryColor(event.category)}`}>
              <CategoryIcon category={event.category} className="w-3.5 h-3.5 shrink-0" />
              {event.category}
            </span>
          )}
        </div>

        <div className="flex justify-between items-start gap-3">
          <h2 className={`min-w-0 text-2xl sm:text-[1.75rem] font-semibold leading-tight [overflow-wrap:anywhere] text-slate-900 dark:text-white`}>
            {event.title}
          </h2>
          {onCopyLink && (
            <button
              onClick={onCopyLink}
              className="shrink-0 -mt-1 p-2 text-slate-400 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 rounded-lg transition-all"
              title="Copy link to this event"
              aria-label="Copy link to this event"
            >
              <Link2 className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      <div className={hasMedia ? 'md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-6 md:items-start' : ''}>
        {/* Poster & Attachments: the poster whole, not cropped (flyers are mostly A4 upright) */}
        {hasMedia && (
          <div className="mb-6 md:mb-0 md:sticky md:top-0 rounded-xl overflow-hidden border border-slate-100 dark:border-slate-800">
            {event.posterUrl && (
              <div className="relative group bg-slate-50 dark:bg-slate-800/40">
                <button
                  type="button"
                  onClick={onOpenPoster}
                  className="block w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
                  aria-label="Open full poster"
                  title="Open full poster"
                >
                  {/* The light copy for the screen; the full poster opens large and downloads */}
                  <img
                    src={posterVariantUrl(event.posterUrl, 'screen')}
                    alt={event.title}
                    loading="lazy"
                    decoding="async"
                    className="block w-full h-auto max-h-[50vh] md:max-h-[65vh] object-contain mx-auto"
                  />
                </button>
                {/* Always shown (there is no hover on a phone): open the poster large, or save it */}
                <span className="pointer-events-none absolute top-2 right-2 p-2 rounded-full bg-white/90 dark:bg-slate-800/90 shadow-sm text-slate-700 dark:text-slate-200" aria-hidden="true">
                  <Maximize2 className="h-4 w-4" />
                </span>
                <PosterDownloadButton
                  url={event.posterUrl}
                  title={event.title}
                  className="absolute bottom-2 right-2 p-2 bg-white/90 dark:bg-slate-800/90 backdrop-blur rounded-full shadow-sm transition-all text-slate-700 dark:text-slate-200 hover:scale-105"
                />
              </div>
            )}
            {attachments.length > 0 && (
              <div className={`p-4 ${event.posterUrl ? 'border-t border-slate-100 dark:border-slate-800' : ''} bg-slate-50/50 dark:bg-slate-800/30`}>
                <h4 className={`${label} mb-2`}>Attachments</h4>
                <div className="grid gap-2">
                  {attachments.map((att, idx) => (
                    <a key={idx} href={att.url} download={att.name} className="flex items-center justify-between p-2.5 bg-white dark:bg-slate-700 rounded-lg border border-slate-100 dark:border-slate-600 hover:border-brand-200 transition-colors group">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">{att.name}</span>
                      <Download className="h-3.5 w-3.5 text-slate-400 group-hover:text-brand-500" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-6 min-w-0">
          {/* Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="flex items-center p-3 rounded-leaf-xs border border-slate-200 dark:border-slate-700">
              <CalendarIcon className="h-5 w-5 mr-3 text-brand-600 dark:text-brand-300 flex-shrink-0" />
              <div className="min-w-0">
                <p className={label}>Date & Time</p>
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 break-words">
                  {event.endDate && !isSameDay(event.date, event.endDate) ? (
                    <>
                      <span>{formatDate(event.date)} at {formatTime(event.date)}</span>
                      <span className="text-slate-400 dark:text-slate-500 mx-1.5 font-bold">→</span>
                      <span>{formatDate(event.endDate)} at {formatTime(event.endDate)}</span>
                    </>
                  ) : event.endDate ? (
                    <>
                      {formatDate(event.date)}, <span className="whitespace-nowrap">{formatTime(event.date)} – {formatTime(event.endDate)}</span>
                    </>
                  ) : (
                    <>
                      {formatDate(event.date)} at {formatTime(event.date)}
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center p-3 rounded-leaf-xs border border-slate-200 dark:border-slate-700">
              <MapPin className="h-5 w-5 mr-3 text-brand-600 dark:text-brand-300 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className={label}>Location</p>
                {placeHasLink || isOnlinePlace(event.location) ? (
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 [overflow-wrap:anywhere]"><LinkedText text={event.location} /></p>
                ) : (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`} target="_blank" rel="noopener noreferrer" title="Show on the map" className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 hover:underline underline-offset-2 break-words block">
                    {event.location}
                  </a>
                )}
              </div>
            </div>
            {contacts.length > 0 && (
              <div className="flex items-start p-3 rounded-leaf-xs border border-slate-200 dark:border-slate-700 sm:col-span-2">
                <User className="h-5 w-5 mr-3 mt-0.5 text-brand-600 dark:text-brand-300 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className={label}>{contacts.length === 1 ? 'Contact' : 'Contacts'}</p>
                  <ul className="mt-0.5 space-y-1">
                    {contacts.map((contact, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        {contact.name && <span className="font-semibold text-slate-700 dark:text-slate-200">{contact.name}</span>}
                        {contact.email && (
                          <a
                            href={`mailto:${contact.email}?subject=${encodeURIComponent(event.title)}`}
                            className="inline-flex items-center gap-1 min-w-0 text-brand-700 dark:text-brand-300 hover:underline [overflow-wrap:anywhere]"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {contact.email}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>

          {seriesDates.upcoming.length > 0 && (
            <div className="p-3 rounded-leaf-xs border border-slate-200 dark:border-slate-700">
              <p className={`${label} flex items-center gap-1.5`}>
                <Repeat className="h-3 w-3" /> Other upcoming dates
              </p>
              {describeRepeat(event.recurrence, event.date) && (
                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">{describeRepeat(event.recurrence, event.date)}</p>
              )}
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {seriesDates.upcoming.map((o) => (
                  <li key={o.instanceKey ?? o.date.getTime()}>
                    <button
                      type="button"
                      onClick={() => onOpenDate?.(o)}
                      disabled={!onOpenDate}
                      title="Show this date"
                      className="min-h-0 px-2 py-2 sm:py-1 rounded-lg bg-slate-50 dark:bg-slate-800 text-left text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums enabled:hover:bg-brand-50 enabled:hover:text-brand-700 dark:enabled:hover:bg-brand-950/50 dark:enabled:hover:text-brand-300 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                    {o.date.toLocaleDateString(APP_LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })} · {formatClock(o.date)}
                    {o.location?.trim() && o.location.trim() !== event.location?.trim() && (
                      <span className="font-normal text-slate-500 dark:text-slate-400"> · {o.location.trim()}</span>
                    )}
                    </button>
                  </li>
                ))}
                {seriesDates.more > 0 && (
                  <li className="px-1 py-1 text-xs text-slate-500 dark:text-slate-400">
                    +{seriesDates.more} more in the next 12 months
                  </li>
                )}
              </ul>
            </div>
          )}

          {event.tags && event.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {event.tags.map((tag, idx) => (
                <span key={idx} className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  <Tag className="w-3 h-3 mr-1.5 opacity-50" />
                  {tag}
                </span>
              ))}
            </div>
          )}

          <div className="prose prose-sm max-w-none text-slate-600 dark:text-slate-300">
            <p className="whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]"><LinkedText text={event.description} /></p>
          </div>

          <AddToCalendarMenu event={event} open={calendarOpen} onToggle={onToggleCalendar} onClose={onCloseCalendar} />

          {history.length > 0 && <EventHistory history={history} />}
        </div>
      </div>
    </div>
  );
};

export default EventDetails;
