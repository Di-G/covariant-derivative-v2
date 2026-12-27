import type { ReactNode } from 'react';
import { GLOW_COLORS } from '../glowArrow';

export type Slider = {
  label: string; value: string; min: number; max: number; step: number; position: number; onChange: (position: number) => void;
};

export const Swatch = ({ color }: { color: string }) => (
  <span aria-hidden className="inline-block h-[3px] w-5 shrink-0 rounded" style={{ background: `var(--night-${color.replace('#', '')}, ${color})` }} />
);
export const PlainButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="min-h-[40px] flex-1 touch-manipulation rounded-lg border border-gray-300 dark:border-gray-600 px-3 text-sm">
    {children}
  </button>
);

// The colours Plotly uses for its Viridis scale, which colours the points
const VIRIDIS = ['#440154', '#48186a', '#472d7b', '#424086', '#3b528b', '#33638d', '#2c728e', '#26828e', '#21918c',
  '#1fa088', '#28ae80', '#3fbc73', '#5ec962', '#84d44b', '#addc30', '#d8e219', '#fde725'];

export const ColorScale = ({ min, max }: { min: number; max: number }) => (
  <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 dark:border-gray-700 px-4 py-1.5 text-xs text-gray-600 dark:text-gray-400">
    <span>Point colour = length |V|</span>
    <span className="font-mono">{min}</span>
    <span aria-hidden data-color-scale className="h-2.5 flex-1 rounded" style={{ background: `linear-gradient(to right, ${VIRIDIS.join(', ')})` }} />
    <span className="font-mono">{max}</span>
  </div>
);

export const Sliders = ({ sliders }: { sliders: Slider[] }) => (
  <>
    {sliders.map((s) => (
      <label key={s.label} className="block">
        <span className="flex justify-between"><span className="font-medium">{s.label}</span><span className="text-gray-600 dark:text-gray-400">{s.value}</span></span>
        <input
          type="range" min={s.min} max={s.max} step={s.step} value={s.position}
          onChange={(e) => s.onChange(parseFloat(e.target.value))}
          className="h-9 w-full"
        />
      </label>
    ))}
  </>
);

// Whether it is on the plot now, its colour, and what it is
export type KeyRow = [boolean, string, ReactNode];

// Explains only what is on the plot at the moment
export const KeyList = ({ rows }: { rows: KeyRow[] }) => (
  <ul className="space-y-1.5" data-plot-key>
    {rows.filter(([isShown]) => isShown).map(([, color, text]) => (
      <li key={color} className="flex items-center gap-2">
        {color.startsWith('dot-') ? (
          <span className="flex w-5 shrink-0 justify-center">
            <span
              aria-hidden
              className="h-3 w-3 rounded-full border-2 border-black dark:border-white"
              style={{ background: color === 'dot-yellow' ? 'yellow' : `var(--night-${GLOW_COLORS.theta.slice(1)}, ${GLOW_COLORS.theta})` }}
            />
          </span>
        ) : <Swatch color={color} />}
        <span>{text}</span>
      </li>
    ))}
  </ul>
);
