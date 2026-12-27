import { createContext, useEffect, useState } from 'react';
import { FIELD_COLOR, GLOW_COLORS } from '../glowArrow';

export const NIGHT_BACKGROUND = '#111827';

// What the plot's colours become at night
export const NIGHT_COLORS: Record<string, string> = {
  'black': 'white',
  'rgba(0,0,0,1)': 'white',
  [FIELD_COLOR]: '#b6bcc6',
  'rgba(50,50,50,0.8)': 'rgba(156,163,175,0.8)',
  'red': '#f87171',
  'rgba(255,0,0,0.6)': 'rgba(248,113,113,0.7)',
  'blue': '#60a5fa',
  'rgba(0,0,255,0.6)': 'rgba(96,165,250,0.7)',
  'purple': '#c084fc',
  [GLOW_COLORS.r]: '#ffa62b',
  [GLOW_COLORS.theta]: '#4ade80',
};

type Colored = { color?: unknown; arrowcolor?: unknown };

// Changes the colours of plot traces and annotations in place
export const paintForNight = (items: object[]) => {
  for (const item of items as (Colored & { font?: Colored; line?: Colored; marker?: Colored & { line?: Colored } })[]) {
    for (const part of [item, item.font, item.line, item.marker, item.marker?.line]) {
      if (!part) continue;
      if (typeof part.color === 'string') part.color = NIGHT_COLORS[part.color] ?? part.color;
      if (typeof part.arrowcolor === 'string') part.arrowcolor = NIGHT_COLORS[part.arrowcolor] ?? part.arrowcolor;
    }
  }
};

export const NightContext = createContext(false);

const STORAGE_KEY = 'covariant-derivative-night';
const readChoice = (): string | null => {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
};

// Follows the phone's own dark setting until the user chooses
export function useNight(isPhone: boolean): [boolean, (on: boolean) => void] {
  const [choice, setChoice] = useState(readChoice);
  const [phoneIsDark, setPhoneIsDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setPhoneIsDark(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const night = isPhone && (choice === null ? phoneIsDark : choice === 'on');

  useEffect(() => {
    if (!night) return;
    // The page behind the app, its sliders, and the browser's own bar
    const { style } = document.documentElement;
    style.colorScheme = 'dark';
    style.background = NIGHT_BACKGROUND;
    const bar = document.createElement('meta');
    bar.name = 'theme-color';
    bar.content = NIGHT_BACKGROUND;
    document.head.append(bar);
    return () => {
      style.colorScheme = '';
      style.background = '';
      bar.remove();
    };
  }, [night]);

  const setNight = (on: boolean) => {
    setChoice(on ? 'on' : 'off');
    try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* the choice lasts until the page closes */ }
  };
  return [night, setNight];
}
