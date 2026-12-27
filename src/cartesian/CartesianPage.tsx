import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageSwitch } from '../PageSwitch';
import { formatValue } from '../format';
import { FIELD_COLOR } from '../glowArrow';
import { PhoneShell, type Tab } from '../phone/PhoneShell';
import { ColorScale, KeyList, PlainButton, Sliders, Swatch, type KeyRow, type Slider } from '../phone/parts';
import { CartesianPlot, type ViewControls } from './CartesianPlot';
import { AXIS_COLORS, USUAL_SCALE, fieldY, stepFrom, type Axis, type Point } from './field';

export type PageProps = { isPhone: boolean; night: boolean; setNight: (on: boolean) => void };

const TITLE = 'Derivatives of a Vector Field';
const Vx = () => <>V<sub>x</sub></>;
const Vy = () => <>V<sub>y</sub></>;
const FORMULA = <><Vx /> = 0, <Vy /> = √(x² + y²)</>;
const GREY = 'text-gray-600 dark:text-gray-400';
const AXIS_TEXT: Record<Axis, string> = { x: 'text-orange-700 dark:text-orange-400', y: 'text-green-700 dark:text-green-400' };
const Rate = ({ of, along }: { of: ReactNode; along: Axis }) => <span className="whitespace-nowrap">∂{of}/∂{along}</span>;

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 rounded-lg bg-blue-50 dark:bg-blue-950 px-3 py-2" data-hint>{children}</p>
);

const STEPS = [1, 0.5, 0.1];
// Avoids showing 3.1 as 3.1000000000000001
const short = (value: number) => Number(value.toFixed(1));

const DerivativeResult = ({ point, along, step, triedSteps, onStep }: {
  point: Point; along: Axis; step: number; triedSteps: number[]; onStep: (step: number) => void;
}) => {
  const here = fieldY(point.x, point.y);
  const movedFrom = (by: number) => {
    const { x, y } = stepFrom(point, along, by);
    return fieldY(x, y);
  };
  const cell = 'py-1 pl-2 text-right font-mono';
  return (
    <>
      <h2 className={`mb-1 text-[15px] font-semibold ${AXIS_TEXT[along]}`}>Change along {along} at ({point.x}, {point.y})</h2>
      <div className="mb-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
        <table className="w-full" data-steps>
          <thead className={`text-xs ${GREY}`}>
            <tr>
              <th className="pb-1 text-left font-normal">Step size</th>
              <th className="whitespace-nowrap pb-1 pl-2 text-right font-normal">Change in <Vy /></th>
              <th className="whitespace-nowrap pb-1 pl-2 text-right font-normal">Change ÷ step</th>
            </tr>
          </thead>
          <tbody>
            {STEPS.map((size) => {
              const change = movedFrom(size) - here;
              const isNow = size === step;
              return (
                <tr key={size} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="py-1">
                    <button
                      type="button"
                      aria-pressed={isNow}
                      onClick={(e) => {
                        onStep(size);
                        // Brings the next row into view too, so the numbers can be compared
                        e.currentTarget.closest('tr')?.nextElementSibling?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                      }}
                      className={`min-h-[34px] w-14 touch-manipulation rounded-lg border font-mono ${isNow ? 'border-blue-600 bg-blue-600 text-white' : 'border-blue-600 text-blue-700 dark:text-blue-400'}`}
                    >
                      {size}
                    </button>
                  </td>
                  {triedSteps.includes(size)
                    ? <><td className={cell}>{formatValue(change)}</td><td className={cell}>{formatValue(change / size)}</td></>
                    : <td colSpan={2} className={`py-1 pl-2 text-right text-xs ${GREY}`}>Try this step</td>}
                </tr>
              );
            })}
            <tr className="border-t-2 border-gray-300 dark:border-gray-600">
              <td colSpan={2} className="py-1">
                Exactly at the point, <Rate of={<Vy />} along={along} />
                <span className={`block text-xs ${GREY}`}>{along}/√(x² + y²) = {point[along]}/{formatValue(here)}</span>
              </td>
              <td className={`${cell} text-base font-bold`} data-exact>{formatValue(point[along] / here)}</td>
            </tr>
          </tbody>
        </table>
        <div className={`mt-1 flex flex-wrap items-center gap-x-1.5 text-xs ${GREY}`}>
          Step {step}: <Swatch color="purple" />moved {formatValue(movedFrom(step))} − <Swatch color="blue" />here {formatValue(here)}
        </div>
      </div>
      <div className="mb-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <span><Rate of={<Vx />} along={along} /></span><b className="font-mono text-base">0</b>
        </div>
        <div className={`text-xs ${GREY}`}><Vx /> is 0 everywhere, so it never changes.</div>
      </div>
    </>
  );
};

