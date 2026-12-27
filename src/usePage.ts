import { useSyncExternalStore } from 'react';

export type Page = 'cartesian' | 'polar';

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

// The page is part of the address, so reloading and the back button work
export const usePage = () =>
  useSyncExternalStore<Page>(subscribe, () => (window.location.hash === '#polar' ? 'polar' : 'cartesian'));
