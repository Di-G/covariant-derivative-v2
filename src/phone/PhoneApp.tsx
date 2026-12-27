import { useContext, useEffect, useState, type ReactNode } from 'react';
import { formatThetaPi, formatValue } from '../format';
import { DragHint } from '../DragHint';
import { GLOW_COLORS } from '../glowArrow';
import { NightContext } from './night';
import { KeyList, PlainButton, Sliders, Swatch, type KeyRow, type Slider } from './parts';
import { PhoneShell, type Tab } from './PhoneShell';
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

const Vr = () => <>V<sup>r</sup></>;
const Vtheta = () => <>V<sup>θ</sup></>;
const Gamma = ({ up, down }: { up: string; down: string }) => <>Γ<sup>{up}</sup><sub>{down}</sub></>;
// At night the black arrows are drawn in white
const useBlackName = () => (useContext(NightContext) ? 'white' : 'black');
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
        <DragHint isOuter={isOuter} />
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
  return (
    <>
      <h2 className={`mb-1 text-[15px] font-semibold ${d.mode === 'r' ? 'text-orange-700 dark:text-orange-400' : 'text-green-700 dark:text-green-400'}`}>Covariant derivative along {along}</h2>
      {rows.map((row, i) => (
        <div key={i} className="mb-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
          <div className="flex items-baseline justify-between text-base">
            <span>∇<sub>{along}</sub> {row.name} = <b className="font-mono">{formatValue(row.result)}</b></span>
            {row.matches && <span className="rounded bg-green-100 dark:bg-green-900 px-2 py-0.5 text-xs text-green-700 dark:text-green-300">Matches formula</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-gray-600 dark:text-gray-400">
            <Swatch color={row.movedColor} />moved {formatValue(row.moved)} − <Swatch color={row.hereColor} />here {formatValue(row.here)}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400">Formula: {row.formula}{row.formula !== '0' && <> = {formatValue(row.expected)}</>}</div>
          <div className="text-xs text-gray-600 dark:text-gray-400">
            Plain change ∂<sub>{along}</sub> {row.name}: {formatValue(working[i].change(info.r, info.theta))}; Γ part: {formatValue(working[i].gamma(info.r, info.theta))}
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
const PlotKey = ({ shown, dragging, hasPoint }: { shown: Set<string>; dragging: GlowKind | null; hasPoint: boolean }) => {
  const rows: KeyRow[] = [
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
      <KeyList rows={rows} />
      {shown.has('cyan') || shown.has('magenta') ? (
        <p className="text-gray-600 dark:text-gray-400">
          The moved vector stayed parallel to itself. Splitting it into components at your point and subtracting the ones that were
          already there gives the covariant derivative.
        </p>
      ) : null}
    </>
  );
};

export function PhoneApp({ plot, info, derivative, shown, dragging, isOuter, maxLength, sliders, keepHistory, onKeepHistory, night, onNight, onTryAgain, onClear, onZoom, onResetView }: {
  plot: ReactNode;
  info: SelectedInfo | null;
  derivative: Derivative | null;
  shown: Set<string>;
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
  const [tab, setTab] = useState<Tab>('result');
  // Picking a point or finishing a drag brings its numbers into view
  useEffect(() => { if (info) setTab('result'); }, [info, derivative?.mode]);

  return (
    <PhoneShell
      title="Covariant Derivative"
      formula={<><Vr /> = r sin(θ), <Vtheta /> = cos(θ)</>}
      plot={plot}
      maxLength={maxLength}
      tab={tab}
      onTab={setTab}
      resultId={`${info?.r} ${info?.theta} ${derivative?.mode}`}
      night={night}
      onNight={onNight}
      onZoom={onZoom}
      onResetView={onResetView}
    >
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
          <Sliders sliders={sliders} />
          <label className="flex min-h-[40px] items-center gap-3">
            <input type="checkbox" checked={keepHistory} onChange={(e) => onKeepHistory(e.target.checked)} className="h-5 w-5" />
            <span><span className="font-medium">Keep History</span><br /><span className="text-xs text-gray-600 dark:text-gray-400">Earlier vectors stay when you pick a new point</span></span>
          </label>
          <div className="flex"><PlainButton onClick={onClear}>Clear all vectors</PlainButton></div>
        </div>
      )}
      {tab === 'key' && (
        <div className="space-y-3">
          <PlotKey shown={shown} dragging={dragging} hasPoint={info !== null} />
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
    </PhoneShell>
  );
}
