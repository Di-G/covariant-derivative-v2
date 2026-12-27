import { useEffect, useState, type ReactNode } from 'react';
import { Equal, Info, Minus, Plus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatThetaPi } from '../format';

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
const Swatch = ({ color }: { color: string }) => (
  <span aria-hidden className="inline-block h-[3px] w-5 shrink-0 rounded" style={{ background: color }} />
);
const PlainButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="min-h-[40px] flex-1 touch-manipulation rounded-lg border border-gray-300 px-3 text-sm">
    {children}
  </button>
);

const PlotButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="flex h-9 w-10 touch-manipulation items-center justify-center border-l border-gray-200 first:border-l-0"
  >
    {children}
  </button>
);

// The colours Plotly uses for its Viridis scale, which colours the points
const VIRIDIS = ['#440154', '#48186a', '#472d7b', '#424086', '#3b528b', '#33638d', '#2c728e', '#26828e', '#21918c',
  '#1fa088', '#28ae80', '#3fbc73', '#5ec962', '#84d44b', '#addc30', '#d8e219', '#fde725'];

const ColorScale = ({ min, max }: { min: number; max: number }) => (
  <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 px-4 py-1.5 text-xs text-gray-600">
    <span>Point colour = length |V|</span>
    <span className="font-mono">{min}</span>
    <span aria-hidden data-color-scale className="h-2.5 flex-1 rounded" style={{ background: `linear-gradient(to right, ${VIRIDIS.join(', ')})` }} />
    <span className="font-mono">{max}</span>
  </div>
);

const ComponentRow = ({ color, name, value }: { color: string; name: ReactNode; value: string }) => (
  <div className="flex items-center gap-2 py-1">
    <Swatch color={color} /><span className="flex-1 text-gray-600">{name}</span><span className="font-mono">{value}</span>
  </div>
);

const Selected = ({ info, isOuter }: { info: SelectedInfo; isOuter: boolean }) => (
  <>
    <p className="mb-2 rounded-lg bg-blue-50 px-3 py-2">
      {isOuter
        ? <>Drag the <b>grey</b> glowing vector to your point for ∇<sub>θ</sub>. For ∇<sub>r</sub>, pick a point on an inner circle.</>
        : <>Drag a glowing vector to your point: <b>black</b> for ∇<sub>r</sub>, <b>grey</b> for ∇<sub>θ</sub>.</>}
    </p>
    <ComponentRow color="red" name={<>Radial component <Vr /></>} value={info.Vr.toFixed(3)} />
    <ComponentRow color="blue" name={<>Tangential component <Vtheta /></>} value={info.Vtheta.toFixed(3)} />
    <ComponentRow color="transparent" name={<>Tangential length |<Vtheta />|·r</>} value={info.physical.toFixed(3)} />
    <ComponentRow color="black" name="Length |V|" value={Math.hypot(info.Vr, info.physical).toFixed(3)} />
  </>
);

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
  // Avoid showing "-0.000"
  const show = (value: number) => (Math.abs(value) < 0.0005 ? 0 : value).toFixed(3);
  return (
    <>
      <h2 className="mb-1 text-[15px] font-semibold text-orange-700">Covariant derivative along {along}</h2>
      {rows.map((row, i) => (
        <div key={i} className="mb-2 rounded-lg border border-gray-200 px-3 py-2">
          <div className="flex items-baseline justify-between text-base">
            <span>∇<sub>{along}</sub> {row.name} = <b className="font-mono">{show(row.result)}</b></span>
            {row.matches && <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">Matches formula</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-600">
            <Swatch color={row.movedColor} />moved {show(row.moved)} − <Swatch color={row.hereColor} />here {show(row.here)}
          </div>
          <div className="text-xs text-gray-600">Formula: {row.formula}{row.formula !== '0' && <> = {show(row.expected)}</>}</div>
        </div>
      ))}
    </>
  );
};

