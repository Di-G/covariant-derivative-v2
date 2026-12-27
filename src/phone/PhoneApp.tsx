import { useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Equal, Info, Minus, Moon, Plus, RotateCcw, SlidersHorizontal, Sun } from 'lucide-react';
import { formatThetaPi } from '../format';
import { GLOW_COLORS } from '../glowArrow';
import { NIGHT_COLORS, NightContext } from './night';
import type { GlowKind } from './TouchPlot';

type SelectedInfo = { r: number; theta: number; x: number; y: number; Vr: number; Vtheta: number; physical: number };

type Derivative = {
  mode: 'r' | 'theta';
  VrRed: number;
  VrCyan: number;
  VthetaPhysicalBlue: number;
  VtPhysMagenta: number;
  dVr_dr: number;
  dVtheta_dr: number;
  analyticVr: number;
  analyticVthetaCoeff: number;
  matchVr: boolean;
  matchVthetaComp: boolean;
};

export type Slider = {
  label: string; value: string; min: number; max: number; step: number; position: number; onChange: (position: number) => void;
};

const TABS = [
  { id: 'result', name: 'Result', Icon: Equal },
  { id: 'settings', name: 'Settings', Icon: SlidersHorizontal },
  { id: 'key', name: 'Key & formulas', Icon: Info },
] as const;

const Vr = () => <>V<sup>r</sup></>;
const Vtheta = () => <>V<sup>θ</sup></>;
const Gamma = ({ up, down }: { up: string; down: string }) => <>Γ<sup>{up}</sup><sub>{down}</sub></>;
// At night the black arrows are drawn in white
const useBlackName = () => (useContext(NightContext) ? 'white' : 'black');
const NIGHT_VARIABLES = Object.fromEntries(
  ['black', 'red', 'blue', 'purple', GLOW_COLORS.r, GLOW_COLORS.theta]
    .map((color) => [`--night-${color.replace('#', '')}`, NIGHT_COLORS[color]]),
) as CSSProperties;
const Swatch = ({ color }: { color: string }) => (
  <span aria-hidden className="inline-block h-[3px] w-5 shrink-0 rounded" style={{ background: `var(--night-${color.replace('#', '')}, ${color})` }} />
);
const Orange = () => <b className="text-orange-700 dark:text-orange-400">orange</b>;
const Green = () => <b className="text-green-700 dark:text-green-400">green</b>;
const PlainButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="min-h-[40px] flex-1 touch-manipulation rounded-lg border border-gray-300 dark:border-gray-600 px-3 text-sm">
    {children}
  </button>
);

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

// The colours Plotly uses for its Viridis scale, which colours the points
const VIRIDIS = ['#440154', '#48186a', '#472d7b', '#424086', '#3b528b', '#33638d', '#2c728e', '#26828e', '#21918c',
  '#1fa088', '#28ae80', '#3fbc73', '#5ec962', '#84d44b', '#addc30', '#d8e219', '#fde725'];

const ColorScale = ({ min, max }: { min: number; max: number }) => (
  <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 dark:border-gray-700 px-4 py-1.5 text-xs text-gray-600 dark:text-gray-400">
    <span>Point colour = length |V|</span>
    <span className="font-mono">{min}</span>
    <span aria-hidden data-color-scale className="h-2.5 flex-1 rounded" style={{ background: `linear-gradient(to right, ${VIRIDIS.join(', ')})` }} />
    <span className="font-mono">{max}</span>
  </div>
);

const ComponentRow = ({ color, name, how, value }: { color: string; name: ReactNode; how?: ReactNode; value: string }) => (
  <div className="flex items-center gap-2 py-1">
    <Swatch color={color} /><span className="flex-1 text-gray-600 dark:text-gray-400">{name}{how && <span className="block text-xs">{how}</span>}</span><span className="font-mono">{value}</span>
  </div>
);

