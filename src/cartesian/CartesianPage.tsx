import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PageSwitch } from '../PageSwitch';
import { formatValue } from '../format';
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
const Rate = ({ of, along }: { of: ReactNode; along: Axis }) => <>∂{of}/∂{along}</>;

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="mb-2 rounded-lg bg-blue-50 dark:bg-blue-950 px-3 py-2" data-hint>{children}</p>
);

const DerivativeResult = ({ point, along }: { point: Point; along: Axis }) => {
  const here = fieldY(point.x, point.y);
  const from = stepFrom(point, along);
  const moved = fieldY(from.x, from.y);
  const exact = point[along] / here;
  return (
    <>
      <h2 className={`mb-1 text-[15px] font-semibold ${AXIS_TEXT[along]}`}>Change along {along}</h2>
      <div className="mb-2 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
        <div className="flex items-baseline justify-between gap-2">
          <span>Change in <Vy /> over one step</span><b className="font-mono text-base" data-step>{formatValue(moved - here)}</b>
        </div>
        <div className={`flex flex-wrap items-center gap-x-1.5 text-xs ${GREY}`}>
          <Swatch color="purple" />moved {formatValue(moved)} − <Swatch color="blue" />here {formatValue(here)}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-gray-200 dark:border-gray-700 pt-2">
          <span>Derivative at the point, <Rate of={<Vy />} along={along} /></span><b className="font-mono text-base" data-exact>{formatValue(exact)}</b>
        </div>
        <div className={`text-xs ${GREY}`}>{along}/√(x² + y²) = {point[along]}/{formatValue(here)}</div>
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

const Explanation = ({ point, along }: { point: Point; along: Axis }) => (
  <div className={`mt-3 space-y-2 ${GREY}`}>
    <p>
      You brought the vector from ({stepFrom(point, along).x}, {stepFrom(point, along).y}) to your point ({point.x}, {point.y}) and
      subtracted the one that was already there.
    </p>
    {/* Along a line through the centre, outwards or inwards, the change is steady */}
    {point[along === 'x' ? 'y' : 'x'] !== 0 && (
      <p>
        The derivative is how fast <Vy /> changes exactly at your point. The change isn't perfectly steady, so over a whole step it
        comes out different.
      </p>
    )}
  </div>
);

const PlotKey = ({ point, moved, dragging }: { point: Point | null; moved: Axis | null; dragging: Axis | null }) => {
  const glows = (along: Axis) => point !== null && !moved && dragging !== along;
  const rows: KeyRow[] = [
    [true, '#e9c1c1', <>Upright line: x stays the same</>],
    [true, '#c1c1e9', <>Level line: y stays the same</>],
    [true, '#7c7f86', <>The field's vector at each point</>],
    [point !== null, 'dot-yellow', <>Your point</>],
    [point !== null, 'blue', <>The vector at your point. All of it is <Vy />, because <Vx /> = 0</>],
    [glows('x'), AXIS_COLORS.x, <>The vector at x + 1: drag it to your point</>],
    [glows('y'), AXIS_COLORS.y, <>The vector at y + 1: drag it to your point</>],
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
  const [dragging, setDragging] = useState<Axis | null>(null);
  const [tab, setTab] = useState<Tab>('result');
  const controls = useRef<ViewControls | null>(null);

  useEffect(() => { document.title = TITLE; }, []);

  const select = (next: Point | null) => {
    setPoint(next);
    setMoved(null);
    setTab('result');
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
      night={night}
      controls={controls}
      onSelect={select}
      onDrag={setDragging}
      onMoved={(along) => { setMoved(along); setTab('result'); }}
      className={isPhone
        ? 'h-[min(100vw,54dvh)] w-full shrink-0 border-b border-gray-200 dark:border-gray-700 landscape:h-full landscape:w-1/2 landscape:border-b-0 landscape:border-r'
        : 'h-[min(850px,85vh)] w-full cursor-pointer rounded border border-gray-200'}
    />
  );
  const maxLength = Number(fieldY(gridSize, gridSize).toFixed(1));

  const result = point ? (
    <>
      <p className={`mb-2 font-mono text-xs ${GREY}`}>Point: x = {point.x}, y = {point.y}</p>
      {moved ? <DerivativeResult point={point} along={moved} /> : (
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
      {moved && <Explanation point={point} along={moved} />}
    </>
  ) : (
    <>
      <Hint><b>{isPhone ? 'Tap' : 'Click'} a point</b> on the plot to start.</Hint>
      <p className={GREY}>{isPhone ? 'Move the plot with one finger and zoom with two.' : 'Drag the plot to move it.'}</p>
    </>
  );
  const keyList = <PlotKey point={point} moved={moved} dragging={dragging} />;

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