export function PhoneApp({ plot, info, derivative, isOuter, maxLength, sliders, keepHistory, onKeepHistory, onTryAgain, onClear, onZoom, onResetView }: {
  plot: ReactNode;
  info: SelectedInfo | null;
  derivative: Derivative | null;
  isOuter: boolean;
  maxLength: number;
  sliders: Slider[];
  keepHistory: boolean;
  onKeepHistory: (on: boolean) => void;
  onTryAgain: () => void;
  onClear: () => void;
  onZoom: (factor: number) => void;
  onResetView: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('result');
  // Picking a point or finishing a drag brings its numbers into view
  useEffect(() => { if (info) setTab('result'); }, [info, derivative?.mode]);

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-white text-gray-900">
      <header className="flex shrink-0 items-center gap-2 border-b border-gray-200 py-1.5 pl-4 pr-2">
        <h1 className="flex-1 text-[13px] font-semibold leading-tight">
          Covariant Derivative<br />
          <span className="whitespace-nowrap font-normal text-gray-600"><Vr /> = r sin(θ), <Vtheta /> = cos(θ)</span>
        </h1>
        <div className="flex overflow-hidden rounded-xl border border-gray-200 text-gray-700">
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
                    <p className="mb-2 rounded-lg bg-blue-50 px-3 py-2"><b>Tap a point</b> on the plot to start.</p>
                    <p className="text-gray-600">Move the plot with one finger and zoom with two.</p>
                  </>
                )}
                {info && (
                  <p className="mb-2 font-mono text-xs text-gray-600">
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
              </>
            )}
            {tab === 'settings' && (
              <div className="space-y-3">
                {sliders.map((s) => (
                  <label key={s.label} className="block">
                    <span className="flex justify-between"><span className="font-medium">{s.label}</span><span className="text-gray-600">{s.value}</span></span>
                    <input
                      type="range" min={s.min} max={s.max} step={s.step} value={s.position}
                      onChange={(e) => s.onChange(parseFloat(e.target.value))}
                      className="h-9 w-full"
                    />
                  </label>
                ))}
                <label className="flex min-h-[40px] items-center gap-3">
                  <input type="checkbox" checked={keepHistory} onChange={(e) => onKeepHistory(e.target.checked)} className="h-5 w-5" />
                  <span><span className="font-medium">Keep History</span><br /><span className="text-xs text-gray-600">Earlier vectors stay when you pick a new point</span></span>
                </label>
                <div className="flex"><PlainButton onClick={onClear}>Clear all vectors</PlainButton></div>
              </div>
            )}
            {tab === 'key' && (
              <div className="space-y-3">
                <ul className="space-y-1.5">
                  {([
                    ['red', <>Radial component <Vr /></>],
                    ['blue', <>Tangential component <Vtheta /></>],
                    ['black', <>Field vector; glowing: the one at r + 1</>],
                    ['gray', <>Glowing: the one at θ + 1</>],
                    ['purple', <>Vector you moved to your point</>],
                    ['cyan', <>Its radial component</>],
                    ['magenta', <>Its tangential component</>],
                  ] as [string, ReactNode][]).map(([color, text]) => (
                    <li key={color} className="flex items-center gap-2"><Swatch color={color} /><span>{text}</span></li>
                  ))}
                </ul>
                <p className="text-gray-600">
                  A moved vector stays parallel to itself. Splitting it into components at your point and subtracting the
                  red and blue ones gives the covariant derivative.
                </p>
                <div className="space-y-1 font-mono text-[13px]">
                  <div>∇<sub>r</sub> <Vr /> = ∂<sub>r</sub> <Vr /> = sin(θ)</div>
                  <div>∇<sub>r</sub> <Vtheta /> = ∂<sub>r</sub> <Vtheta /> + (1/r) <Vtheta /> = cos(θ)/r</div>
                  <div>∇<sub>θ</sub> <Vr /> = ∂<sub>θ</sub> <Vr /> − r <Vtheta /> = 0</div>
                  <div>∇<sub>θ</sub> <Vtheta /> = ∂<sub>θ</sub> <Vtheta /> + (1/r) <Vr /> = 0</div>
                </div>
              </div>
            )}
          </main>
          <nav className="flex shrink-0 border-t border-gray-200 pb-[env(safe-area-inset-bottom)]">
            {TABS.map(({ id, name, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`flex flex-1 touch-manipulation flex-col items-center gap-0.5 py-2 text-xs ${tab === id ? 'font-semibold text-blue-700' : 'text-gray-500'}`}
              >
                <Icon className="h-5 w-5" />{name}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
