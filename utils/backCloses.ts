/**
 * The browser's (and the phone's) Back closes the window that is open, instead of leaving the
 * calendar behind it. Each open window has an entry of its own in the browser's history, at the same
 * address: Back steps off it and the window closes; a window closed any other way takes its entry
 * back, so Back never has to be pressed for nothing.
 */

/** Closes for each open window, innermost last */
const open: Array<{ id: symbol; close: () => void }> = [];

/** How many windows the entry the browser is on stands for */
const entryDepth = (): number => {
  const state = window.history.state as { openWindows?: unknown } | null;
  return typeof state?.openWindows === 'number' ? state.openWindows : 0;
};

// The address changed while a window was open (the filters write theirs): the entry under it gets it too
let changedAddress: string | null = null;
// Our own step back is on its way: it closes nothing
let leaving = false;
let leavingTimer: number | undefined;
let settleTimer: number | undefined;
let listening = false;

/** Makes the history match the windows that are open */
const settle = () => {
  if (leaving) return;
  const depth = entryDepth();
  for (let i = depth + 1; i <= open.length; i++) {
    window.history.pushState({ ...window.history.state, openWindows: i }, '');
  }
  if (depth > open.length) {
    leaving = true;
    leavingTimer = window.setTimeout(() => { leaving = false; }, 1000);
    window.history.go(open.length - depth);
  }
};

// A moment later, so one window giving way to another (the inbox to an event) changes nothing
const settleSoon = () => {
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(settle, 0);
};

const handlePopState = () => {
  const depth = entryDepth();
  if (changedAddress !== null) {
    window.history.replaceState(window.history.state, '', changedAddress);
    if (depth === 0) changedAddress = null;
  }
  if (leaving) {
    leaving = false;
    window.clearTimeout(leavingTimer);
  } else {
    // Innermost first; one that may not close now (it is saving) stays, and gets its entry back
    open.slice(depth).reverse().forEach((w) => w.close());
  }
  settleSoon();
};

const listen = () => {
  if (listening) return;
  listening = true;
  // Reloaded with a window open: it isn't any more
  if (entryDepth() > 0) window.history.replaceState({ ...window.history.state, openWindows: 0 }, '');
  window.addEventListener('popstate', handlePopState);
};

/** A window opened: Back calls `close` until the returned function says it has closed */
export const closeOnBack = (close: () => void): (() => void) => {
  listen();
  const id = Symbol('window');
  open.push({ id, close });
  settleSoon();
  return () => {
    const at = open.findIndex((w) => w.id === id);
    if (at !== -1) open.splice(at, 1);
    settleSoon();
  };
};

/** Changes the address without a new history entry, and keeps it when the open window closes */
export const replaceAddress = (url: string): void => {
  window.history.replaceState(window.history.state, '', url);
  if (entryDepth() > 0) changedAddress = url;
};