const Selected = ({ info, isOuter }: { info: SelectedInfo; isOuter: boolean }) => {
  const black = useBlackName();
  const blackArrow = black[0].toUpperCase() + black.slice(1);
  const length = (value: number) => Math.abs(value).toFixed(3);
  return (
    <>
      <p className="mb-2 rounded-lg bg-blue-50 dark:bg-blue-950 px-3 py-2">
        {isOuter
          ? <>Drag the <Green /> glowing vector to your point for ∇<sub>θ</sub>. For ∇<sub>r</sub>, pick a point on an inner circle.</>
          : <>Drag a glowing vector to your point: <Orange /> for ∇<sub>r</sub>, <Green /> for ∇<sub>θ</sub>.</>}
      </p>
      <ComponentRow color="red" name={<>Radial component <Vr /></>} value={info.Vr.toFixed(3)} />
      <ComponentRow color="blue" name={<>Tangential component <Vtheta /></>} value={info.Vtheta.toFixed(3)} />
      <ComponentRow
        color="blue"
        name="Blue arrow's length"
        how={<>|<Vtheta />| × r = {length(info.Vtheta)} × {info.r}</>}
        value={length(info.physical)}
      />
      <ComponentRow
        color="black"
        name={`${blackArrow} arrow's length |V|`}
        how={<>√(red² + blue²) = √({length(info.Vr)}² + {length(info.physical)}²)</>}
        value={Math.hypot(info.Vr, info.physical).toFixed(3)}
      />
    </>
  );
};

// Each covariant derivative as "plain change + Γ part"
const WORKING = [
  {
    along: 'r', of: <Vr />, name: 'Vr', rule: <>∂<sub>r</sub> <Vr /></>, steps: <>∂<sub>r</sub>(r sin θ) = sin θ</>,
    change: (_r: number, theta: number) => Math.sin(theta), gamma: () => 0,
  },
  {
    along: 'r', of: <Vtheta />, name: 'Vtheta', rule: <>∂<sub>r</sub> <Vtheta /> + <Gamma up="θ" down="rθ" /> <Vtheta /></>,
    steps: <>0 + (1/r) cos θ = cos θ / r</>,
    change: () => 0, gamma: (r: number, theta: number) => Math.cos(theta) / r,
  },
  {
    along: 'θ', of: <Vr />, name: 'Vr', rule: <>∂<sub>θ</sub> <Vr /> + <Gamma up="r" down="θθ" /> <Vtheta /></>,
    steps: <>r cos θ − r cos θ = 0</>,
    change: (r: number, theta: number) => r * Math.cos(theta), gamma: (r: number, theta: number) => -r * Math.cos(theta),
  },
  {
    along: 'θ', of: <Vtheta />, name: 'Vtheta', rule: <>∂<sub>θ</sub> <Vtheta /> + <Gamma up="θ" down="θr" /> <Vr /></>,
    steps: <>−sin θ + (1/r) r sin θ = 0</>,
    change: (_r: number, theta: number) => -Math.sin(theta), gamma: (_r: number, theta: number) => Math.sin(theta),
  },
];