const Explanation = ({ point, along, step }: { point: Point; along: Axis; step: number }) => {
  const from = stepFrom(point, along, step);
  // Along a line through the centre the change is steady
  const isSteady = point[along === 'x' ? 'y' : 'x'] === 0;
  return (
    <div className={`mt-3 space-y-2 ${GREY}`}>
      <p>
        The vector from ({short(from.x)}, {short(from.y)}) was brought to your point ({point.x}, {point.y}), and the one already there
        was subtracted. Dividing by the step gives the change per unit.
      </p>
      <p>
        {isSteady
          ? <>Here <Vy /> changes steadily, so every step size gives the exact derivative.</>
          : <>The smaller the step, the closer this gets to the derivative: how fast <Vy /> changes exactly at your point.</>}
      </p>
    </div>
  );
};

const PlotKey = ({ point, moved, step, dragging }: { point: Point | null; moved: Axis | null; step: number; dragging: Axis | null }) => {
  const source = (along: Axis): KeyRow => [
    point !== null && (moved ? moved === along : dragging !== along),
    AXIS_COLORS[along],
    moved ? <>The vector at {along} + {step}, where the moved one came from</> : <>The vector at {along} + 1: drag it to your point</>,
  ];
  const rows: KeyRow[] = [
    [true, FIELD_COLOR, <>The field's vector at each point</>],
    [point !== null, 'dot-yellow', <>Your point</>],
    [point !== null, 'blue', <>The vector at your point. All of it is <Vy />, because <Vx /> = 0</>],
    source('x'),
    source('y'),
    [dragging !== null || moved !== null, 'purple', dragging ? <>The vector you are moving</> : <>The vector you moved to your point</>],
  ];
  return <KeyList rows={rows} />;
};

const Formulas = () => (
  <section>
    <h2 className="mb-1 font-semibold">Derivatives</h2>
    <p className={`mb-2 ${GREY}`}>How fast <Vx /> and <Vy /> change along x and along y. For this field:</p>
    <div className="space-y-2 font-mono text-[13px]">
      <div><Rate of={<Vy />} along="x" /> = x/√(x² + y²)</div>
      <div><Rate of={<Vy />} along="y" /> = y/√(x² + y²)</div>
      <div><Rate of={<Vx />} along="x" /> = 0, <Rate of={<Vx />} along="y" /> = 0</div>
    </div>
  </section>
);

// Everything here is in x and y only: the page for learning ordinary derivatives of a vector field
export function CartesianPage({ isPhone, night, setNight }: PageProps) {
  const [gridSize, setGridSize] = useState(4);
  const [scale, setScale] = useState(USUAL_SCALE);
  const [point, setPoint] = useState<Point | null>(null);
  const [moved, setMoved] = useState<Axis | null>(null);
  const [step, setStep] = useState(1);
  const [triedSteps, setTriedSteps] = useState([1]);
  const [dragging, setDragging] = useState<Axis | null>(null);
  const [tab, setTab] = useState<Tab>('result');
  const controls = useRef<ViewControls | null>(null);

  useEffect(() => { document.title = TITLE; }, []);

  const select = (next: Point | null) => {
    setPoint(next);
    setMoved(null);
    setTab('result');
  };

  // A finished drag starts with a step of 1, the distance it was dragged
  const finishDrag = (along: Axis) => {
    setMoved(along);
    setStep(1);
    setTriedSteps([1]);
    setTab('result');
  };
  const changeStep = (next: number) => {
    setStep(next);
    setTriedSteps((tried) => [...tried, next]);
  };

  const sliders: Slider[] = [
    { label: 'Vector Scale', value: scale.toFixed(2), min: 0.08, max: 0.6, step: 0.04, position: scale, onChange: setScale },
    {
      label: 'Grid Size', value: `${-gridSize} to ${gridSize}`, min: 3, max: 6, step: 1, position: gridSize,
      onChange: (next) => { setGridSize(next); setPoint(null); setMoved(null); },
    },
  ];

  const plot = (
    <CartesianPlot
      gridSize={gridSize}
      scale={scale}
      point={point}
      moved={moved}
      step={step}
      night={night}
      controls={controls}
      onSelect={select}
      onDrag={setDragging}
      onMoved={finishDrag}
      className={isPhone
        ? 'h-[min(100vw,54dvh)] w-full shrink-0 border-b border-gray-200 dark:border-gray-700 landscape:h-full landscape:w-1/2 landscape:border-b-0 landscape:border-r'
        : 'h-[min(850px,85vh)] w-full cursor-pointer rounded border border-gray-200'}
    />
  );
  const maxLength = Number(fieldY(gridSize, gridSize).toFixed(1));

  const result = point ? (
    <>
      {!moved && <p className={`mb-2 font-mono text-xs ${GREY}`}>Point: x = {point.x}, y = {point.y}</p>}
      {moved ? <DerivativeResult point={point} along={moved} step={step} triedSteps={triedSteps} onStep={changeStep} /> : (
        <>
          <Hint>
            Drag a glowing vector to your point: <b className={AXIS_TEXT.x}>orange</b> for the change along x,{' '}
            <b className={AXIS_TEXT.y}>green</b> for the change along y.
          </Hint>
          <div className="flex items-center justify-between py-1"><span className={GREY}><Vx /></span><span className="font-mono">0</span></div>
          <div className="flex items-center gap-2 py-1">
            <Swatch color="blue" />
            <span className={`flex-1 ${GREY}`}>
              <Vy /><span className="block text-xs">√(x² + y²) = √({point.x ** 2} + {point.y ** 2})</span>
            </span>
            <span className="font-mono">{formatValue(fieldY(point.x, point.y))}</span>
          </div>
        </>
      )}
      <div className="mt-2 flex gap-2">
        {moved && <PlainButton onClick={() => setMoved(null)}>Drag again</PlainButton>}
        <PlainButton onClick={() => select(null)}>Clear</PlainButton>
      </div>
      {moved && <Explanation point={point} along={moved} step={step} />}
    </>
  ) : (
    <>
      <Hint><b>{isPhone ? 'Tap' : 'Click'} a point</b> on the plot to start.</Hint>
      <p className={GREY}>{isPhone ? 'Move the plot with one finger and zoom with two.' : 'Drag the plot to move it.'}</p>
    </>
  );
  const keyList = <PlotKey point={point} moved={moved} step={step} dragging={dragging} />;

  if (isPhone) {
    return (
      <PhoneShell
        title={TITLE}
        formula={FORMULA}
        plot={plot}
        maxLength={maxLength}
        tab={tab}
        onTab={setTab}
        resultId={`${point?.x} ${point?.y} ${moved}`}
        night={night}
        onNight={setNight}
        onZoom={(factor) => controls.current?.zoom(factor)}
        onResetView={() => controls.current?.reset()}
      >
        {tab === 'result' && result}
        {tab === 'settings' && <div className="space-y-3"><Sliders sliders={sliders} /></div>}
        {tab === 'key' && <div className="space-y-3">{keyList}<Formulas /></div>}
      </PhoneShell>
    );
  }

  const viewButton = (name: string, onClick: () => void) => (
    <button type="button" className="rounded border border-gray-300 bg-white px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1" onClick={onClick}>
      {name}
    </button>
  );
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <div className="mx-auto max-w-6xl p-4">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold">{TITLE}: {FORMULA}</h1>
          <PageSwitch className="px-4 py-[3px] text-sm" />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr),320px] items-start gap-6">
          <div>
            {plot}
            <ColorScale min={1} max={maxLength} />
          </div>
          <div className="space-y-4 text-sm">
            <div className="flex gap-2">
              {viewButton('Zoom In', () => controls.current?.zoom(1.25))}
              {viewButton('Zoom Out', () => controls.current?.zoom(1 / 1.25))}
              {viewButton('Reset View', () => controls.current?.reset())}
            </div>
            <div className="rounded border p-3">{result}</div>
            <div className="rounded border p-3"><h2 className="mb-2 font-semibold">On the plot now</h2>{keyList}</div>
            <div className="rounded border p-3"><Formulas /></div>
            <div className="rounded border p-3"><Sliders sliders={sliders} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
