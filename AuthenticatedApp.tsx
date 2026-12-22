import React, { useState, useEffect, useMemo, useCallback, Suspense, lazy } from 'react';
import Navbar from './components/Navbar';
import CalendarView from './components/CalendarView';
import LoginPage from './pages/LoginPage';
import SearchBar from './components/SearchBar';
import EventFiltersComponent, { type Submitter } from './components/EventFilters';
import CategoryPills from './components/CategoryPills';
import ActiveFilters from './components/ActiveFilters';
import SubmissionsBanner from './components/SubmissionsBanner';
import DigestChangedBanner from './components/DigestChangedBanner';
import WeeklyRoutineBanner from './components/WeeklyRoutineBanner';
import OfflineBanner from './components/OfflineBanner';
import AppFooter from './components/AppFooter';
import { CalendarDaySkeleton } from './components/SkeletonLoader';
import { useToast } from './contexts/ToastContext';
import { type Event, type EventFilters, UserRole } from './types';
import { filterEvents } from './utils/filterEvents';
import { paramsOfRange, rangeFromParams } from './utils/dateFilter';
import { replaceAddress } from './utils/backCloses';
import { eventNeighbours } from './utils/eventNeighbours';
import { expandRecurringEvents, getEventLocations, isRecurringEvent } from './utils/recurrence';
import { calculatePresetDateRange, formatLocalDate } from './utils/date';
import { groupDigestOccurrences } from './utils/digestGrouping';
import { activeRoutineTask, markRoutineDoneForDay, routineTaskForDay, type RoutineTask } from './utils/weeklyRoutine';
import BottomNavigation from './components/BottomNavigation';
import { useMedia } from './hooks/useMedia';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSession } from './hooks/useSession';
import { useEventsSync } from './hooks/useEventsSync';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import { useSubmitPage, isSubmitUrl } from './hooks/useSubmitPage';
import { useEventModal } from './hooks/useEventModal';
import { useEventActions } from './hooks/useEventActions';
import { useSubmissionActions } from './hooks/useSubmissionActions';
import { useDeepLinks, eventShareLink } from './hooks/useDeepLinks';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useChangeLogBadge } from './hooks/useChangeLogBadge';
import { useSentDigest } from './hooks/useSentDigest';
import { useReminderEmail } from './hooks/useReminderEmail';
import { useQuickDigestEmail } from './hooks/useQuickDigestEmail';
import { loadOrReload } from './utils/staleChunk';
import { usePreloadWindows } from './hooks/usePreloadWindows';

// Windows and pages load when first opened; after a deploy an old tab reloads instead of crashing
// `preload` fetches a window's files ahead of its first opening (see usePreloadWindows)
const lazyWithReload = <T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) =>
  Object.assign(lazy(() => loadOrReload(load)), { preload: (): Promise<unknown> => load() });

const EventModal = lazyWithReload(() => import('./components/EventModal'));
const ExportModal = lazyWithReload(() => import('./components/ExportModal'));
const SubmissionsModal = lazyWithReload(() => import('./components/SubmissionsModal'));
const FortnightlyBulletinModal = lazyWithReload(() => import('./components/FortnightlyBulletinModal'));
const SubmitEventPage = lazyWithReload(() => import('./pages/SubmitEventPage'));
const StaffModal = lazyWithReload(() => import('./components/StaffModal'));
const EmailRecipientsModal = lazyWithReload(() => import('./components/EmailRecipientsModal'));
const CategoriesModal = lazyWithReload(() => import('./components/CategoriesModal'));
const PasswordModal = lazyWithReload(() => import('./components/PasswordModal'));
const StatsModal = lazyWithReload(() => import('./components/StatsModal'));
const ChangeLogModal = lazyWithReload(() => import('./components/ChangeLogModal'));
const MyEventsModal = lazyWithReload(() => import('./components/MyEventsModal'));

// Opened many times a day by everyone: fetched as soon as the calendar is up, so the first click
// on an event (or on New event) opens at once, and works where the signal is poor or gone
const PRELOAD_FIRST = [EventModal, SubmitEventPage];
// The other everyday windows follow, by role
const PRELOAD_ADMIN = [SubmissionsModal, FortnightlyBulletinModal, ExportModal];
const PRELOAD_STAFF = [MyEventsModal, FortnightlyBulletinModal, ExportModal];