const DerivativeResult = ({ d, info }: { d: Derivative; info: SelectedInfo }) => {
  const along = d.mode === 'r' ? 'r' : 'θ';
  const rows = [
    {
      name: <Vr />, moved: d.VrCyan, here: d.VrRed, result: d.dVr_dr, movedColor: 'cyan', hereColor: 'red',
      formula: d.mode === 'r' ? 'sin(θ)' : '0', expected: d.analyticVr, matches: d.matchVr,
    },
    {
      name: <Vtheta />, moved: d.VtPhysMagenta / info.r, here: d.VthetaPhysicalBlue / info.r, result: d.dVtheta_dr,
      movedColor: 'magenta', hereColor: 'blue',
      formula: d.mode === 'r' ? 'cos(θ)/r' : '0', expected: d.analyticVthetaCoeff, matches: d.matchVthetaComp,
    },
  ];
  const working = WORKING.filter((w) => w.along === along);
  // Avoid showing "-0.000"
  const show = (value: number) => (Math.abs(value) < 0.0005 ? 0 : value).toFixed(3);
  return (
    <>
      <h2 className={`mb-1 text-[15px] font-semibold ${d.mode === 'r' ? 'text-orange-700 dark:text-orange-400' : 'text-green-700 dark:text-green-400'}`}>Covariant derivative along {along}</h2>
      {rows.map((row, i) => (
        <div key={i} className="mb-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
          <div className="flex items-baseline justify-between text-base">
            <span>∇<sub>{along}</sub> {row.name} = <b className="font-mono">{show(row.result)}</b></span>
            {row.matches && <span className="rounded bg-green-100 dark:bg-green-900 px-2 py-0.5 text-xs text-green-700 dark:text-green-300">Matches formula</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-600 dark:text-gray-400">
            <Swatch color={row.movedColor} />moved {show(row.moved)} − <Swatch color={row.hereColor} />here {show(row.here)}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">Formula: {row.formula}{row.formula !== '0' && <> = {show(row.expected)}</>}</div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            Plain change ∂<sub>{along}</sub> {row.name}: {show(working[i].change(info.r, info.theta))}; Γ part: {show(working[i].gamma(info.r, info.theta))}
          </div>
        </div>
      ))}
    </>
  );
};

const Explanation = ({ mode }: { mode: Derivative['mode'] }) => (
  <div className="mt-3 space-y-2 text-gray-600 dark:text-gray-400">
    <p>
      {mode === 'r'
        ? <>You brought the vector from r + 1 inwards along the same line, keeping it parallel to itself.</>
        : <>You brought the vector from θ + 1 back along the same circle, keeping it parallel to itself.</>}
      {' '}Split into components at your point (cyan and magenta), it is compared with the vector already there (red and blue).
    </p>
    <p>
      {mode === 'r'
        ? <><Vtheta /> itself doesn't change along r, but a step in θ gets longer further out. The Γ part adds that.</>
        : <>All vectors on one circle are equal. <Vr /> and <Vtheta /> only change because the r and θ directions turn, and the Γ part cancels that.</>}
    </p>
  </div>
);

// Explains only what is on the plot at the moment
const PlotKey = ({ shownNames, dragging, hasPoint }: { shownNames: string; dragging: GlowKind | null; hasPoint: boolean }) => {
  const shown = new Set(shownNames.split(' '));
  if (dragging) {
    shown.delete(`glow-${dragging}`);
    shown.add('purple');
  }
  const rows: [boolean, string, ReactNode][] = [
    [true, '#dd9c9c', <>Circle: r stays the same</>],
    [true, '#a2a2e0', <>Line from the centre: θ stays the same</>],
    [true, '#7c7f86', <>The field's vector at each point</>],
    [hasPoint, 'dot-yellow', <>Your point</>],
    [shown.has('rgba(0,0,0,1)'), 'black', <>The vector at your point</>],
    [shown.has('red'), 'red', <>Radial component <Vr /></>],
    [shown.has('blue'), 'blue', <>Tangential component <Vtheta /></>],
    [shown.has('glow-r'), GLOW_COLORS.r, <>The vector at r + 1: drag it to your point for ∇<sub>r</sub></>],
    [shown.has('glow-theta'), GLOW_COLORS.theta, <>The vector at θ + 1: drag it to your point for ∇<sub>θ</sub></>],
    [hasPoint && !shown.has('glow-theta'), 'dot-green', <>The point at θ + 1</>],
    [shown.has('purple'), 'purple', dragging ? <>The vector you are moving</> : <>The vector you moved to your point</>],
    [shown.has('cyan'), 'cyan', <>Its radial component</>],
    [shown.has('magenta'), 'magenta', <>Its tangential component</>],
  ];
  return (
    <>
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
      {shown.has('cyan') || shown.has('magenta') ? (
        <p className="text-gray-600 dark:text-gray-400">
          The moved vector stayed parallel to itself. Splitting it into components at your point and subtracting the ones that were
          already there gives the covariant derivative.
        </p>
      ) : null}
    </>
  );
};

export function PhoneApp({ plot, info, derivative, shownNames, dragging, isOuter, maxLength, sliders, keepHistory, onKeepHistory, night, onNight, onTryAgain, onClear, onZoom, onResetView }: {
  plot: ReactNode;
  info: SelectedInfo | null;
  derivative: Derivative | null;
  shownNames: string;
  dragging: GlowKind | null;
  isOuter: boolean;
  maxLength: number;
  sliders: Slider[];
  keepHistory: boolean;
  onKeepHistory: (on: boolean) => void;
  night: boolean;
  onNight: (on: boolean) => void;
  onTryAgain: () => void;
  onClear: () => void;
  onZoom: (factor: number) => void;
  onResetView: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('result');
  // Picking a point or finishing a drag brings its numbers into view
  useEffect(() => { if (info) setTab('result'); }, [info, derivative?.mode]);

  return (
    <NightContext.Provider value={night}>
    <div
      className={`flex h-[100dvh] flex-col overflow-hidden ${night ? 'dark bg-gray-900 text-gray-100' : 'bg-white text-gray-900'}`}
      style={night ? NIGHT_VARIABLES : undefined}
    >
      <header className="flex shrink-0 items-center gap-1 min-[360px]:gap-2 border-b border-gray-200 dark:border-gray-700 py-1.5 pl-3 pr-2 min-[360px]:pl-4">
        <h1 className="flex-1 text-xs min-[360px]:text-[13px] font-semibold leading-tight">
          Covariant Derivative<br />
          <span className="whitespace-nowrap font-normal text-gray-600 dark:text-gray-400"><Vr /> = r sin(θ), <Vtheta /> = cos(θ)</span>
        </h1>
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
          <main key={tab === 'result' ? `${info?.r} ${info?.theta} ${derivative?.mode}` : tab} className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm">
            {tab === 'result' && (
              <>
                {!info && (
                  <>
                    <p className="mb-2 rounded-lg bg-blue-50 dark:bg-blue-950 px-3 py-2"><b>Tap a point</b> on the plot to start.</p>
                    <p className="text-gray-600 dark:text-gray-400">Move the plot with one finger and zoom with two.</p>
                  </>
                )}
                {info && (
                  <p className="mb-2 font-mono text-xs text-gray-600 dark:text-gray-400">
                    Point: r = {info.r}, θ = {formatThetaPi(info.theta)}, (x, y) = ({info.x.toFixed(2)}, {info.y.toFixed(2)})
                  </p>
                )}
                {info && (derivative ? <DerivativeResult d={derivative} info={info} /> : <Selected info={info} isOuter={isOuter} />)}
                {info && (
                  <div className="mt-2 flex gap-2">
                    {derivative && <PlainButton onClick={onTryAgain}>Drag again</PlainButton>}
                    <PlainButton onClick={onClear}>Clear</PlainButton>
                  </div>
                )}
                {info && derivative && <Explanation mode={derivative.mode} />}
              </>
            )}
            {tab === 'settings' && (
              <div className="space-y-3">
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
                <label className="flex min-h-[40px] items-center gap-3">
                  <input type="checkbox" checked={keepHistory} onChange={(e) => onKeepHistory(e.target.checked)} className="h-5 w-5" />
                  <span><span className="font-medium">Keep History</span><br /><span className="text-xs text-gray-600 dark:text-gray-400">Earlier vectors stay when you pick a new point</span></span>
                </label>
                <div className="flex"><PlainButton onClick={onClear}>Clear all vectors</PlainButton></div>
              </div>
            )}
            {tab === 'key' && (
              <div className="space-y-3">
                <PlotKey shownNames={shownNames} dragging={dragging} hasPoint={info !== null} />
                <section>
                  <h2 className="mb-1 font-semibold">Christoffel symbols (Γ)</h2>
                  <p className="mb-2 text-gray-600 dark:text-gray-400">
                    On a polar grid the r and θ directions change from point to point. Γ corrects for that. These are the only ones that
                    aren't 0:
                  </p>
                  <ul className="space-y-2">
                    {([
                      [<><Gamma up="r" down="θθ" /> = −r</>, 'Going round a circle, the θ direction turns towards the centre.'],
                      [<><Gamma up="θ" down="rθ" /> = 1/r</>, 'Going outwards, a step in θ gets longer.'],
                      [<><Gamma up="θ" down="θr" /> = 1/r</>, 'Going round a circle, the r direction turns towards θ.'],
                    ] as [ReactNode, string][]).map(([symbol, meaning]) => (
                      <li key={meaning} className="flex items-baseline gap-3">
                        <span className="w-20 shrink-0 font-mono text-[13px]">{symbol}</span><span className="text-gray-600 dark:text-gray-400">{meaning}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h2 className="mb-1 font-semibold">Covariant derivatives</h2>
                  <p className="mb-2 text-gray-600 dark:text-gray-400">Each is the plain change ∂ plus a Γ part. For this field:</p>
                  <div className="space-y-2 font-mono text-[13px]">
                    {WORKING.map((w) => (
                      <div key={w.along + w.name}>
                        <div>∇<sub>{w.along}</sub> {w.of} = {w.rule}</div>
                        <div className="pl-5 text-gray-600 dark:text-gray-400">= {w.steps}</div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </main>
          <nav className="flex shrink-0 border-t border-gray-200 dark:border-gray-700 pb-[env(safe-area-inset-bottom)]">
            {TABS.map(({ id, name, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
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
