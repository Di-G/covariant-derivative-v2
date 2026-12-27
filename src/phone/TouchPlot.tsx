import { useEffect, useRef, type MutableRefObject, type PointerEvent, type RefObject } from 'react';

type Point = { x: number; y: number };
export type GlowKind = 'r' | 'theta';
export type VectorKind = GlowKind | 'red' | 'blue';

// What the plot lets fingers do. All positions are in screen pixels.
export type PlotTouchApi = {
  glows(): { kind: GlowKind; base: Point; tip: Point }[];
  arrows(): { kind: 'red' | 'blue'; base: Point; tip: Point }[];
  pointNear(at: Point, reach: number): number | null;
  selectPoint(index: number): void;
  startDrag(kind: VectorKind): void;
  moveDrag(base: Point): void;
  endDrag(): void;
};

// How the drawn plot is shifted and scaled while fingers are moving it
export type ViewChange = { scale: number; x: number; y: number };

type Gesture =
  | { type: 'press'; from: Point; vector: { kind: VectorKind; base: Point } | null }
  | { type: 'vector'; from: Point; base: Point }
  | { type: 'move'; from: Point; start: ViewChange }
  | { type: 'pinch'; distance: number; anchor: Point; start: ViewChange };

const GLOW_REACH = 28;
// Smaller, so that these arrows don't get in the way of a glowing vector next to them
const ARROW_REACH = 20;
const POINT_REACH = 30;
const MOVE_START = 7;
const UNCHANGED: ViewChange = { scale: 1, x: 0, y: 0 };

const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middleOf = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

const distanceToLine = (p: Point, a: Point, b: Point) => {
  const length2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const along = length2 === 0 ? 0 : ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length2;
  const t = Math.max(0, Math.min(1, along));
  return distanceOf(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
};

// One finger drags a glowing vector or a red or blue arrow, or moves the plot, two fingers zoom, a tap picks a point.
// The plot is drawn twice as wide and high as what is shown, so moving it reveals ready-drawn parts.
export function TouchPlot({ plotRef, api, onSize, limitScale, onViewChange, className }: {
  plotRef: RefObject<HTMLDivElement>;
  api: MutableRefObject<PlotTouchApi | null>;
  onSize: (width: number, height: number) => void;
  limitScale: (scale: number) => number;
  onViewChange: (change: ViewChange) => void;
  className: string;
}) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const change = useRef<ViewChange>(UNCHANGED);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(() => {
      if (frame.clientWidth > 0 && frame.clientHeight > 0) onSize(frame.clientWidth, frame.clientHeight);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [onSize]);

  const show = (next: ViewChange) => {
    change.current = next;
    const plot = plotRef.current;
    if (plot) plot.style.transform = next === UNCHANGED ? '' : `translate(${next.x}px, ${next.y}px) scale(${next.scale})`;
  };

  // Redraw the plot where the fingers left it
  const settle = () => {
    const done = change.current;
    if (done === UNCHANGED) return;
    show(UNCHANGED);
    onViewChange(done);
  };

  // Position inside the drawn plot, before any shift or scale
  const inPlot = (p: Point): Point => {
    const frame = frameRef.current!.getBoundingClientRect();
    return { x: p.x - frame.left + frame.width / 2, y: p.y - frame.top + frame.height / 2 };
  };

  const startPinch = () => {
    const [a, b] = [...fingers.current.values()];
    const middle = inPlot(middleOf(a, b));
    const start = change.current;
    gesture.current = {
      type: 'pinch',
      distance: Math.max(1, distanceOf(a, b)),
      anchor: { x: (middle.x - start.x) / start.scale, y: (middle.y - start.y) / start.scale },
      start,
    };
  };

  const handleDown = (e: PointerEvent<HTMLDivElement>) => {
    if (fingers.current.size >= 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // A second finger doesn't disturb a vector that is being dragged
    if (gesture.current?.type === 'vector') return;
    const at = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, at);
    if (fingers.current.size === 2) {
      startPinch();
      return;
    }
    const vectors = [
      ...(api.current?.glows() ?? []).map((glow) => ({ ...glow, reach: GLOW_REACH })),
      ...(api.current?.arrows() ?? []).map((arrow) => ({ ...arrow, reach: ARROW_REACH })),
    ];
    const nearest = vectors
      .map((vector) => ({ ...vector, closeness: distanceToLine(at, vector.base, vector.tip) / vector.reach }))
      .sort((a, b) => a.closeness - b.closeness)[0];
    gesture.current = { type: 'press', from: at, vector: nearest && nearest.closeness <= 1 ? nearest : null };
  };

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.has(e.pointerId)) return;
    const at = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, at);
    let g = gesture.current;
    if (!g) return;

    if (g.type === 'press') {
      if (distanceOf(at, g.from) < MOVE_START) return;
      if (g.vector) {
        api.current?.startDrag(g.vector.kind);
        g = { type: 'vector', from: g.from, base: g.vector.base };
      } else {
        g = { type: 'move', from: g.from, start: change.current };
      }
      gesture.current = g;
    }

    if (g.type === 'vector') {
      // The vector keeps its distance from the finger, so it can be held anywhere
      api.current?.moveDrag({ x: g.base.x + at.x - g.from.x, y: g.base.y + at.y - g.from.y });
    } else if (g.type === 'move') {
      show({ scale: g.start.scale, x: g.start.x + at.x - g.from.x, y: g.start.y + at.y - g.from.y });
    } else {
      const [a, b] = [...fingers.current.values()];
      const middle = inPlot(middleOf(a, b));
      const scale = limitScale(g.start.scale * distanceOf(a, b) / g.distance);
      show({ scale, x: middle.x - g.anchor.x * scale, y: middle.y - g.anchor.y * scale });
    }
  };

  const handleEnd = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    const [remaining] = fingers.current.values();
    if (g?.type === 'pinch' && remaining) {
      // The finger that is still down goes on moving the plot
      gesture.current = { type: 'move', from: remaining, start: change.current };
      return;
    }
    gesture.current = null;
    if (!g) return;
    if (g.type === 'vector') {
      // An interrupted drag goes back to where it started
      if (cancelled) api.current?.moveDrag(g.base);
      api.current?.endDrag();
    } else if (g.type === 'press') {
      const index = cancelled ? null : api.current?.pointNear(g.from, POINT_REACH) ?? null;
      if (index !== null) api.current?.selectPoint(index);
    } else {
      settle();
    }
  };

  return (
    <div ref={frameRef} className={`relative isolate select-none overflow-hidden ${className}`}>
      <div
        ref={plotRef}
        className="phone-plot"
        style={{ position: 'absolute', left: '-50%', top: '-50%', width: '200%', height: '200%', transformOrigin: '0 0' }}
      />
      <div
        role="application"
        aria-label="Vector field plot. Tap a point to select it."
        className="absolute inset-0 z-[1002] touch-none"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={(e) => handleEnd(e, false)}
        onPointerCancel={(e) => handleEnd(e, true)}
      />
    </div>
  );
}
