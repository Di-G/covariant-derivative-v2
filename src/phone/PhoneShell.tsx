import type { CSSProperties, ReactNode } from 'react';
import { Equal, Info, Minus, Moon, Plus, RotateCcw, SlidersHorizontal, Sun } from 'lucide-react';
import { PageSwitch } from '../PageSwitch';
import { FIELD_COLOR, GLOW_COLORS } from '../glowArrow';
import { NIGHT_COLORS, NightContext } from './night';
import { ColorScale } from './parts';

const TABS = [
  { id: 'result', name: 'Result', Icon: Equal },
  { id: 'settings', name: 'Settings', Icon: SlidersHorizontal },
  { id: 'key', name: 'Key & formulas', Icon: Info },
] as const;

export type Tab = (typeof TABS)[number]['id'];

const NIGHT_VARIABLES = Object.fromEntries(
  ['black', 'red', 'blue', 'purple', FIELD_COLOR, GLOW_COLORS.r, GLOW_COLORS.theta]
    .map((color) => [`--night-${color.replace('#', '')}`, NIGHT_COLORS[color]]),
) as CSSProperties;
const PlotButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="flex h-9 w-9 min-[360px]:w-10 touch-manipulation items-center justify-center border-l border-gray-200 dark:border-gray-700 first:border-l-0"
  >
    {children}
  </button>
);

// The phone layout both pages share: title bar, plot, and a panel with tabs
export function PhoneShell({ title, formula, plot, maxLength, tab, onTab, resultId, night, onNight, onZoom, onResetView, children }: {
  title: string;
  formula: ReactNode;
  plot: ReactNode;
  maxLength: number;
  tab: Tab;
  onTab: (tab: Tab) => void;
  resultId: string; // changes with each new result
  night: boolean;
  onNight: (on: boolean) => void;
  onZoom: (factor: number) => void;
  onResetView: () => void;
  children: ReactNode;
}) {
  return (
    <NightContext.Provider value={night}>
    <div
      className={`flex h-[100dvh] flex-col overflow-hidden ${night ? 'dark bg-gray-900 text-gray-100' : 'bg-white text-gray-900'}`}
      style={night ? NIGHT_VARIABLES : undefined}
    >
      <header className="flex shrink-0 items-center gap-1 min-[360px]:gap-2 border-b border-gray-200 dark:border-gray-700 py-1.5 pl-3 pr-2 min-[360px]:pl-4">
        <div className="flex-1 leading-tight">
          <h1 className="sr-only">{title}</h1>
          <PageSwitch className="px-2 py-1 text-xs min-[360px]:px-3" />
          <p className="mt-1 whitespace-nowrap text-[11px] min-[360px]:text-[13px] text-gray-600 dark:text-gray-400">{formula}</p>
        </div>
        <div className="shrink-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300">
          <PlotButton label={night ? 'Switch to day mode' : 'Switch to night mode'} onClick={() => onNight(!night)}>
            {night ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </PlotButton>
        </div>
        <div className="flex shrink-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300">
          <PlotButton label="Zoom out" onClick={() => onZoom(1 / 1.25)}><Minus className="h-4 w-4" /></PlotButton>
          <PlotButton label="Zoom in" onClick={() => onZoom(1.25)}><Plus className="h-4 w-4" /></PlotButton>
          <PlotButton label="Reset zoom and position" onClick={onResetView}><RotateCcw className="h-4 w-4" /></PlotButton>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        {plot}
        <div className="flex min-h-0 flex-1 flex-col">
          <ColorScale min={1} max={maxLength} />
          {/* The key makes each tab, and each new result, start at the top */}
          <main key={tab === 'result' ? resultId : tab} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm">
            {children}
          </main>
          <nav className="flex shrink-0 border-t border-gray-200 dark:border-gray-700 pb-[env(safe-area-inset-bottom)]">
            {TABS.map(({ id, name, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => onTab(id)}
                className={`flex flex-1 touch-manipulation flex-col items-center gap-0.5 py-2 text-xs ${tab === id ? 'font-semibold text-blue-700 dark:text-blue-400' : 'text-gray-500 dark:text-gray-400'}`}
              >
                <Icon className="h-5 w-5" />{name}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </div>
    </NightContext.Provider>
  );
}