const ModalFallback: React.FC = () => (
  <div
    className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/30 dark:bg-slate-950/50 backdrop-blur-[1px]"
    role="status"
    aria-label="Loading"
  >
    <div className="animate-spin rounded-full h-9 w-9 border-2 border-white/30 border-t-brand-600" />
  </div>
);

/** Reads initial search and filter parameters from the URL when on the calendar shell */
const readInitialUrlFilters = (): { searchQuery: string; filters: EventFilters } => {
  if (typeof window === 'undefined' || isSubmitUrl()) return { searchQuery: '', filters: {} };
  const params = new URLSearchParams(window.location.search);
  const searchQuery = params.get('q') ?? '';
  const filters: EventFilters = {};
  const category = params.get('category');
  if (category) filters.category = category;
  const location = params.get('location');
  if (location) filters.location = location;
  const status = params.get('status');
  if (status === 'published' || status === 'draft') filters.status = status;
  const dateRange = rangeFromParams(params);
  if (dateRange) filters.dateRange = dateRange;
  return { searchQuery, filters };
};

const AuthenticatedApp: React.FC = () => {
  const { showToast } = useToast();
  const { user, isSessionLoading, handleLogin, handleLogout, updateUser } = useSession();
  const isAdmin = user?.role === UserRole.ADMIN;

  const {
    events, setEvents, recurrenceExceptions, setRecurrenceExceptions,
    loadingEvents, isRefreshing, lastSyncedAt, refreshEvents, syncAfterChange
  } = useEventsSync({
    userId: user?.id ?? null,
    onError: useCallback((message: string) => showToast(message, 'error'), [showToast]),
    onNewDraft: isAdmin ? (title: string) => showToast(`New submission received: "${title}"`, 'info') : undefined
  });

  // Mobile State
  const isMobile = useMedia('(max-width: 640px)');
  // Phones and small tablets get the bottom tab bar; not a phone held sideways, where it took a
  // third of the screen (the menu has the same actions)
  const hasTabBar = useMedia('(max-width: 767px) and (min-height: 500px)');
  usePullToRefresh(!!user && isMobile, () => void refreshEvents(true));
  usePreloadWindows(!!user && !loadingEvents, PRELOAD_FIRST, isAdmin ? PRELOAD_ADMIN : PRELOAD_STAFF);
  const isOnline = useOnlineStatus();

  // Search and Filter State (initialized from URL query parameters)
  const [searchQuery, setSearchQuery] = useState(() => readInitialUrlFilters().searchQuery);
  const [filters, setFilters] = useState<EventFilters>(() => readInitialUrlFilters().filters);

  // Windows and pages
  const modal = useEventModal();
  const submitPage = useSubmitPage();
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isSubmissionsModalOpen, setIsSubmissionsModalOpen] = useState(false);
  const [isBulletinModalOpen, setIsBulletinModalOpen] = useState(false);
  const [isStaffOpen, setIsStaffOpen] = useState(false);
  const [isRecipientsOpen, setIsRecipientsOpen] = useState(false);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isMyEventsOpen, setIsMyEventsOpen] = useState(false);
  // The logo and the Calendar tab: back to today, at the top
  const [todayRequest, setTodayRequest] = useState(0);
  const goHome = useCallback(() => {
    setTodayRequest((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  // Admins: the change log, and how many staff edits came in since it was last opened
  const changeLog = useChangeLogBadge(isAdmin, events);
  const sendReminder = useReminderEmail();
  const [changeLogNewSince, setChangeLogNewSince] = useState<Date | null>(null);
  const [isChangeLogOpen, setIsChangeLogOpen] = useState(false);
  const { markSeen: markChangeLogSeen } = changeLog;
  const openChangeLog = useCallback(() => {
    setChangeLogNewSince(markChangeLogSeen());
    setIsChangeLogOpen(true);
  }, [markChangeLogSeen]);
  const openInbox = useCallback(() => setIsSubmissionsModalOpen(true), []);
  const openExport = useCallback(() => setIsExportModalOpen(true), []);

  const { pendingSubmissions, handleApproveSubmission, handleRejectSubmission, handleApproveAllSubmissions } =
    useSubmissionActions({ isAdmin, events, setEvents, syncAfterChange, showToast });
  // Admins: events in the digest that went out changed since, so it wants updating (in the inbox too)
  const sentDigest = useSentDigest(isAdmin, !loadingEvents && events.length > 0, events, recurrenceExceptions);
  const inboxCount = pendingSubmissions.length + (sentDigest.change ? 1 : 0);
  const { refresh: refreshSentDigest } = sentDigest;
  const closeDigest = useCallback(() => {
    setIsBulletinModalOpen(false);
    // It may have shared or updated the digest
    refreshSentDigest();
  }, [refreshSentDigest]);
  const openDigestFromInbox = useCallback(() => {
    setIsSubmissionsModalOpen(false);
    setIsBulletinModalOpen(true);
  }, []);

  // Admins: Wednesday reminder / Friday 2-week digest banner above the calendar
  const [routineToday, setRoutineToday] = useState(() => new Date());
  useEffect(() => {
    if (!isAdmin) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = new Date();
      setRoutineToday((prev) => (formatLocalDate(prev) === formatLocalDate(now) ? prev : now));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isAdmin]);
  const [doneRoutineKeys, setDoneRoutineKeys] = useState<Set<string>>(() => new Set());
  const markRoutineDone = useCallback((task: RoutineTask, day: Date = new Date()) => {
    markRoutineDoneForDay(task, day);
    const key = `${task}:${formatLocalDate(day)}`;
    setDoneRoutineKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);
  const handleSendReminder = useCallback(async () => {
    const ok = await sendReminder();
    if (ok) {
      const now = new Date();
      if (routineTaskForDay(now) === 'reminder') markRoutineDone('reminder', now);
    }
  }, [sendReminder, markRoutineDone]);
  const { send: sendQuickDigest, sending: sendingQuickDigest } = useQuickDigestEmail(events, recurrenceExceptions, refreshSentDigest);
  const routineTask = activeRoutineTask({
    isAdmin,
    today: routineToday,
    digestSentToday: sentDigest.sentToday,
    digestChecked: sentDigest.loaded,
    doneInMemory: doneRoutineKeys
  });
  const showRoutineBanner = routineTask === 'reminder' || (routineTask === 'digest' && !loadingEvents);
  const fridayDigestEventCount = useMemo(() => {
    if (routineTask !== 'digest' || loadingEvents) return 0;
    const { startDate, endDate } = calculatePresetDateRange('2weeks', { referenceDate: routineToday, events });
    const expanded = expandRecurringEvents(events, startDate, endDate, recurrenceExceptions);
    const inRange = expanded.filter((e) => e.date.getTime() >= startDate.getTime() && e.date.getTime() <= endDate.getTime());
    return groupDigestOccurrences(inRange.filter((e) => !e.status || e.status === 'published')).length;
  }, [routineTask, loadingEvents, routineToday, events, recurrenceExceptions]);
  const handleRoutineSend = useCallback(async () => {
    if (routineTask === 'reminder') {
      await handleSendReminder();
    } else if (routineTask === 'digest') {
      const ok = await sendQuickDigest();
      if (ok) markRoutineDone('digest', routineToday);
    }
  }, [routineTask, handleSendReminder, sendQuickDigest, markRoutineDone, routineToday]);
  const handleRoutineDismiss = useCallback(() => {
    if (routineTask) markRoutineDone(routineTask, routineToday);
  }, [routineTask, markRoutineDone, routineToday]);

  const { handleDeleteInstance, handleDeleteEvent, restoreDeletedEvent, forgetExceptions } = useEventActions({
    user, events, setEvents, recurrenceExceptions, setRecurrenceExceptions, showToast, modal
  });

  const { open: openEvent, close: closeEventModal } = modal;
  const { openWith: openSubmitPageWith, openToEdit: openSubmitPageToEdit, close: closeSubmitPage } = submitPage;
  // The series itself, not the one occurrence that was opened
  const seriesOf = useCallback(
    (event: Event) => (isRecurringEvent(event) ? events.find((e) => e.id === event.id) ?? event : event),
    [events]
  );
  const handleDuplicateEvent = useCallback((event: Event) => {
    closeEventModal();
    openSubmitPageWith(null, seriesOf(event));
  }, [seriesOf, closeEventModal, openSubmitPageWith]);

  // Every change to an event is made in the event form (admins any event, staff their own)
  const handleEditEvent = useCallback((event: Event) => {
    closeEventModal();
    openSubmitPageToEdit(seriesOf(event));
  }, [seriesOf, closeEventModal, openSubmitPageToEdit]);
  // From the inbox, saving publishes the submission (unless the admin sets it back to Draft)
  const handleEditSubmission = useCallback((event: Event) => openSubmitPageToEdit(seriesOf(event), true), [seriesOf, openSubmitPageToEdit]);
  const handleEventSaved = useCallback(({ event, changed, exceptionsCleared }: { event: Event; changed: boolean; exceptionsCleared: boolean }) => {
    const before = events.find((e) => e.id === event.id);
    setEvents((prev) => prev.map((e) => (e.id === event.id ? event : e)));
    // Days deleted earlier were left out of the saved dates
    if (exceptionsCleared && recurrenceExceptions.has(event.id)) forgetExceptions(event.id);
    closeSubmitPage();
    if (!changed) showToast('Nothing was changed', 'info');
    else if (isAdmin) showToast(before?.status === 'draft' && event.status === 'published' ? `"${event.title}" is saved and published` : 'Event updated', 'success');
    else if (event.status === 'published') showToast('Your changes are saved and on the calendar', 'success');
    else showToast('Your changes are saved. The event is still waiting for review', 'success');
  }, [events, setEvents, recurrenceExceptions, forgetExceptions, closeSubmitPage, isAdmin, showToast]);

  useAppShortcuts(user, submitPage.open);
  useDeepLinks({ user, loadingEvents, events, recurrenceExceptions, onOpenEvent: openEvent, onOpenInbox: openInbox, showToast });

  // Keep non-default search & filter state in the URL (preserving deep-link and other params)
  useEffect(() => {
    if (submitPage.isOpen || isSubmitUrl()) return;
    const params = new URLSearchParams(window.location.search);
    const setOrDelete = (key: string, value: string | undefined) => {
      if (value) params.set(key, value);
      else params.delete(key);
    };
    setOrDelete('q', searchQuery.trim() || undefined);
    setOrDelete('category', filters.category);
    setOrDelete('location', filters.location);
    setOrDelete('status', filters.status);
    const { from, to } = paramsOfRange(filters.dateRange);
    setOrDelete('from', from);
    setOrDelete('to', to);
    const nextQuery = params.toString();
    const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      replaceAddress(nextUrl);
    }
  }, [searchQuery, filters.category, filters.location, filters.status, filters.dateRange, submitPage.isOpen]);

  // Filtered events
  const filteredEvents = useMemo(() => {
    return filterEvents(events, { ...filters, search: searchQuery }, user?.role, user?.id, user?.email);
  }, [events, filters, searchQuery, user?.role, user?.id, user?.email]);

  // The event window's Previous / Next: the events around the open one, among those being shown
  const openEventNeighbours = useMemo(
    () => (modal.isOpen && modal.event
      ? eventNeighbours(filteredEvents, modal.event, { dateRange: filters.dateRange, location: filters.location, exceptions: recurrenceExceptions })
      : { previous: null, next: null }),
    [modal.isOpen, modal.event, filteredEvents, filters.dateRange, filters.location, recurrenceExceptions]
  );

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filters.category || filters.status || filters.dateRange ||
    filters.location || filters.submitterEmail || filters.creatorId || filters.tags?.length
  );
  // Everything this person can see before search and filters, for "Showing X of Y"
  const unfilteredCount = useMemo(
    () => (hasActiveFilters ? filterEvents(events, {}, user?.role, user?.id, user?.email).length : 0),
    [hasActiveFilters, events, user?.role, user?.id, user?.email]
  );
  // Search and filters that cut across dates (words, place, status, who sent it) show their
  // results as one list over every date; a category or a date filter keeps the calendar, moved to
  // that period. The banner switches between the two.
  const crossDateFilters = Boolean(
    searchQuery.trim() || filters.status || filters.location || filters.submitterEmail || filters.creatorId || filters.tags?.length
  );
  const [listChoice, setListChoice] = useState<boolean | null>(null);
  useEffect(() => {
    if (!hasActiveFilters) setListChoice(null);
  }, [hasActiveFilters]);
  const showResults = hasActiveFilters && (listChoice ?? crossDateFilters);
  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setFilters({});
  }, []);

  // Extract unique values for filters
  const availableLocations = useMemo(() => {
    return Array.from(new Set<string>(events.flatMap(getEventLocations)))
      .sort((a, b) => a.localeCompare(b));
  }, [events]);

  // Who sent events in, by name (the address when no name was given)
  const availableSubmitters = useMemo<Submitter[]>(() => {
    const byEmail = new Map<string, Submitter>();
    events.forEach(e => {
      const email = e.submitterEmail?.trim();
      if (!email || byEmail.has(email.toLowerCase())) return;
      byEmail.set(email.toLowerCase(), { email, name: e.submitterName?.trim() || email });
    });
    return Array.from(byEmail.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [events]);

  // Signing in on a phone: the login form sits low on the page, and the calendar would open
  // scrolled down by as much as the page was scrolled to reach the button
  const userId = user?.id;
  useEffect(() => {
    if (userId) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [userId]);

  // The event form takes the calendar's place on screen. Coming back, the calendar is where it
  // was left: the same month or week, scrolled to the same spot (not back at today, at the top)
  const calendarDateRef = React.useRef<Date | null>(null);
  const rememberCalendarDate = useCallback((date: Date) => {
    calendarDateRef.current = date;
  }, []);
  useEffect(() => {
    if (!userId) calendarDateRef.current = null;
  }, [userId]);

  // Coming back from the submit page: pick up whatever was just submitted
  const wasSubmitPageOpenRef = React.useRef(submitPage.isOpen);
  const { takeScrollBefore } = submitPage;
  useEffect(() => {
    if (wasSubmitPageOpenRef.current && !submitPage.isOpen && user) {
      void refreshEvents(true);
      const top = takeScrollBefore();
      if (top > 0) window.scrollTo({ top, behavior: 'instant' });
    }
    wasSubmitPageOpenRef.current = submitPage.isOpen;
  }, [submitPage.isOpen, user, refreshEvents, takeScrollBefore]);

  // From the "Event published" screen: the calendar opens at the new event's date, unfiltered
  const showOnCalendar = (date: Date) => {
    calendarDateRef.current = date;
    takeScrollBefore();
    clearAllFilters();
    closeSubmitPage();
  };

  if (submitPage.isOpen) {
    return (
      <Suspense fallback={<div className="flex items-center justify-center min-h-[100dvh]"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-600"></div></div>}>
        <SubmitEventPage
          currentUser={user}
          events={events}
          initialDate={submitPage.initialDate}
          template={submitPage.template}
          editing={submitPage.editing}
          editingExceptions={submitPage.editing ? recurrenceExceptions.get(submitPage.editing.id) : undefined}
          publishOnSave={submitPage.publishOnSave}
          onSaved={handleEventSaved}
          onBackToLogin={submitPage.close}
          onShowOnCalendar={showOnCalendar}
        />
      </Suspense>
    );
  }

  if (isSessionLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[100dvh] bg-slate-50 dark:bg-slate-900 gap-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-600"></div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Restoring session…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLogin={handleLogin}
        onOpenSubmitEvent={submitPage.open}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-slate-50 dark:bg-slate-900 flex flex-col font-sans">
      {/* Keyboard users: past the top bar, banners, search and categories, straight to the calendar */}
      <a
        href="#calendar"
        onClick={(e) => {
          e.preventDefault();
          const calendar = document.getElementById('calendar');
          calendar?.focus({ preventScroll: true });
          calendar?.scrollIntoView({ block: 'start' });
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2.5 focus:rounded focus:bg-brand-600 focus:text-white focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to calendar
      </a>
      <Navbar
        user={user}
        onLogout={handleLogout}
        onAddEventClick={submitPage.open}
        onOpenSubmitEvent={submitPage.open}
        onExportClick={openExport}
        onRefresh={() => refreshEvents(true)}
        onHomeClick={goHome}
        onOpenMyEvents={isAdmin ? undefined : () => setIsMyEventsOpen(true)}
        hasTabBar={hasTabBar}
        loadingEvents={loadingEvents}
        isRefreshing={isRefreshing}
        pendingSubmissionsCount={inboxCount}
        onOpenSubmissions={openInbox}
        onOpenFortnightlyBulletin={() => setIsBulletinModalOpen(true)}
        onSendReminder={isAdmin ? handleSendReminder : undefined}
        onOpenStaff={() => setIsStaffOpen(true)}
        onOpenEmailRecipients={() => setIsRecipientsOpen(true)}
        onOpenCategories={() => setIsCategoriesOpen(true)}
        onOpenStats={() => setIsStatsOpen(true)}
        onOpenChangeLog={openChangeLog}
        changeLogCount={changeLog.count}
        onChangePassword={() => setIsChangePasswordOpen(true)}
      />

      <main className="flex-grow max-w-7xl 2xl:max-w-[96rem] w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-5 lg:py-6">
        <h1 className="sr-only">CCP Event Calendar</h1>
        {!isOnline && <OfflineBanner lastSyncedAt={lastSyncedAt} />}
        {showRoutineBanner && routineTask && (
          <WeeklyRoutineBanner
            task={routineTask}
            eventCount={fridayDigestEventCount}
            busy={routineTask === 'digest' && sendingQuickDigest}
            onSend={handleRoutineSend}
            onDismiss={handleRoutineDismiss}
          />
        )}
        {isAdmin && pendingSubmissions.length > 0 && (
          <SubmissionsBanner submissions={pendingSubmissions} onOpen={openInbox} />
        )}
        {isAdmin && sentDigest.change && (
          <DigestChangedBanner change={sentDigest.change} onOpen={() => setIsBulletinModalOpen(true)} />
        )}

        {/* Search, categories and Filters: one row from 1024px; below that the categories get their
            own row, and on phones they are picked in Filters */}
        <div className="mb-3 sm:mb-4 flex flex-wrap lg:flex-nowrap items-center gap-2">
          <SearchBar value={searchQuery} onChange={setSearchQuery} />
          {!isMobile && (
            <CategoryPills
              className="order-last w-full lg:order-none lg:w-auto"
              selected={filters.category}
              onSelect={(category) => setFilters(prev => ({ ...prev, category }))}
            />
          )}
          <EventFiltersComponent
            filters={filters}
            onFiltersChange={setFilters}
            availableLocations={availableLocations}
            availableSubmitters={availableSubmitters}
            resultCount={filteredEvents.length}
            showCategory={isMobile}
          />
        </div>

        {hasActiveFilters && !loadingEvents && (
          <div className="mb-3 sm:mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-brand-200 dark:border-brand-900/60 bg-brand-50/60 dark:bg-brand-950/30 px-3 sm:px-4 py-2 text-xs sm:text-sm text-brand-800 dark:text-brand-200">
            <span className="min-w-0 flex-1" role="status">
              Showing <strong>{filteredEvents.length}</strong> of {unfilteredCount} events
              {searchQuery.trim() && <> matching “{searchQuery.trim()}”</>}
            </span>
            <span className="shrink-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setListChoice(!showResults)}
                className="min-w-0 min-h-0 text-xs font-semibold underline underline-offset-2 hover:no-underline"
              >
                {showResults ? 'Show on calendar' : 'Show as list'}
              </button>
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-w-0 min-h-0 text-xs font-semibold underline underline-offset-2 hover:no-underline"
              >
                Clear all
              </button>
            </span>
            <ActiveFilters filters={filters} onChange={setFilters} submitters={availableSubmitters} showCategory={isMobile} />
          </div>
        )}

        <div id="calendar" tabIndex={-1} className="scroll-mt-20 focus:outline-none">
          {loadingEvents ? (
            <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 p-4">
              <div className="grid grid-cols-7 gap-2 lg:gap-4">
                {Array.from({ length: 35 }).map((_, idx) => (
                  <CalendarDaySkeleton key={idx} />
                ))}
              </div>
            </div>
          ) : (
            <CalendarView
              events={filteredEvents}
              onEventClick={openEvent}
              onAddEventForDate={isAdmin ? submitPage.openWithDate : undefined}
              recurrenceExceptions={recurrenceExceptions}
              userRole={user.role}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearAllFilters}
              dateRange={filters.dateRange}
              location={filters.location}
              showResults={showResults}
              searchQuery={searchQuery}
              todayRequest={todayRequest}
              initialDate={calendarDateRef.current}
              onDateChange={rememberCalendarDate}
            />
          )}
        </div>
      </main>

      {modal.isOpen && (
        <Suspense fallback={<ModalFallback />}>
          <EventModal
            isOpen={modal.isOpen}
            onClose={closeEventModal}
            event={modal.event}
            events={events}
            role={user.role}
            currentUserId={user.id}
            currentUserEmail={user.email}
            onDelete={handleDeleteEvent}
            onDeleteInstance={handleDeleteInstance}
            onDuplicate={handleDuplicateEvent}
            onEdit={handleEditEvent}
            recurrenceExceptions={recurrenceExceptions}
            getShareLink={eventShareLink}
            previousEvent={openEventNeighbours.previous}
            nextEvent={openEventNeighbours.next}
            onNavigate={openEvent}
          />
        </Suspense>
      )}

      {isExportModalOpen && (
        <Suspense fallback={<ModalFallback />}>
          <ExportModal
            isOpen={isExportModalOpen}
            onClose={() => setIsExportModalOpen(false)}
            events={filteredEvents}
            allEvents={hasActiveFilters ? events : undefined}
            recurrenceExceptions={recurrenceExceptions}
            onOpenFortnightlyBulletin={() => setIsBulletinModalOpen(true)}
          />
        </Suspense>
      )}

      {isStaffOpen && isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <StaffModal isOpen={isStaffOpen} onClose={() => setIsStaffOpen(false)} currentUserId={user.id} />
        </Suspense>
      )}

      {isRecipientsOpen && isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <EmailRecipientsModal isOpen={isRecipientsOpen} onClose={() => setIsRecipientsOpen(false)} />
        </Suspense>
      )}

      {isCategoriesOpen && isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <CategoriesModal isOpen={isCategoriesOpen} onClose={() => setIsCategoriesOpen(false)} />
        </Suspense>
      )}

      {isStatsOpen && isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <StatsModal isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} events={events} recurrenceExceptions={recurrenceExceptions} />
        </Suspense>
      )}

      {isChangeLogOpen && isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <ChangeLogModal
            isOpen={isChangeLogOpen}
            onClose={() => setIsChangeLogOpen(false)}
            events={events}
            onOpenEvent={openEvent}
            onRestore={(deleted) => restoreDeletedEvent(deleted, { checkFiles: true })}
            newSince={changeLogNewSince}
          />
        </Suspense>
      )}

      {isMyEventsOpen && !isAdmin && (
        <Suspense fallback={<ModalFallback />}>
          <MyEventsModal
            isOpen={isMyEventsOpen}
            onClose={() => setIsMyEventsOpen(false)}
            events={events}
            user={user}
            recurrenceExceptions={recurrenceExceptions}
            onOpenEvent={openEvent}
            onSubmitEvent={submitPage.open}
          />
        </Suspense>
      )}

      {(isChangePasswordOpen || user.mustChangePassword) && (
        <Suspense fallback={<ModalFallback />}>
          <PasswordModal
            isOpen
            mode={user.mustChangePassword ? 'forced' : 'change'}
            email={user.email}
            onClose={() => setIsChangePasswordOpen(false)}
            onSignOut={handleLogout}
            onChanged={() => {
              setIsChangePasswordOpen(false);
              updateUser({ mustChangePassword: false });
              showToast('Your password has been changed', 'success');
            }}
          />
        </Suspense>
      )}

      {isBulletinModalOpen && (
        <Suspense fallback={<ModalFallback />}>
          <FortnightlyBulletinModal
            isOpen={isBulletinModalOpen}
            onClose={closeDigest}
            events={events}
            recurrenceExceptions={recurrenceExceptions}
            canShare={isAdmin}
            onOpenSubmissions={isAdmin ? () => {
              setIsBulletinModalOpen(false);
              setIsSubmissionsModalOpen(true);
            } : undefined}
          />
        </Suspense>
      )}

      {isSubmissionsModalOpen && (
        <Suspense fallback={<ModalFallback />}>
          <SubmissionsModal
            isOpen={isSubmissionsModalOpen}
            onClose={() => setIsSubmissionsModalOpen(false)}
            submissions={pendingSubmissions}
            events={events}
            onApprove={handleApproveSubmission}
            onEdit={handleEditSubmission}
            onReject={handleRejectSubmission}
            onApproveAll={handleApproveAllSubmissions}
            onOpenEvent={openEvent}
            digestChange={sentDigest.change}
            onOpenDigest={openDigestFromInbox}
          />
        </Suspense>
      )}

      <AppFooter isAdmin={isAdmin} clearTabBar={hasTabBar} />

      {hasTabBar && (
        <BottomNavigation
          onHomeClick={goHome}
          onCreateClick={submitPage.open}
          createLabel={isAdmin ? 'New event' : 'Submit'}
          onInboxClick={isAdmin ? openInbox : undefined}
          inboxCount={inboxCount}
          onMyEventsClick={isAdmin ? undefined : () => setIsMyEventsOpen(true)}
          onDigestClick={() => setIsBulletinModalOpen(true)}
          onChangeLogClick={isAdmin ? openChangeLog : undefined}
          changeLogCount={changeLog.count}
        />
      )}
    </div>
  );
};

export default AuthenticatedApp;
