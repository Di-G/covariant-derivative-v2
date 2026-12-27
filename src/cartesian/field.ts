import { GLOW_COLORS } from '../glowArrow';

// The same field as on the polar page: V^r = r sin(θ), V^θ = cos(θ) is Vx = 0, Vy = √(x² + y²)
export const fieldY = (x: number, y: number) => Math.hypot(x, y);

// Keeps the arrows from running into the next point on the usual grid
export const USUAL_SCALE = 0.16;

export type Axis = 'x' | 'y';
export const AXIS_COLORS: Record<Axis, string> = { x: GLOW_COLORS.r, y: GLOW_COLORS.theta };
export type Point = { x: number; y: number };

// The point one step further along an axis
export const stepFrom = ({ x, y }: Point, along: Axis, step = 1): Point =>
  along === 'x' ? { x: x + step, y } : { x, y: y + step };
