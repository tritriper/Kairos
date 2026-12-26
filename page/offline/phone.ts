import { createStore } from '../store.ts';

interface Phone {
  /** The page itself opens without network. */
  isPageKept: boolean;
  /** Whether the browser promised never to clean the copy by itself. Null when it does not say. */
  isProtected: boolean | null;
  /** A newer page is on the phone, and shows at the next opening. */
  hasNewPage: boolean;
}

export const phoneStore = createStore<Phone>({ isPageKept: false, isProtected: null, hasNewPage: false });
const change = (part: Partial<Phone>) => phoneStore.set({ ...phoneStore.get(), ...part });

/** Keeps the page on the phone. Only once built: in development, files must stay fresh. */
export function keepPage(): void {
  const worker = navigator.serviceWorker;
  if (!import.meta.env.PROD || !worker) return;
  // The very first worker takes control of a page that is already the newest.
  let isFirst = worker.controller === null;
  worker.addEventListener('controllerchange', () => {
    if (!isFirst) change({ hasNewPage: true });
    isFirst = false;
  });
  worker.register('/sw.js').catch(console.error);
  void worker.ready.then(() => change({ isPageKept: true }));
}

/** An installed page can stay open for days: the browser would not look for a newer one. */
export function lookForNewPage(): void {
  void navigator.serviceWorker?.getRegistration().then((registration) => registration?.update()).catch(() => undefined);
}

/** Asks the browser never to clean the copy. It decides alone, more kindly once the page is installed. */
export async function protectStorage(): Promise<void> {
  const { storage } = navigator;
  if (!storage?.persist) return;
  change({ isProtected: (await storage.persisted()) || (await storage.persist()) });
}
