import { useSyncExternalStore } from 'react';

// Narrow screens, and phones turned sideways
const query = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
};

export const useIsPhone = () =>
  useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
