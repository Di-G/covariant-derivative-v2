import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import { FIELD_COLOR, buildArrow, placeArrow } from '../glowArrow';
import { NIGHT_BACKGROUND, NIGHT_COLORS, paintForNight } from '../phone/night';
import { TouchPlot, type PlotTouchApi, type ViewChange } from '../phone/TouchPlot';
import { AXIS_COLORS, USUAL_SCALE, fieldY, stepFrom, type Axis, type Point } from './field';

const AXES: Axis[] = ['x', 'y'];

// How close, in plot units, a dragged vector must be to the point to snap to it
const SNAP = 0.35;

type View = { x: [number, number]; y: [number, number] };
export type ViewControls = { zoom(factor: number): void; reset(): void };

// The square grid with the field on it, and the two glowing vectors that can be dragged to the selected point
export function CartesianPlot({ gridSize, scale, point, moved, step, night, controls, className, onSelect, onDrag, onMoved }: {
  gridSize: number;
  scale: number;
  point: Point | null;
  moved: Axis | null; // the axis along which a vector was brought to the point
  step: number; // how far away that vector came from
  night: boolean;
  controls: MutableRefObject<ViewControls | null>;
  className: string;
  onSelect: (point: Point) => void;
  onDrag: (along: Axis | null) => void;
  onMoved: (along: Axis) => void;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const touchApi = useRef<PlotTouchApi<Axis> | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [view, setView] = useState<View | null>(null); // null shows everything
  const updateSize = useCallback((width: number, height: number) => {
    setSize({ width, height });
    setView(null);
  }, []);
  // A different grid is shown whole
  useEffect(() => setView(null), [gridSize]);

  const fullView = (): View => {
    const { width, height } = size!;
    // Fits the points, the vectors one step outside the grid, and the longest arrows at the usual scale
    const side = gridSize + 1.3;
    const top = gridSize + 1.3 + USUAL_SCALE * fieldY(gridSize, gridSize + 1);
    const bottom = -(gridSize + 1.3);
    const unit = Math.min(width / (2 * side), height / (top - bottom));
    const middle = (top + bottom) / 2;
    // The plot is drawn at twice the visible size
    return { x: [-width / unit, width / unit], y: [middle - height / unit, middle + height / unit] };
  };

  useLayoutEffect(() => {
    const plot = plotRef.current;
    if (!plot || !size) return;
    const width = 2 * size.width;
    const height = 2 * size.height;
    const { x: rangeX, y: rangeY } = view ?? fullView();
    const ink = (color: string) => (night && NIGHT_COLORS[color]) || color;
    const tipOf = ({ x, y }: Point): Point => ({ x, y: y + fieldY(x, y) * scale });
    const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

    const whole = Array.from({ length: 2 * gridSize + 1 }, (_, i) => i - gridSize);
    // At the centre the field has a sharp corner and no derivative, so it isn't offered
    const points = whole.flatMap((y) => whole.map((x) => ({ x, y }))).filter(({ x, y }) => x !== 0 || y !== 0);
    // Where the vectors to compare with come from: both to choose from, or the one that was moved
    const sources = !point ? []
      : moved ? [{ along: moved, base: stepFrom(point, moved, step) }]
      : AXES.map((along) => ({ along, base: stepFrom(point, along) }));

    const end = gridSize + 1;
    const data: Plotly.Data[] = [];
    for (let at = -end; at <= end; at++) {
      // Pale and thin, because the upright lines run under the vectors
      const line = { type: 'scatter', mode: 'lines', hoverinfo: 'skip', line: { color: 'rgba(150,150,150,0.3)', width: 1 } } as const;
      data.push({ ...line, x: [at, at], y: [-end, end] });
      data.push({ ...line, x: [-end, end], y: [at, at] });
    }
    data.push({
      type: 'scatter', mode: 'markers', hoverinfo: 'skip', x: points.map((p) => p.x), y: points.map((p) => p.y),
      marker: { size: 6, color: points.map((p) => fieldY(p.x, p.y)), colorscale: 'Viridis', line: { color: 'white', width: 1 } },
    });
    for (const { along, base } of sources) {
      data.push({
        type: 'scatter', mode: 'markers', hoverinfo: 'skip', x: [base.x], y: [base.y],
        marker: { size: 8, color: AXIS_COLORS[along], line: { color: 'white', width: 1 } },
      });
    }
    if (point) {
      data.push({
        type: 'scatter', mode: 'markers', hoverinfo: 'skip', x: [point.x], y: [point.y],
        marker: { size: 12, color: 'yellow', line: { color: 'black', width: 2 } },
      });
    }

    const arrow = (base: Point, tip: Point, color: string, bold: boolean): Partial<Plotly.Annotations> => ({
      x: tip.x, y: tip.y, ax: base.x, ay: base.y, xref: 'x', yref: 'y', axref: 'x', ayref: 'y', text: '',
      showarrow: true, arrowhead: 2, arrowsize: bold ? 0.5 : 1, arrowwidth: bold ? 3 : 1.8, arrowcolor: color,
    });
    const annotations = points
      .filter((p) => !(point && samePoint(p, point)) && !sources.some(({ base }) => samePoint(p, base)))
      .map((p) => arrow(p, tipOf(p), FIELD_COLOR, false));
    if (point) {
      const atPoint = [{ length: fieldY(point.x, point.y), color: 'blue' }];
      if (moved) {
        const from = sources[0].base;
        if (fieldY(from.x, from.y) > 0) annotations.push(arrow(from, tipOf(from), AXIS_COLORS[moved], true));
        atPoint.push({ length: fieldY(from.x, from.y), color: 'purple' });
      }
      // The shorter one goes on top, so both tips can be seen
      atPoint.sort((a, b) => b.length - a.length);
      for (const { length, color } of atPoint) {
        if (length > 0) annotations.push(arrow(point, { x: point.x, y: point.y + length * scale }, color, true));
      }
    }
    const label = (x: number, y: number, text: string, xshift: number, yshift: number): Partial<Plotly.Annotations> => ({
      x, y, xref: 'x', yref: 'y', text, showarrow: false, xshift, yshift, font: { size: 11, color: 'black' },
    });
    for (const at of whole) {
      if (at === 0) continue;
      annotations.push(label(at, 0, String(at), 9, -9), label(0, at, String(at), -9, -8));
    }
    annotations.push(label(end, 0, 'x', 9, -9), label(0, end, 'y', -9, 9));

    const axis = { zeroline: true, zerolinecolor: '#b4b8bf', zerolinewidth: 1, showgrid: false, showticklabels: false };
    const layout: Partial<Plotly.Layout> = {
      annotations, width, height, showlegend: false, dragmode: false, plot_bgcolor: 'white', paper_bgcolor: 'white',
      margin: { l: 0, r: 0, t: 0, b: 0 }, xaxis: { ...axis, range: [...rangeX] }, yaxis: { ...axis, range: [...rangeY] },
    };
    if (night) {
      paintForNight([...data, ...annotations]);
      layout.plot_bgcolor = NIGHT_BACKGROUND;
      layout.paper_bgcolor = NIGHT_BACKGROUND;
      for (const a of [layout.xaxis!, layout.yaxis!]) a.zerolinecolor = '#4b5563';
    }
    Plotly.react(plot, data, layout, { displayModeBar: false, doubleClick: false });

    // The glowing vectors, and the one being dragged, are drawn on top
    const toPixel = ({ x, y }: Point) => ({
      px: (x - rangeX[0]) / (rangeX[1] - rangeX[0]) * width,
      py: (rangeY[1] - y) / (rangeY[1] - rangeY[0]) * height,
    });
    const drawOverlay = (el: HTMLElement, base: Point, vector: number, gap: number) => {
      const from = toPixel(base);
      el.style.left = `${from.px}px`;
      el.style.top = `${from.py}px`;
      placeArrow(el, from, toPixel({ x: base.x, y: base.y + vector * scale }), 3, gap);
    };
    const overlays = (moved ? [] : sources).map(({ along, base }) => {
      const el = document.createElement('div');
      const vector = fieldY(base.x, base.y);
      const show = () => {
        buildArrow(el, ink(AXIS_COLORS[along]), true);
        drawOverlay(el, base, vector, 6);
      };
      el.className = 'glow-overlay';
      el.dataset.glow = along;
      show();
      plot.append(el);
      return { along, base, vector, el, show };
    });

    const toScreen = (p: Point): Point => {
      const rect = plot.getBoundingClientRect();
      const { px, py } = toPixel(p);
      return { x: rect.left + px, y: rect.top + py };
    };
    let dragged: { overlay: (typeof overlays)[number]; at: Point } | null = null;
    touchApi.current = {
      glows: () => overlays.map(({ along, base }) => ({ kind: along, base: toScreen(base), tip: toScreen(tipOf(base)) })),
      pointNear: (at, reach) => {
        const distances = points.map((p) => {
          const { x, y } = toScreen(p);
          return Math.hypot(x - at.x, y - at.y);
        });
        const nearest = distances.indexOf(Math.min(...distances));
        return distances[nearest] < reach ? nearest : null;
      },
      selectPoint: (index) => {
        if (!point || !samePoint(points[index], point)) onSelect(points[index]);
      },
      startDrag: (along) => {
        const overlay = overlays.find((o) => o.along === along);
        if (!overlay) return;
        dragged = { overlay, at: overlay.base };
        buildArrow(overlay.el, ink('purple'), false);
        drawOverlay(overlay.el, overlay.base, overlay.vector, 0);
        onDrag(along);
      },
      // The vector slides along its axis, between its own place and the point
      moveDrag: (to) => {
        if (!dragged || !point) return;
        const { along, vector, el } = dragged.overlay;
        const start = toScreen(point);
        const next = toScreen(stepFrom(point, along));
        const done = along === 'x' ? (to.x - start.x) / (next.x - start.x) : (to.y - start.y) / (next.y - start.y);
        const step = Math.max(0, Math.min(1, done));
        dragged.at = { ...point, [along]: point[along] + step };
        drawOverlay(el, dragged.at, vector, 0);
      },
      endDrag: () => {
        if (!dragged || !point) return;
        const { overlay, at } = dragged;
        dragged = null;
        onDrag(null);
        if (at[overlay.along] - point[overlay.along] <= SNAP) onMoved(overlay.along);
        else overlay.show();
      },
    };
    return () => overlays.forEach(({ el }) => el.remove());
    // The handlers only set state, so they needn't redraw the plot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridSize, scale, point, moved, step, night, size, view]);

  useEffect(() => {
    const plot = plotRef.current;
    return () => { if (plot) Plotly.purge(plot); };
  }, []);

  // Zoom stays between half and eight times the full view
  const limitScale = (factor: number) => {
    if (!size) return 1;
    const full = fullView().x;
    const { x } = view ?? fullView();
    const zoomNow = (full[1] - full[0]) / (x[1] - x[0]);
    return Math.max(0.5 / zoomNow, Math.min(8 / zoomNow, factor));
  };
  const changeView = (change: ViewChange) => {
    if (!size) return;
    const { x, y } = view ?? fullView();
    const width = 2 * size.width;
    const height = 2 * size.height;
    const xAt = (px: number) => x[0] + (px - change.x) / change.scale / width * (x[1] - x[0]);
    const yAt = (py: number) => y[1] - (py - change.y) / change.scale / height * (y[1] - y[0]);
    setView({ x: [xAt(0), xAt(width)], y: [yAt(height), yAt(0)] });
  };
  controls.current = {
    // Zooms around the middle
    zoom: (factor) => {
      if (!size) return;
      const by = limitScale(factor);
      changeView({ scale: by, x: size.width * (1 - by), y: size.height * (1 - by) });
    },
    reset: () => setView(null),
  };

  return (
    <TouchPlot plotRef={plotRef} api={touchApi} onSize={updateSize} limitScale={limitScale} onViewChange={changeView} className={className} />
  );
}
