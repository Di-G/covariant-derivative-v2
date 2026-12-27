import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';

function linspace(start: number, end: number, num: number): number[] {
  if (num === 1) return [start];
  const step = (end - start) / (num - 1);
  return Array.from({ length: num }, (_, i) => start + step * i);
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(a), y = Math.abs(b);
  while (y !== 0) { const t = x % y; x = y; y = t; }
  return x === 0 ? 1 : x;
}

function formatThetaPi(thetaRad: number): string {
  const twoPi = 2 * Math.PI;
  let t = thetaRad % twoPi; if (t < 0) t += twoPi;
  const ratio = t / Math.PI;
  const tol = 1e-6;
  let bestN = Math.round(ratio);
  let bestD = 1;
  let bestErr = Math.abs(ratio - bestN / bestD);
  for (let d = 1; d <= 24; d++) {
    const n = Math.round(ratio * d);
    const err = Math.abs(ratio - n / d);
    if (err + 1e-12 < bestErr) { bestErr = err; bestN = n; bestD = d; }
  }
  const g = gcdInt(bestN, bestD);
  let n = bestN / g;
  let d = bestD / g;
  if (Math.abs(ratio) < tol) { n = 0; d = 1; }
  if (Math.abs(ratio - 2) < tol) { n = 2; d = 1; }
  if (n === 0) return '0';
  if (d === 1) return n === 1 ? 'π' : `${n}π`;
  const coeff = n === 1 ? 'π' : `${n}π`;
  return `${coeff}/${d}`;
}

// (drag-to-copy removed)

export default function App() {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef<boolean>(false);

  const [scale, setScale] = useState<number>(0.3);
  const [densityIdx, setDensityIdx] = useState<number>(3);
  const [maxRadiusIdx, setMaxRadiusIdx] = useState<number>(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [panEnabled, setPanEnabled] = useState<boolean>(false);
  const [showLabelsBox, setShowLabelsBox] = useState<boolean>(false);
  const [keepHistory, setKeepHistory] = useState<boolean>(false);
  const preserveParallel = true; // Always on
  const [preservedCopies, setPreservedCopies] = useState<{
    base: { x: number; y: number };
    purpleEnd: { x: number; y: number };
    cyanEnd: { x: number; y: number };
    magentaEnd: { x: number; y: number };
    mode: 'r' | 'theta';
    isYellowDotMode?: boolean; // Flag to indicate if created from yellow dot mode
  }[]>([]);
  // Persist red/blue decomposition of previously selected points
  const [preservedSelections, setPreservedSelections] = useState<{
    base: { x: number; y: number };
    redEnd: { x: number; y: number };
    blueEnd: { x: number; y: number };
    purpleEnd: { x: number; y: number };
  }[]>([]);
  // UI: whether the covariant derivative overlay is minimized
  const [covarBoxMinimized, setCovarBoxMinimized] = useState<boolean>(false);
  // (drag-to-copy removed)
  const initialRangesRef = useRef<{ x: [number, number]; y: [number, number] } | null>(null);
  // Cached grid for snapping/dragging
  const gridRef = useRef<{
    X: number[];
    Y: number[];
    U: number[];
    V: number[];
    R: number[];
    ThetaRad: number[];
    maxRadius: number;
    thetaValsRad: number[];
    rVals: number[];
  } | null>(null);
  // Drag state
  const dragRef = useRef<{
    active: boolean;
    component: 'red' | 'blue' | 'black' | null;
    line: 'radial' | 'circle' | null;
    r0: number; // initial
    theta0Rad: number; // initial
    currentR: number;
    currentThetaRad: number;
    blackVec?: { dx: number; dy: number }; // original black vector in cartesian
    // temp overlay ids
    overlayAdded: boolean;
    // optional constraints for glow-drag along a fixed radial segment
    glowMinR?: number;
    glowMaxR?: number;
    glowThetaRad?: number;
    // optional constraints for theta-glow drag along a fixed circle segment
    glowFixedR?: number;
    glowThetaMinRad?: number;
    glowThetaMaxRad?: number;
    // special flag for yellow dot mode
    specialYellowDotMode?: boolean;
  }>({ active: false, component: null, line: null, r0: 0, theta0Rad: 0, currentR: 0, currentThetaRad: 0, overlayAdded: false });

  // Throttle drag updates to animation frames for smoother dragging
  const rafDragIdRef = useRef<number | null>(null);
  const pendingDragClientRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const suppressGlowRef = useRef<boolean>(false);
  const glowHiddenIdxRef = useRef<number | null>(null);
  const thetaGlowHiddenIdxRef = useRef<number | null>(null);
  const prevSelectedRef = useRef<number | null>(null);
  const glowSuppressedSelectionIdxRef = useRef<number | null>(null);
  const panWasEnabledDuringDragRef = useRef<boolean>(false);

  const density = useMemo(() => [1, 2, 3, 4, 4.5, 5, 6][densityIdx], [densityIdx]);
  const maxRadius = useMemo(() => [5, 6, 7, 8][maxRadiusIdx], [maxRadiusIdx]);

  const description = useMemo(
    () => (
      [
        'Cardinal directions only',
        'Every π/4',
        'Every π/6',
        'Every π/8',
        'Common angles (π multiples)',
        'Every π/10',
        'Every π/12',
      ][densityIdx]
    ),
    [densityIdx]
  );

  // Derived values for selected point (for panel)
  const selectedInfo = useMemo(() => {
    if (!plotRef.current || selectedIndex === null) return null;
    const densityVal = density;
    const maxR = maxRadius;

    const rVals: number[] = [];
    for (let r = 1; r <= maxR; r += 1) rVals.push(r);

    let baseAngles: number[];
    if (Math.abs(densityVal - 4.5) < 0.1) baseAngles = [0, 30, 45, 60, 90];
    else baseAngles = linspace(0, 90, Math.round(densityVal) + 1);
    const allAngles: number[] = [];
    for (const a of baseAngles) { allAngles.push(a, 180 - a, 180 + a, 360 - a); }
    const thetaVals = [...new Set(allAngles)].sort((a,b)=>a-b).map(deg => deg * Math.PI / 180);

    const R: number[] = [], ThetaRad: number[] = [], X: number[] = [], Y: number[] = [];
    for (let i = 0; i < rVals.length; i++) {
      for (let j = 0; j < thetaVals.length; j++) {
        const r = rVals[i];
        const t = thetaVals[j];
        R.push(r);
        ThetaRad.push(t);
        X.push(r * Math.cos(t));
        Y.push(r * Math.sin(t));
      }
    }
    const r = R[selectedIndex];
    const theta = ThetaRad[selectedIndex];
    const x = X[selectedIndex];
    const y = Y[selectedIndex];
    const Vr = r * Math.sin(theta);
    const Vtheta = Math.cos(theta);
    const physical = Math.abs(Vtheta) * r;
    return { r, theta, x, y, Vr, Vtheta, physical };
  }, [selectedIndex, density, maxRadius]);

  // Differences at selected base when a preserved (purple with cyan/magenta) exists at the same base
  const diffInfo = useMemo(() => {
    if (selectedIndex === null) return null;
    const grid = gridRef.current; if (!grid) return null;
    const { X, Y, R, ThetaRad } = grid;
    const x = X[selectedIndex];
    const y = Y[selectedIndex];
    const r = R[selectedIndex];
    const theta = ThetaRad[selectedIndex];
    // find latest preserved copy at this base
    let match: (typeof preservedCopies)[number] | null = null;
    for (let i = preservedCopies.length - 1; i >= 0; i--) {
      const c = preservedCopies[i];
      if (Math.hypot(c.base.x - x, c.base.y - y) < 1e-9) { match = c; break; }
    }
    if (!match) return null;
    // red/blue at P
    const VrRed = r * Math.sin(theta);
    const VthetaPhysicalBlue = Math.cos(theta) * r;
    const VthetaBlueComponent = VthetaPhysicalBlue / Math.max(1e-12, r);
    // cyan/magenta at P (project preserved endpoints at base)
    const erx = Math.cos(theta), ery = Math.sin(theta);
    const etx = -Math.sin(theta), ety = Math.cos(theta);
    const dxC = (match.cyanEnd.x - match.base.x) / scale;
    const dyC = (match.cyanEnd.y - match.base.y) / scale;
    const VrCyan = dxC * erx + dyC * ery;
    const dxM = (match.magentaEnd.x - match.base.x) / scale;
    const dyM = (match.magentaEnd.y - match.base.y) / scale;
    const VtPhysMagenta = dxM * etx + dyM * ety;
    const VthetaMagentaComponent = VtPhysMagenta / Math.max(1e-12, r);
    // differences
    let label: 'r' | 'theta' = 'r';
    let dVr = VrCyan - VrRed;
    let dVthetaPhys = VtPhysMagenta - VthetaPhysicalBlue;
    let dVthetaCoeff = VthetaMagentaComponent - VthetaBlueComponent;
    // analytics at P
    let analyticVr = Math.sin(theta);
    let analyticVthetaCoeff = Math.cos(theta) / Math.max(1e-12, r); // ∇_r V^θ
    let analyticVthetaPhysical = analyticVthetaCoeff * r; // r·∇_r V^θ = cosθ
    if (match.mode === 'theta') {
      // Along θ: small Δθ displacement
      label = 'theta';
      // Analytical covariant derivatives in polar coords for given field
      // (∇_θ V)^r = ∂_θ V^r − r V^θ = r cosθ − r cosθ = 0
      // (∇_θ V)^θ = ∂_θ V^θ + (1/r) V^r = −sinθ + (1/r)(r sinθ) = 0
      analyticVr = 0;
      analyticVthetaCoeff = 0;
      analyticVthetaPhysical = 0;
      // Differences already computed via projection are for the dropped copy vs base
      dVr = VrCyan - VrRed;
      dVthetaPhys = VtPhysMagenta - VthetaPhysicalBlue;
      dVthetaCoeff = VthetaMagentaComponent - VthetaBlueComponent;
    }
    // errors and match flags
    const errVr = dVr - analyticVr;
    const errVthetaPhys = dVthetaPhys - analyticVthetaPhysical;
    const errVthetaComp = dVthetaCoeff - analyticVthetaCoeff;
    const tol = 2e-2;
    const matchVr = Math.abs(errVr) <= tol;
    const matchVthetaPhys = Math.abs(errVthetaPhys) <= tol;
    const matchVthetaComp = Math.abs(errVthetaComp) <= tol;
    return {
      base: { x, y, r, theta },
      mode: label,
      dVr_dr: dVr,
      dVtheta_dr_physical: dVthetaPhys,
      dVtheta_dr: dVthetaCoeff,
      analyticVr,
      analyticVthetaCoeff,
      analyticVthetaPhysical,
      errVr,
      errVthetaPhys,
      errVthetaComp,
      matchVr,
      matchVthetaPhys,
      matchVthetaComp,
      VrRed,
      VrCyan,
      VthetaPhysicalBlue,
      VtPhysMagenta,
    };
  }, [selectedIndex, preservedCopies, scale]);

  // (drag-to-copy removed)

  // Track previous maxRadius to auto-adjust view when it changes
  const prevMaxRadiusRef = useRef<number | null>(null);

  useEffect(() => {
    if (!plotRef.current) return;

    // Preserve current ranges if plot already initialized
    const getExistingRanges = () => {
      const gd: any = plotRef.current;
      const xr = gd?._fullLayout?.xaxis?.range as [number, number] | undefined;
      const yr = gd?._fullLayout?.yaxis?.range as [number, number] | undefined;
      return xr && yr ? { x: xr, y: yr } : null;
    };
    const existingRanges = initializedRef.current ? getExistingRanges() : null;

    const rVals: number[] = [];
    for (let r = 1; r <= maxRadius; r += 1) {
      rVals.push(r);
    }

    const padding = Math.max(0.5, 0.1 * maxRadius);
    const plotRange = Math.max(3, maxRadius + padding);
    const plotLimit = Math.ceil(plotRange);

    const thetaMin = 0;
    const thetaMax = 2 * Math.PI;

    let baseAngles: number[];
    if (Math.abs(density) < 1e-9) {
      baseAngles = [0];
    } else if (Math.abs(density - 4.5) < 0.1) {
      baseAngles = [0, 30, 45, 60, 90];
    } else {
      baseAngles = linspace(0, 90, Math.round(density) + 1);
    }

    const allAngles: number[] = [];
    for (const angle of baseAngles) {
      allAngles.push(angle);
      allAngles.push(180 - angle);
      allAngles.push(180 + angle);
      allAngles.push(360 - angle);
    }
    const uniqueAngles = [...new Set(allAngles)].sort((a, b) => a - b);
    const thetaVals = uniqueAngles.map((deg) => (deg * Math.PI) / 180);

    const X: number[] = [];
    const Y: number[] = [];
    const U: number[] = [];
    const V: number[] = [];
    const magnitude: number[] = [];
    const R: number[] = [];
    const Theta: number[] = [];

    for (let i = 0; i < rVals.length; i++) {
      for (let j = 0; j < thetaVals.length; j++) {
        const r = rVals[i];
        const theta = thetaVals[j];

        const x = r * Math.cos(theta);
        const y = r * Math.sin(theta);

        const Vr = r * Math.sin(theta);
        const Vtheta = Math.cos(theta);
        const VthetaPhysical = Vtheta * r;

        const u = Vr * Math.cos(theta) - VthetaPhysical * Math.sin(theta);
        const v = Vr * Math.sin(theta) + VthetaPhysical * Math.cos(theta);

        const mag = Math.sqrt(u * u + v * v);

        X.push(x);
        Y.push(y);
        U.push(u);
        V.push(v);
        magnitude.push(mag);
        R.push(r);
        Theta.push(theta);
      }
    }

    // (drag-to-copy removed)

    const gridLines: any[] = [];
    for (const r of rVals) {
      const thetaLine = linspace(thetaMin, thetaMax, 100);
      const xLine: number[] = [];
      const yLine: number[] = [];
      for (const theta of thetaLine) {
        xLine.push(r * Math.cos(theta));
        yLine.push(r * Math.sin(theta));
      }
      gridLines.push({
        type: 'scatter',
        mode: 'lines',
        x: xLine,
        y: yLine,
        line: { color: 'rgba(200,100,100,0.6)', width: 2, dash: 'solid' },
        showlegend: false,
        hoverinfo: 'skip',
        name: `r = ${r.toFixed(1)}`,
      });
    }

    for (const theta of thetaVals) {
      const rLine = linspace(1, maxRadius, 50);
      const xLine: number[] = [];
      const yLine: number[] = [];
      for (const r of rLine) {
        xLine.push(r * Math.cos(theta));
        yLine.push(r * Math.sin(theta));
      }
      gridLines.push({
        type: 'scatter',
        mode: 'lines',
        x: xLine,
        y: yLine,
        line: { color: 'rgba(100,100,200,0.6)', width: 2, dash: 'solid' },
        showlegend: false,
        hoverinfo: 'skip',
        name: `θ = ${formatThetaPi(theta)}`,
      });
    }

    for (let i = -plotLimit; i <= plotLimit; i++) {
      gridLines.push({
        type: 'scatter',
        mode: 'lines',
        x: [-plotLimit, plotLimit],
        y: [i, i],
        line: { color: 'rgba(150,150,150,0.25)', width: 1, dash: 'dot' },
        showlegend: false,
        hoverinfo: 'skip',
      });
    }
    for (let i = -plotLimit; i <= plotLimit; i++) {
      gridLines.push({
        type: 'scatter',
        mode: 'lines',
        x: [i, i],
        y: [-plotLimit, plotLimit],
        line: { color: 'rgba(150,150,150,0.25)', width: 1, dash: 'dot' },
        showlegend: false,
        hoverinfo: 'skip',
      });
    }

    const vectorTrace = {
      type: 'scatter',
      mode: 'markers',
      x: X,
      y: Y,
      marker: {
        size: 6,
        color: magnitude,
        colorscale: 'Viridis',
        showscale: true,
        colorbar: {
          title: 'Vector Magnitude\n(Physically Scaled)',
          titlefont: { size: 14 },
          tickfont: { size: 12 },
          x: 1.02,
        },
        line: { color: 'white', width: 1 },
      },
      selected: {
        marker: {
          size: 6, // Keep same size when selected
          color: magnitude, // Keep same color when selected
          line: { color: 'white', width: 1 }, // Keep same outline when selected
        }
      },
      unselected: {
        marker: {
          size: 6, // Keep same size when unselected
          color: magnitude, // Keep same color when unselected
          line: { color: 'white', width: 1 }, // Keep same outline when unselected
        }
      },
      name: 'Vector Field',
      hovertemplate:
        'r: %{customdata[0]:.2f}<br>' +
        'θ: %{customdata[1]}<br>' +
        'x: %{x:.2f}<br>' +
        'y: %{y:.2f}<br>' +
        'Physical Magnitude: %{marker.color:.2f}<br>' +
        'V<sup>r</sup>: %{customdata[2]:.2f}<br>' +
        'V<sup>&theta;</sup>: %{customdata[3]:.2f}<br>' +
        'V<sup>&theta;</sup> &times; r: %{customdata[4]:.2f}<extra></extra>',
      customdata: R.map((r, i) => {
        const thetaRad = Theta[i];
        const Vr = r * Math.sin(thetaRad);
        const Vtheta = Math.cos(thetaRad);
        return [r, formatThetaPi(thetaRad), Vr, Vtheta, Vtheta * r];
      }),
    } as any;

    // Arrow annotations for each vector
    const annotations: any[] = [];
    for (let i = 0; i < X.length; i++) {
      const isSelected = selectedIndex !== null && i === selectedIndex;
      annotations.push({
        x: X[i] + U[i] * scale,
        y: Y[i] + V[i] * scale,
        ax: X[i],
        ay: Y[i],
        xref: 'x',
        yref: 'y',
        axref: 'x',
        ayref: 'y',
        showarrow: true,
        arrowhead: 2,
        arrowsize: isSelected ? 0.5 : 1,
        arrowwidth: isSelected ? 3 : 1.5,
        arrowcolor: isSelected ? 'rgba(0,0,0,1)' : 'rgba(50,50,50,0.8)',
      });
    }

    // Angle labels around circle at outer radius
    const rLabelRadius = maxRadius + 0.3;
    for (const t of thetaVals) {
      const twoPi = 2 * Math.PI;
      const near = (a: number, b: number, eps = 1e-6) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < eps;
      if (near(t, twoPi)) continue;
      let xLabel: number;
      let yLabel: number;
      if (near(t, 0)) {
        xLabel = maxRadius + 0.6;
        yLabel = 0.4;
      } else if (near(t, Math.PI)) {
        xLabel = -(maxRadius + 0.6);
        yLabel = 0.4;
      } else {
        xLabel = rLabelRadius * Math.cos(t);
        yLabel = rLabelRadius * Math.sin(t);
      }
      annotations.push({
        x: xLabel,
        y: yLabel,
        text: `${formatThetaPi(t)}`,
        showarrow: false,
        font: { size: 12, color: 'blue' },
        xref: 'x',
        yref: 'y',
      });
    }

    // Radius labels along x-axis near the circles
    for (const r of rVals) {
      const thetaLabel = 0;
      const xLabel = r * Math.cos(thetaLabel) + 0.15;
      const yLabel = r * Math.sin(thetaLabel) + 0.15;
      annotations.push({
        x: xLabel,
        y: yLabel,
        text: `${Math.round(r)}`,
        showarrow: false,
        font: { size: 12, color: 'red' },
        xref: 'x',
        yref: 'y',
      });
    }

    // Build data array and add selected overlays
    const data: any[] = [...gridLines, vectorTrace];

    // Selected point decomposition + parallelogram + labels
    if (selectedIndex !== null) {
      const x = X[selectedIndex];
      const y = Y[selectedIndex];
      const r = R[selectedIndex];
      const theta = Theta[selectedIndex];
      const Vr = r * Math.sin(theta);
      const Vtheta = Math.cos(theta);
      const VthetaPhysical = Vtheta * r;

      const erx = Math.cos(theta);
      const ery = Math.sin(theta);
      const etx = -Math.sin(theta);
      const ety = Math.cos(theta);

      const redEndX = x + Vr * erx * scale;
      const redEndY = y + Vr * ery * scale;
      const blueEndX = x + VthetaPhysical * etx * scale;
      const blueEndY = y + VthetaPhysical * ety * scale;
      const purpleEndX = x + (Vr * erx + VthetaPhysical * etx) * scale;
      const purpleEndY = y + (Vr * ery + VthetaPhysical * ety) * scale;

      // component arrows
      annotations.push({
        x: redEndX,
        y: redEndY,
        ax: x,
        ay: y,
        xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
        showarrow: true,
        arrowhead: 2,
        arrowsize: 0.5,
        arrowwidth: 3,
        arrowcolor: 'red',
        opacity: 0.9,
        captureevents: true,
        // mark as draggable component
        name: 'component:red',
      });
      annotations.push({
        x: blueEndX,
        y: blueEndY,
        ax: x,
        ay: y,
        xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
        showarrow: true,
        arrowhead: 2,
        arrowsize: 0.5,
        arrowwidth: 3,
        arrowcolor: 'blue',
        opacity: 0.9,
        captureevents: true,
        name: 'component:blue',
      });
      // Do not draw the resultant (purple) arrow; the existing black vector already represents it

      // Labels near component endpoints with overlap handling
      const showInlineLabels = true;
      const labelOffset = 0.15;
      const resX = Vr * erx + VthetaPhysical * etx;
      const resY = Vr * ery + VthetaPhysical * ety;
      const resMag = Math.sqrt(resX * resX + resY * resY) || 1;
      const resDirX = resX / resMag;
      const resDirY = resY / resMag;

      const radialX = Vr * erx;
      const radialY = Vr * ery;
      const radialMag = Math.sqrt(radialX * radialX + radialY * radialY) || 1;
      const radialDirX = radialX / radialMag;
      const radialDirY = radialY / radialMag;

      const tangX = VthetaPhysical * etx;
      const tangY = VthetaPhysical * ety;
      const tangMag = Math.sqrt(tangX * tangX + tangY * tangY) || 1;
      const tangDirX = tangX / tangMag;
      const tangDirY = tangY / tangMag;

      const dot = (ax: number, ay: number, bx: number, by: number) => ax * bx + ay * by;
      const alignmentThreshold = 0.9;

      // Radial label position
      let radialLabelX = redEndX + labelOffset;
      let radialLabelY = redEndY;
      if (Math.abs(dot(radialDirX, radialDirY, resDirX, resDirY)) > alignmentThreshold) {
        const perpX = -resDirY;
        const perpY = resDirX;
        radialLabelX += perpX * labelOffset * 2;
        radialLabelY += perpY * labelOffset * 2;
      }

      if (showInlineLabels) annotations.push({ x: radialLabelX, y: radialLabelY, xref: 'x', yref: 'y', showarrow: false, text: `V<sup>r</sup> = ${Vr.toFixed(2)}`, font: { size: 12, color: 'red' } });

      // Tangential label position
      let tangLabelX = blueEndX;
      let tangLabelY = blueEndY + labelOffset;
      if (Math.abs(dot(tangDirX, tangDirY, resDirX, resDirY)) > alignmentThreshold) {
        const perpX = -resDirY;
        const perpY = resDirX;
        tangLabelX += perpX * labelOffset * 2;
        tangLabelY += perpY * labelOffset * 2;
      } else if (Math.abs(dot(tangDirX, tangDirY, radialDirX, radialDirY)) > alignmentThreshold) {
        const perpX = -tangDirY;
        const perpY = tangDirX;
        tangLabelX += perpX * labelOffset * 2;
        tangLabelY += perpY * labelOffset * 2;
      }

      if (showInlineLabels) annotations.push({ x: tangLabelX, y: tangLabelY, xref: 'x', yref: 'y', showarrow: false, text: `V<sup>θ</sup> = ${Vtheta.toFixed(2)}`, font: { size: 12, color: 'blue' } });

      // Inline minimal differences shown inside box instead of graph

      // Resultant label position
      let resLabelX = purpleEndX + labelOffset;
      let resLabelY = purpleEndY + labelOffset;
      if (
        Math.abs(dot(radialDirX, radialDirY, resDirX, resDirY)) > alignmentThreshold ||
        Math.abs(dot(tangDirX, tangDirY, resDirX, resDirY)) > alignmentThreshold
      ) {
        resLabelX += resDirX * labelOffset;
        resLabelY += resDirY * labelOffset;
      }

      const resultantMag = Math.sqrt(resX * resX + resY * resY);
      if (showInlineLabels) annotations.push({ x: resLabelX, y: resLabelY, xref: 'x', yref: 'y', showarrow: false, text: `|V| = ${resultantMag.toFixed(2)}`, font: { size: 12, color: 'black' } });

      // parallelogram construction lines
      data.push(
        {
          type: 'scatter',
          mode: 'lines',
          x: [redEndX, purpleEndX],
          y: [redEndY, purpleEndY],
          line: { color: 'rgba(0,0,255,0.6)', width: 3, dash: 'dot' },
          showlegend: false,
          hoverinfo: 'skip',
        },
        {
          type: 'scatter',
          mode: 'lines',
          x: [blueEndX, purpleEndX],
          y: [blueEndY, purpleEndY],
          line: { color: 'rgba(255,0,0,0.6)', width: 3, dash: 'dot' },
          showlegend: false,
          hoverinfo: 'skip',
        },
        {
          type: 'scatter',
          mode: 'markers',
          x: [x],
          y: [y],
          marker: { size: 12, color: 'yellow', line: { color: 'black', width: 2 } },
          showlegend: false,
          hoverinfo: 'skip',
          name: '__yellow_base_dot__',
        }
      );


      // New exact dot at (r, theta + 1) radians
      const thetaTargetExact = theta + 1;
      const xTheta = r * Math.cos(thetaTargetExact);
      const yTheta = r * Math.sin(thetaTargetExact);
      data.push({
        type: 'scatter',
        mode: 'markers',
        x: [xTheta],
        y: [yTheta],
        marker: { size: 10, color: 'rgba(128,128,128,1)', line: { color: 'black', width: 2 } },
        showlegend: false,
        hoverinfo: 'skip',
        name: '__theta_instant_dot__',
      });

      // Invisible (very low opacity) hitboxes along component arrows to capture hover/click reliably
      data.push(
        {
          type: 'scatter',
          mode: 'markers',
          x: [x + (redEndX - x) * 0.5, redEndX],
          y: [y + (redEndY - y) * 0.5, redEndY],
          marker: { size: 26, color: 'rgba(255,0,0,0.01)', line: { width: 0 } },
          name: '__component_red__',
          showlegend: false,
          hoverinfo: 'skip',
          hovercursor: 'pointer',
        },
        {
          type: 'scatter',
          mode: 'markers',
          x: [x + (blueEndX - x) * 0.5, blueEndX],
          y: [y + (blueEndY - y) * 0.5, blueEndY],
          marker: { size: 26, color: 'rgba(0,0,255,0.01)', line: { width: 0 } },
          name: '__component_blue__',
          showlegend: false,
          hoverinfo: 'skip',
          hovercursor: 'pointer',
        }
      );
    }

    // Render preserved red/blue decompositions for previous selections
    if (preservedSelections.length > 0) {
      for (const p of preservedSelections) {
        // Red arrow
        annotations.push({
          x: p.redEnd.x,
          y: p.redEnd.y,
          ax: p.base.x,
          ay: p.base.y,
          xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
          showarrow: true,
          arrowhead: 2,
          arrowsize: 0.5,
          arrowwidth: 3,
          arrowcolor: 'red',
          opacity: 0.9,
          captureevents: false,
          layer: 'above',
        });
        // Blue arrow
        annotations.push({
          x: p.blueEnd.x,
          y: p.blueEnd.y,
          ax: p.base.x,
          ay: p.base.y,
          xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
          showarrow: true,
          arrowhead: 2,
          arrowsize: 0.5,
          arrowwidth: 3,
          arrowcolor: 'blue',
          opacity: 0.9,
          captureevents: false,
          layer: 'above',
        });
        // Parallelogram lines (cross-colored) for red/blue
        data.push(
          {
            type: 'scatter',
            mode: 'lines',
            x: [p.redEnd.x, p.purpleEnd.x],
            y: [p.redEnd.y, p.purpleEnd.y],
            line: { color: 'rgba(0,0,255,0.6)', width: 3, dash: 'dot' },
            showlegend: false,
            hoverinfo: 'skip',
          },
          {
            type: 'scatter',
            mode: 'lines',
            x: [p.blueEnd.x, p.purpleEnd.x],
            y: [p.blueEnd.y, p.purpleEnd.y],
            line: { color: 'rgba(255,0,0,0.6)', width: 3, dash: 'dot' },
            showlegend: false,
            hoverinfo: 'skip',
          }
        );

        // Labels for preserved selections (persist magnitudes) (disabled in favor of labels box)
        if (false) {
          const thetaPrev = Math.atan2(p.base.y, p.base.x);
          const erx = Math.cos(thetaPrev), ery = Math.sin(thetaPrev);
          const etx = -Math.sin(thetaPrev), ety = Math.cos(thetaPrev);
          const dxRed = (p.redEnd.x - p.base.x) / scale;
          const dyRed = (p.redEnd.y - p.base.y) / scale;
          const VrPrev = dxRed * erx + dyRed * ery;
          const dxBlue = (p.blueEnd.x - p.base.x) / scale;
          const dyBlue = (p.blueEnd.y - p.base.y) / scale;
          const VtPhysPrev = dxBlue * etx + dyBlue * ety;
          const dxRes = (p.purpleEnd.x - p.base.x) / scale;
          const dyRes = (p.purpleEnd.y - p.base.y) / scale;
          const resMagPrev = Math.sqrt(dxRes * dxRes + dyRes * dyRes);
          const labelOffset = 0.15;
          // Red label near red endpoint
          annotations.push({
            x: p.redEnd.x + labelOffset,
            y: p.redEnd.y,
            xref: 'x', yref: 'y', showarrow: false,
            text: `V<sup>r</sup> = ${VrPrev.toFixed(2)}`,
            font: { size: 12, color: 'red' },
          });
          // Blue label near blue endpoint (component value, not physical)
          const VthetaPrev = VtPhysPrev / Math.max(1e-12, Math.hypot(p.base.x, p.base.y));
          annotations.push({
            x: p.blueEnd.x,
            y: p.blueEnd.y + labelOffset,
            xref: 'x', yref: 'y', showarrow: false,
            text: `V<sup>θ</sup> = ${VthetaPrev.toFixed(2)}`,
            font: { size: 12, color: 'blue' },
          });
          // Resultant label near its endpoint
          annotations.push({
            x: p.purpleEnd.x + labelOffset,
            y: p.purpleEnd.y + labelOffset,
            xref: 'x', yref: 'y', showarrow: false,
            text: `|V| = ${resMagPrev.toFixed(2)}`,
            font: { size: 12, color: 'black' },
          });
        }
      }
    }

    // Render preserved copies as purple vector with cyan/magenta components
    if (preservedCopies.length > 0) {
      for (const c of preservedCopies) {
        // render preserved vectors using annotation arrows only (avoids overlap with endpoints)
        const headSize = 0.5; // match selected component arrows' arrowsize
        const headWidth = 3;   // match selected component arrows' arrowwidth
        
        // Purple vector (main vector)
        annotations.push({
          x: c.purpleEnd.x,
          y: c.purpleEnd.y,
          ax: c.base.x,
          ay: c.base.y,
          xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
          showarrow: true,
          arrowhead: 2,
          arrowsize: headSize,
          arrowwidth: headWidth,
          arrowcolor: 'purple',
          opacity: 0.95,
          standoff: 0,
          arrowside: 'end',
          layer: 'above',
          hovertext: '',
        });
        
        // Cyan component (radial at dropped location) - only show if not from yellow dot mode
        if (!c.isYellowDotMode) {
        annotations.push({
          x: c.cyanEnd.x,
          y: c.cyanEnd.y,
          ax: c.base.x,
          ay: c.base.y,
          xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
          showarrow: true,
          arrowhead: 2,
          arrowsize: headSize,
          arrowwidth: headWidth,
          arrowcolor: 'cyan',
          opacity: 0.95,
          standoff: 0,
          arrowside: 'end',
          layer: 'above',
          hovertext: '',
        });
        
        // Magenta component (tangential at dropped location)
        annotations.push({
          x: c.magentaEnd.x,
          y: c.magentaEnd.y,
          ax: c.base.x,
          ay: c.base.y,
          xref: 'x', yref: 'y', axref: 'x', ayref: 'y',
          showarrow: true,
          arrowhead: 2,
          arrowsize: headSize,
          arrowwidth: headWidth,
          arrowcolor: 'magenta',
          opacity: 0.95,
          standoff: 0,
          arrowside: 'end',
          layer: 'above',
          hovertext: '',
        });
        }
        
        // Parallelogram construction lines for preserved copies - only show if not from yellow dot mode
        if (!c.isYellowDotMode) {
        data.push(
          {
            type: 'scatter',
            mode: 'lines',
            x: [c.cyanEnd.x, c.purpleEnd.x],
            y: [c.cyanEnd.y, c.purpleEnd.y],
            line: { color: 'rgba(255,0,255,0.6)', width: 3, dash: 'dot' },
            showlegend: false,
            hoverinfo: 'skip',
          },
          {
            type: 'scatter',
            mode: 'lines',
            x: [c.magentaEnd.x, c.purpleEnd.x],
            y: [c.magentaEnd.y, c.purpleEnd.y],
            line: { color: 'rgba(0,255,255,0.6)', width: 3, dash: 'dot' },
            showlegend: false,
            hoverinfo: 'skip',
          }
        );

        }

        // Labels for cyan, magenta, and purple with magnitudes at dropped location
        // Compute basis at base and component magnitudes from endpoints
        const dxRes = (c.purpleEnd.x - c.base.x) / scale;
        const dyRes = (c.purpleEnd.y - c.base.y) / scale;
        const resMag = Math.sqrt(dxRes * dxRes + dyRes * dyRes);
        const labelOffset = 0.15;
        
        // Only show cyan/magenta labels if not from yellow dot mode
        if (!c.isYellowDotMode) {
        const thetaDrop = Math.atan2(c.base.y, c.base.x);
        const erxD = Math.cos(thetaDrop), eryD = Math.sin(thetaDrop);
        const etxD = -Math.sin(thetaDrop), etyD = Math.cos(thetaDrop);
        const dxCyan = (c.cyanEnd.x - c.base.x) / scale;
        const dyCyan = (c.cyanEnd.y - c.base.y) / scale;
        const VrDrop = dxCyan * erxD + dyCyan * eryD;
        const dxMag = (c.magentaEnd.x - c.base.x) / scale;
        const dyMag = (c.magentaEnd.y - c.base.y) / scale;
        const VtPhysDrop = dxMag * etxD + dyMag * etyD;
          
        // Cyan label near cyan endpoint
        annotations.push({
          x: c.cyanEnd.x + labelOffset,
          y: c.cyanEnd.y,
          xref: 'x', yref: 'y', showarrow: false,
          text: `V<sup>r</sup> = ${VrDrop.toFixed(2)}`,
          font: { size: 12, color: 'cyan' },
        });
        // Magenta label near magenta endpoint (component value, not physical)
        const VthetaDrop = VtPhysDrop / Math.max(1e-12, Math.hypot(c.base.x, c.base.y));
        annotations.push({
          x: c.magentaEnd.x,
          y: c.magentaEnd.y + labelOffset,
          xref: 'x', yref: 'y', showarrow: false,
          text: `V<sup>θ</sup> = ${VthetaDrop.toFixed(2)}`,
          font: { size: 12, color: 'magenta' },
        });
        }
        
        // Purple resultant label near its endpoint (always show)
        annotations.push({
          x: c.purpleEnd.x + labelOffset,
          y: c.purpleEnd.y + labelOffset,
          xref: 'x', yref: 'y', showarrow: false,
          text: `|V| = ${resMag.toFixed(2)}`,
          font: { size: 12, color: 'purple' },
        });
      }
    }

    // (drag-to-copy removed)

    // If maxRadius changed since last render, reset ranges to fit new content
    const prevMax = prevMaxRadiusRef.current;
    const forceAutoRange = prevMax === null || prevMax !== maxRadius;
    if (forceAutoRange) {
      initialRangesRef.current = { x: [-plotLimit, plotLimit], y: [-plotLimit, plotLimit] };
    }

    const layout: Partial<Plotly.Layout> = {
      title: {
        text:
          'Vector Field on Parametric Grid: V<sup>r</sup> = r sin(&theta;), V<sup>&theta;</sup> = cos(&theta;)<br><sub>Gray dotted: Cartesian grid | Red/Blue solid: Parameter curves</sub>',
        font: { size: 18 },
      },
      xaxis: {
        title: { text: 'x', font: { size: 14 } },
        tickfont: { size: 12 },
        zeroline: true,
        zerolinecolor: 'black',
        zerolinewidth: 2,
        showgrid: false,
        scaleanchor: 'y',
        scaleratio: 1,
        range: (!existingRanges || forceAutoRange) ? [-plotLimit, plotLimit] : existingRanges.x,
      },
      yaxis: {
        title: { text: 'y', font: { size: 14 } },
        tickfont: { size: 12 },
        zeroline: true,
        zerolinecolor: 'black',
        zerolinewidth: 2,
        showgrid: false,
        range: (!existingRanges || forceAutoRange) ? [-plotLimit, plotLimit] : existingRanges.y,
      },
      annotations,
      showlegend: false,
      width: 850,
      height: 850,
      plot_bgcolor: 'white',
      paper_bgcolor: 'white',
      dragmode: panEnabled ? 'pan' : false,
    };

    if (!initialRangesRef.current) {
      initialRangesRef.current = { x: [-plotLimit, plotLimit], y: [-plotLimit, plotLimit] };
    }
    // cache grid
    gridRef.current = { X, Y, U, V, R, ThetaRad: Theta, maxRadius, thetaValsRad: thetaVals, rVals };

    if (!initializedRef.current) {
      Plotly.newPlot(plotRef.current, data, layout, { responsive: true, scrollZoom: false, doubleClick: false, displayModeBar: false });
      initializedRef.current = true;
    } else {
      // Update without resetting view
      Plotly.react(plotRef.current, data, layout as any, { responsive: true, scrollZoom: false, doubleClick: false, displayModeBar: false } as any);
    }

    // Remember maxRadius used this render
    prevMaxRadiusRef.current = maxRadius;

    // (drag-to-copy removed hover handlers)

    // Click still updates selection when not dragging
    const onClick = (event: any) => {
      const vectorTraceIndex = gridLines.length;
      if (!event || !event.points || event.points.length === 0) return;
      const p = event.points[0];
      if (p.curveNumber === vectorTraceIndex) {
        // Check if this is a click on the already selected point (enlarged yellow dot)
        if (selectedIndex !== null && p.pointIndex === selectedIndex) {
          console.log('Click on already selected point (enlarged yellow dot) - completely disabled, doing nothing');
          // Force disable any active drag system
          dragRef.current = { active: false, component: null, line: null, r0: 0, theta0Rad: 0, currentR: 0, currentThetaRad: 0, overlayAdded: false };
          // Do absolutely nothing - no drag, no selection change, no behavior at all
          return;
        }
        
        if (keepHistory) {
        // Before switching selection, preserve current red/blue if any
        if (selectedIndex !== null) {
          const grid = gridRef.current; if (grid) {
            const { X, Y, R, ThetaRad } = grid;
            const x = X[selectedIndex]; const y = Y[selectedIndex];
            const r = R[selectedIndex]; const theta = ThetaRad[selectedIndex];
            const Vr = r * Math.sin(theta); const VthetaPhysical = Math.cos(theta) * r;
            const erx = Math.cos(theta), ery = Math.sin(theta);
            const etx = -Math.sin(theta), ety = Math.cos(theta);
            const redEnd = { x: x + Vr * erx * scale, y: y + Vr * ery * scale };
            const blueEnd = { x: x + VthetaPhysical * etx * scale, y: y + VthetaPhysical * ety * scale };
            const purpleEnd = { x: x + (Vr * erx + VthetaPhysical * etx) * scale, y: y + (Vr * ery + VthetaPhysical * ety) * scale };
            setPreservedSelections(prev => [...prev, { base: { x, y }, redEnd, blueEnd, purpleEnd }]);
          }
          }
        } else {
          // Single-selection mode: clear any previous preserved vectors when selecting a new dot
          setPreservedSelections([]);
          setPreservedCopies([]);
        }
        setSelectedIndex(p.pointIndex);
        // cache original resultant for preserve-parallel drag
        const grid = gridRef.current;
        if (grid) {
          const u0 = grid.U[p.pointIndex];
          const v0 = grid.V[p.pointIndex];
          dragRef.current.u0 = u0;
          dragRef.current.v0 = v0;
        }
        return;
      }

      // Check if clicked on yellow dot (base point) - completely disable it
      const yellowDotIdx = data.findIndex((t: any) => t.name === '__yellow_base_dot__');
      console.log('Yellow dot check - curveNumber:', p.curveNumber, 'yellowDotIdx:', yellowDotIdx, 'data length:', data.length);
      if (p.curveNumber === yellowDotIdx) {
        console.log('Yellow dot click detected - enabling special drag mode');
        // Enable special drag mode where dropping at any dot will select that dot
        if (selectedIndex !== null) {
          const grid = gridRef.current;
          if (!grid) return;
          const { X, Y } = grid;
          const x = X[selectedIndex];
          const y = Y[selectedIndex];
          const r0 = R[selectedIndex];
          const theta0Rad = Theta[selectedIndex];
          
          // Set up drag for the black vector (purple following vector)
          dragRef.current = { 
            active: true, 
            component: 'black', 
            line: null, 
            r0, 
            theta0Rad, 
            currentR: r0, 
            currentThetaRad: theta0Rad, 
            overlayAdded: false,
            specialYellowDotMode: true // Special flag for yellow dot behavior
          };
          
          // Show initial DOM overlay exactly at the base pick location
          const Vr = r0 * Math.sin(theta0Rad);
          const Vtheta = Math.cos(theta0Rad);
          const VtPhys = Vtheta * r0;
          const erx = Math.cos(theta0Rad), ery = Math.sin(theta0Rad);
          const etx = -Math.sin(theta0Rad), ety = Math.cos(theta0Rad);
          const redVec = { dx: Vr * erx, dy: Vr * ery };
          const blueVec = { dx: VtPhys * etx, dy: VtPhys * ety };
          const blackVec = { 
            dx: redVec.dx + blueVec.dx, 
            dy: redVec.dy + blueVec.dy 
          };
          dragRef.current.blackVec = blackVec;
          
          // Show initial DOM overlay
          ensureDomDragOverlay();
          updateDomDragOverlay(x, y, x + blackVec.dx * scale, y + blackVec.dy * scale);
          
          // Temporarily disable pan during drag
          if (panEnabled && plotRef.current) {
            panWasEnabledDuringDragRef.current = true;
            Plotly.relayout(plotRef.current as any, { dragmode: false });
          } else {
            panWasEnabledDuringDragRef.current = false;
          }
        }
        return;
      }

      // Hitboxes for component endpoints
      const redHitIdx = data.findIndex((t: any) => t.name === '__component_red__');
      const blueHitIdx = data.findIndex((t: any) => t.name === '__component_blue__');
      if (p.curveNumber === redHitIdx && selectedIndex !== null) {
        const r0 = R[selectedIndex];
        const theta0Rad = Theta[selectedIndex];
        dragRef.current = { active: true, component: 'red', line: null, r0, theta0Rad, currentR: r0, currentThetaRad: theta0Rad, overlayAdded: false };
        const bx = r0 * Math.cos(theta0Rad);
        const by = r0 * Math.sin(theta0Rad);
        updateDragOverlay(bx, by);
        // Ensure black vector is available for live overlay
        dragRef.current.blackVec = { dx: U[selectedIndex], dy: V[selectedIndex] };
        // Show initial DOM overlay exactly at pick location
        ensureDomDragOverlay();
        const purpleEndX = bx + dragRef.current.blackVec.dx * scale;
        const purpleEndY = by + dragRef.current.blackVec.dy * scale;
        updateDomDragOverlay(bx, by, purpleEndX, purpleEndY);
        return;
      }
      if (p.curveNumber === blueHitIdx && selectedIndex !== null) {
        const r0 = R[selectedIndex];
        const theta0Rad = Theta[selectedIndex];
        dragRef.current = { active: true, component: 'blue', line: null, r0, theta0Rad, currentR: r0, currentThetaRad: theta0Rad, overlayAdded: false };
        const bx = r0 * Math.cos(theta0Rad);
        const by = r0 * Math.sin(theta0Rad);
        updateDragOverlay(bx, by);
        dragRef.current.blackVec = { dx: U[selectedIndex], dy: V[selectedIndex] };
        ensureDomDragOverlay();
        const purpleEndX = bx + dragRef.current.blackVec.dx * scale;
        const purpleEndY = by + dragRef.current.blackVec.dy * scale;
        updateDomDragOverlay(bx, by, purpleEndX, purpleEndY);
        return;
      }
    };
    plotRef.current.on('plotly_click', onClick as any);

    // Annotation click to initiate drag on components
    const onClickAnnotation = (ev: any) => {
      if (selectedIndex === null) return;
      const ann = ev?.annotation;
      if (!ann) return;
      // Only start drag for our component arrows: captureevents=true and arrowcolor red/blue
      const arrowColor = (ann as any).arrowcolor as string | undefined;
      const capture = (ann as any).captureevents === true;
      if (!capture) return;
      if (arrowColor !== 'red' && arrowColor !== 'blue') return;
      const comp = arrowColor as 'red' | 'blue';
      const r0 = R[selectedIndex];
      const theta0Rad = Theta[selectedIndex];
      // Start with no constraint; hysteresis will choose nearest line dynamically (same as yellow dot)
      dragRef.current = { active: true, component: comp, line: null, r0, theta0Rad, currentR: r0, currentThetaRad: theta0Rad, overlayAdded: false };
      // show drag marker at the base (same as yellow dot behavior)
      const bx = r0 * Math.cos(theta0Rad);
      const by = r0 * Math.sin(theta0Rad);
      updateDragOverlay(bx, by);
      // Capture original component vectors for preserved copies
      const Vr = r0 * Math.sin(theta0Rad);
      const Vtheta = Math.cos(theta0Rad);
      const VtPhys = Vtheta * r0;
      const erx = Math.cos(theta0Rad), ery = Math.sin(theta0Rad);
      const etx = -Math.sin(theta0Rad), ety = Math.cos(theta0Rad);
      dragRef.current.redVec = { dx: Vr * erx, dy: Vr * ery };
      dragRef.current.blueVec = { dx: VtPhys * etx, dy: VtPhys * ety };
      // Compute black as sum for live overlay
      dragRef.current.blackVec = { dx: dragRef.current.redVec.dx + dragRef.current.blueVec.dx, dy: dragRef.current.redVec.dy + dragRef.current.blueVec.dy };
      // Show initial DOM overlay at pick location
      ensureDomDragOverlay();
      const purpleEndX = bx + dragRef.current.blackVec.dx * scale;
      const purpleEndY = by + dragRef.current.blackVec.dy * scale;
      updateDomDragOverlay(bx, by, purpleEndX, purpleEndY);
    };
    plotRef.current.on('plotly_clickannotation', onClickAnnotation as any);
    // Some Plotly builds use a slightly different event name; attach both
    plotRef.current.on('plotly_annotationclick', onClickAnnotation as any);

    // Fallback DOM-based hover and click detection for component arrows
    const gdEl: any = plotRef.current;
    const getAnnByIndex = (idx: number): any | null => {
      const anns = gdEl?._fullLayout?.annotations as any[] | undefined;
      if (!anns || idx < 0 || idx >= anns.length) return null;
      return anns[idx];
    };
    const findAnnotationIndexFromTarget = (target: EventTarget | null): number => {
      let el = target as HTMLElement | null;
      while (el && el !== gdEl) {
        if (el.tagName === 'g' && el.classList.contains('annotation')) {
          const idxStr = el.getAttribute('data-index');
          const idxNum = idxStr ? parseInt(idxStr, 10) : NaN;
          return Number.isFinite(idxNum) ? idxNum : -1;
        }
        el = el.parentElement;
      }
      return -1;
    };
    const isDraggableComponent = (ann: any | null): ann is any => {
      if (!ann) return false;
      const capture = ann.captureevents === true;
      const color = ann.arrowcolor as string | undefined;
      return capture && (color === 'red' || color === 'blue');
    };
    const onGdMouseMove = (ev: MouseEvent) => {
      // Fallback: geometric proximity to component endpoints
      const endpoints = getSelectedComponentEndpoints?.();
      if (!endpoints) { (gdEl as HTMLElement).style.cursor = ''; return; }
      const redPx = getPixelFromXY?.(endpoints.red.x, endpoints.red.y);
      const bluePx = getPixelFromXY?.(endpoints.blue.x, endpoints.blue.y);
      if (!redPx || !bluePx) { (gdEl as HTMLElement).style.cursor = ''; return; }
      const rect = (gdEl as HTMLElement).getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const d = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
      // Calculate black endpoint exactly like in the vector rendering: base + (U, V) * scale
      const grid = gridRef.current;
      if (!grid) { (gdEl as HTMLElement).style.cursor = ''; return; }
      const blackX = X[selectedIndex!] + U[selectedIndex!] * scale;
      const blackY = Y[selectedIndex!] + V[selectedIndex!] * scale;
      const blackPx = getPixelFromXY?.(blackX, blackY);
      const basePx = getPixelFromXY?.(endpoints.base.x, endpoints.base.y);
      const near = d(mx, my, redPx.px, redPx.py) <= 30 || d(mx, my, bluePx.px, bluePx.py) <= 30 || (blackPx && d(mx, my, blackPx.px, blackPx.py) <= 30) || (basePx && d(mx, my, basePx.px, basePx.py) <= 30);
      (gdEl as HTMLElement).style.cursor = near ? 'pointer' : '';
    };
    const onGdMouseDown = (ev: MouseEvent) => {
      console.log('Mouse down event triggered');
      const endpoints = getSelectedComponentEndpoints?.();
      if (!endpoints) { console.log('No endpoints available'); return; }
      const redPx = getPixelFromXY?.(endpoints.red.x, endpoints.red.y);
      const bluePx = getPixelFromXY?.(endpoints.blue.x, endpoints.blue.y);
      // Calculate black endpoint exactly like in the vector rendering: base + (U, V) * scale
      const grid = gridRef.current;
      if (!grid) { console.log('No grid available'); return; }
      const blackX = X[selectedIndex!] + U[selectedIndex!] * scale;
      const blackY = Y[selectedIndex!] + V[selectedIndex!] * scale;
      const blackPx = getPixelFromXY?.(blackX, blackY);
      console.log('Pixel calculations - redPx:', redPx, 'bluePx:', bluePx, 'blackPx:', blackPx);
      console.log('Black endpoint coordinates:', blackX, blackY);
      if (!redPx || !bluePx || !blackPx) { console.log('Missing pixel data'); return; }
      const rect = (gdEl as HTMLElement).getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const d = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
      const nearRed = d(mx, my, redPx.px, redPx.py) <= 30;
      const nearBlue = d(mx, my, bluePx.px, bluePx.py) <= 30;
      const nearBlack = d(mx, my, blackPx.px, blackPx.py) <= 30;
      
      // Check for proximity to base point (yellow dot)
      const basePx = getPixelFromXY?.(endpoints.base.x, endpoints.base.y);
      const nearBase = basePx ? d(mx, my, basePx.px, basePx.py) <= 30 : false;
      
      console.log('Click detection - nearRed:', nearRed, 'nearBlue:', nearBlue, 'nearBlack:', nearBlack, 'nearBase:', nearBase);
      console.log('Distances - red:', d(mx, my, redPx.px, redPx.py), 'blue:', d(mx, my, bluePx.px, bluePx.py), 'black:', d(mx, my, blackPx.px, blackPx.py), 'base:', basePx ? d(mx, my, basePx.px, basePx.py) : 'N/A');
      if (!nearRed && !nearBlue && !nearBlack && !nearBase) return;
      
      // DISABLED: Yellow dot (base) and black vector head dragging
      // Only allow red/blue component dragging, not black vector head or yellow dot dragging
      if (nearBlack) {
        console.log('Black vector head dragging disabled');
        return;
      }
      if (nearBase) {
        console.log('Yellow dot (base) dragging disabled in onGdMouseDown - handled by onClick instead');
        // Don't handle yellow dot in mousedown - let onClick handle it
        return;
      }
      
      ev.preventDefault();
      const comp = nearRed ? 'red' : 'blue';
      console.log('Starting drag with component:', comp);
      const r0 = R[selectedIndex!];
      const theta0Rad = Theta[selectedIndex!];
      dragRef.current = { active: true, component: comp, line: null, r0, theta0Rad, currentR: r0, currentThetaRad: theta0Rad, overlayAdded: false };
      updateDragOverlay(endpoints.base.x, endpoints.base.y);
      // Temporarily disable pan during drag to avoid interference
      if (panEnabled && plotRef.current) {
        panWasEnabledDuringDragRef.current = true;
        Plotly.relayout(plotRef.current as any, { dragmode: false });
      } else {
        panWasEnabledDuringDragRef.current = false;
      }
      // Capture original black vector for preserved copies
      const Vr = r0 * Math.sin(theta0Rad);
      const Vtheta = Math.cos(theta0Rad);
      const VtPhys = Vtheta * r0;
      const erx = Math.cos(theta0Rad), ery = Math.sin(theta0Rad);
      const etx = -Math.sin(theta0Rad), ety = Math.cos(theta0Rad);
      const redVec = { dx: Vr * erx, dy: Vr * ery };
      const blueVec = { dx: VtPhys * etx, dy: VtPhys * ety };
      // Black vector is the sum of red and blue components
      dragRef.current.blackVec = { 
        dx: redVec.dx + blueVec.dx, 
        dy: redVec.dy + blueVec.dy 
      };
      // Show initial DOM overlay exactly at the base pick location
      ensureDomDragOverlay();
      updateDomDragOverlay(endpoints.base.x, endpoints.base.y, endpoints.base.x + dragRef.current.blackVec.dx * scale, endpoints.base.y + dragRef.current.blackVec.dy * scale);
    };
    gdEl?.addEventListener('mousemove', onGdMouseMove, true);
    gdEl?.addEventListener('mousedown', onGdMouseDown, true);

    const getXYFromClient = (clientX: number, clientY: number): { x: number; y: number } | null => {
      const gd: any = plotRef.current;
      if (!gd || !gd._fullLayout) return null;
      const fl = gd._fullLayout;
      const rect = gd.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const xax = fl.xaxis; const yax = fl.yaxis;
      if (!xax || !yax || xax._length === undefined || yax._length === undefined) return null;
      const x0 = xax.range[0]; const x1 = xax.range[1];
      const y0 = yax.range[0]; const y1 = yax.range[1];
      const x = x0 + ((px - xax._offset) / xax._length) * (x1 - x0);
      const y = y0 + ((yax._length - (py - yax._offset)) / yax._length) * (y1 - y0);
      return { x, y };
    };
    // Helpers to map data to pixel and compute current component endpoints
    const getPixelFromXY = (x: number, y: number): { px: number; py: number } | null => {
      const gd: any = plotRef.current;
      if (!gd || !gd._fullLayout) return null;
      const fl = gd._fullLayout;
      const xax = fl.xaxis; const yax = fl.yaxis;
      if (!xax || !yax || typeof xax.l2p !== 'function' || typeof yax.l2p !== 'function') return null;
      const px = xax.l2p(x) + xax._offset;
      const py = yax.l2p(y) + yax._offset;
      return { px, py };
    };
    const getSelectedComponentEndpoints = (): { base: { x: number; y: number }; red: { x: number; y: number }; blue: { x: number; y: number } } | null => {
      if (selectedIndex === null) return null;
      const grid = gridRef.current; if (!grid) return null;
      const { X, Y, R, ThetaRad } = grid;
      const x = X[selectedIndex];
      const y = Y[selectedIndex];
      const r = R[selectedIndex];
      const theta = ThetaRad[selectedIndex];
      const Vr = r * Math.sin(theta);
      const Vtheta = Math.cos(theta);
      const VthetaPhysical = Vtheta * r;
      const erx = Math.cos(theta);
      const ery = Math.sin(theta);
      const etx = -Math.sin(theta);
      const ety = Math.cos(theta);
      const redEndX = x + Vr * erx * scale;
      const redEndY = y + Vr * ery * scale;
      const blueEndX = x + VthetaPhysical * etx * scale;
      const blueEndY = y + VthetaPhysical * ety * scale;
      return { base: { x, y }, red: { x: redEndX, y: redEndY }, blue: { x: blueEndX, y: blueEndY } };
    };

    const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

    const updateDragOverlay = (x: number, y: number) => {
      const gd: any = plotRef.current; if (!gd) return;
      // Create or update a small overlay marker at (x,y)
      const markerTraceName = '__drag_marker__';
      const traces: any[] = gd.data || [];
      let idx = traces.findIndex((t: any) => t.name === markerTraceName);
      if (idx === -1) {
        const add = { type: 'scatter', mode: 'markers', x: [x], y: [y], marker: { size: 10, color: 'orange', line: { color: 'black', width: 2 } }, name: markerTraceName, showlegend: false, hoverinfo: 'skip' } as any;
        Plotly.addTraces(gd, [add]);
      } else {
        Plotly.restyle(gd, { x: [[x]], y: [[y]] }, [idx]);
      }
    };

    const ensureDragComponentTraces = () => {
      const gd: any = plotRef.current; if (!gd) return;
      const traces: any[] = gd.data || [];
      const purpleIdx = traces.findIndex((t: any) => t.name === '__drag_purple__');
      const toAdd: any[] = [];
      if (purpleIdx === -1) toAdd.push({ type: 'scatter', mode: 'lines+markers', x: [0,0], y: [0,0], line: { color: 'purple', width: 3 }, marker: { size: 4, color: 'purple' }, name: '__drag_purple__', showlegend: false, hoverinfo: 'skip' });
      if (toAdd.length) Plotly.addTraces(gd, toAdd);
    };

    const updateDragComponentTraces = (baseX: number, baseY: number, purpleEndX: number, purpleEndY: number) => {
      const gd: any = plotRef.current; if (!gd) return;
      const traces: any[] = gd.data || [];
      const purpleIdx = traces.findIndex((t: any) => t.name === '__drag_purple__');
      if (purpleIdx !== -1) {
        Plotly.restyle(gd, { x: [[baseX, purpleEndX]], y: [[baseY, purpleEndY]], 'line.color': 'purple', 'marker.color': 'purple' }, [purpleIdx]);
      }
    };

    const removeDragComponentTraces = () => {
      const gd: any = plotRef.current; if (!gd) return;
      const traces: any[] = gd.data || [];
      const purpleIdx = traces.findIndex((t: any) => t.name === '__drag_purple__');
      if (purpleIdx !== -1) Plotly.deleteTraces(gd, [purpleIdx]);
    };

    // Ultra-smooth DOM overlay for live drag (avoids Plotly redraws during move)
    const ensureDomDragOverlay = () => {
      let el = document.getElementById('__drag_dom_purple__') as HTMLDivElement | null;
      if (!el) {
        el = document.createElement('div');
        el.id = '__drag_dom_purple__';
        el.style.position = 'fixed';
        el.style.pointerEvents = 'none';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.width = '0px';
        el.style.height = '0px';
        el.style.zIndex = '10000';
        const line = document.createElement('div');
        line.className = 'line';
        line.style.position = 'absolute';
        line.style.left = '0px';
        line.style.top = '0px';
        line.style.height = '3px';
        line.style.width = '0px';
        line.style.background = 'purple';
        line.style.borderRadius = '2px';
        line.style.transformOrigin = '0 50%';
        el.appendChild(line);
        document.body.appendChild(el);
      }
    };

    const updateDomDragOverlay = (baseX: number, baseY: number, purpleEndX: number, purpleEndY: number) => {
      const gd: any = plotRef.current; if (!gd) return;
      const el = document.getElementById('__drag_dom_purple__') as HTMLDivElement | null;
      if (!el) return;
      const line = el.querySelector('.line') as HTMLDivElement | null;
      if (!line) return;
      const p0 = getPixelFromXY?.(baseX, baseY);
      const p1 = getPixelFromXY?.(purpleEndX, purpleEndY);
      if (!p0 || !p1) return;
      // Convert plot-relative pixels to viewport coords using container rect
      const rect = (gd as HTMLElement).getBoundingClientRect();
      const sx = rect.left + p0.px;
      const sy = rect.top + p0.py;
      const dx = (rect.left + p1.px) - sx;
      const dy = (rect.top + p1.py) - sy;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      line.style.width = `${len}px`;
      line.style.transform = `rotate(${ang}rad)`;
    };

    const removeDomDragOverlay = () => {
      const el = document.getElementById('__drag_dom_purple__');
      if (el && el.parentElement) el.parentElement.removeChild(el);
    };

    // Glowing, clickable vector 1 unit outward in +r from selected base
    const ensureGlowStyles = () => {
      let style = document.getElementById('__glow_styles__') as HTMLStyleElement | null;
      if (!style) {
        style = document.createElement('style');
        style.id = '__glow_styles__';
        style.textContent = `
@keyframes pulseGlow { 0% { box-shadow: 0 0 1.5px 0.5px rgba(0,0,0,0.35), 0 0 3px 1px rgba(0,0,0,0.2); opacity: 0.95; }
50% { box-shadow: 0 0 3px 1px rgba(0,0,0,0.5), 0 0 6px 2px rgba(0,0,0,0.3); opacity: 1; }
100% { box-shadow: 0 0 1.5px 0.5px rgba(0,0,0,0.35), 0 0 3px 1px rgba(0,0,0,0.2); opacity: 0.95; } }
#__glow_dom_vector__ { position: absolute; pointer-events: auto; z-index: 1001; }
#__glow_dom_vector__ .wrap { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 50%; }
#__glow_dom_vector__ .line { position: absolute; left: 0; top: -0.75px; height: 1.5px; width: 0; background: rgba(0,0,0,1); border-radius: 0.75px; animation: pulseGlow 1.6s ease-in-out infinite; }
#__glow_dom_vector__ .head { position: absolute; width: 0; height: 0; border-top: 5px solid transparent; border-bottom: 5px solid transparent; border-left: 10px solid rgba(0,0,0,1); filter: drop-shadow(0 0 2px rgba(0,0,0,0.5)); }
/* Grey theta glow styling */
@keyframes pulseGlowGrey { 0% { box-shadow: 0 0 1.5px 0.5px rgba(120,120,120,0.35), 0 0 3px 1px rgba(120,120,120,0.2); opacity: 0.95; }
50% { box-shadow: 0 0 3px 1px rgba(120,120,120,0.5), 0 0 6px 2px rgba(120,120,120,0.3); opacity: 1; }
100% { box-shadow: 0 0 1.5px 0.5px rgba(120,120,120,0.35), 0 0 3px 1px rgba(120,120,120,0.2); opacity: 0.95; } }
#__glow_dom_theta_vector__ { position: absolute; pointer-events: auto; z-index: 1000; }
#__glow_dom_theta_vector__ .wrap { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 50%; }
#__glow_dom_theta_vector__ .line { position: absolute; left: 0; top: -0.75px; height: 1.5px; width: 0; background: rgba(120,120,120,0.95); border-radius: 0.75px; animation: pulseGlowGrey 1.6s ease-in-out infinite; }
#__glow_dom_theta_vector__ .head { position: absolute; width: 0; height: 0; border-top: 5px solid transparent; border-bottom: 5px solid transparent; border-left: 10px solid rgba(120,120,120,0.95); filter: drop-shadow(0 0 2px rgba(120,120,120,0.5)); }
        `;
        document.head.appendChild(style);
      }
    };

    const ensureGlowOverlay = () => {
      let el = document.getElementById('__glow_dom_vector__') as HTMLDivElement | null;
      if (!el) {
        el = document.createElement('div');
        el.id = '__glow_dom_vector__';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.cursor = 'pointer';
        const wrap = document.createElement('div');
        wrap.className = 'wrap';
        const line = document.createElement('div');
        line.className = 'line';
        const head = document.createElement('div');
        head.className = 'head';
        wrap.appendChild(line);
        wrap.appendChild(head);
        el.appendChild(wrap);
        // Anchor overlay to the plot container so it scrolls with it
        const parent = plotRef.current;
        if (parent) {
          parent.style.position = parent.style.position || 'relative';
          parent.appendChild(el);
        } else {
          document.body.appendChild(el);
        }
        // Attach pick handler once
        const onGlowMouseDown = (ev: MouseEvent) => {
          if (selectedIndex === null) return;
          const grid = gridRef.current; if (!grid) return;
          const { X, Y, U, V, R, ThetaRad } = grid;
          const rSel = R[selectedIndex];
          const theta0Rad = ThetaRad[selectedIndex];
          const rTarget = rSel + 1;
          if (rTarget > maxRadius) return;
          // Find nearest grid index at (r+1, same theta)
          const tx = rTarget * Math.cos(theta0Rad);
          const ty = rTarget * Math.sin(theta0Rad);
          let idx = -1; let best = Infinity;
          for (let i = 0; i < X.length; i++) {
            const dx = X[i] - tx, dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
            if (d2 < best) { best = d2; idx = i; }
          }
          if (idx === -1) return;
          ev.preventDefault();
          // Start a constrained radial drag from r+1 back toward r along same theta
          const bx = X[idx];
          const by = Y[idx];
          dragRef.current = {
            active: true,
            component: 'black',
            line: 'radial',
            r0: rTarget,
            theta0Rad,
            currentR: rTarget,
            currentThetaRad: theta0Rad,
            overlayAdded: false,
            blackVec: { dx: U[idx], dy: V[idx] },
            glowMinR: Math.max(1, rSel - 1),
            glowMaxR: rTarget,
            glowThetaRad: theta0Rad,
          };
          // Temporarily disable pan during drag
          if (panEnabled && plotRef.current) {
            panWasEnabledDuringDragRef.current = true;
            Plotly.relayout(plotRef.current as any, { dragmode: false });
          } else {
            panWasEnabledDuringDragRef.current = false;
          }
          updateDragOverlay(bx, by);
          ensureDomDragOverlay();
          const purpleEndX = bx + dragRef.current.blackVec!.dx * scale;
          const purpleEndY = by + dragRef.current.blackVec!.dy * scale;
          updateDomDragOverlay(bx, by, purpleEndX, purpleEndY);
          // Turn the glow arrow purple while picked, then hide it to avoid double visuals
          const lineEl = el!.querySelector('.line') as HTMLDivElement | null;
          const headEl = el!.querySelector('.head') as HTMLDivElement | null;
          if (lineEl) lineEl.style.background = 'purple';
          if (headEl) headEl.style.borderLeftColor = 'purple';
          el!.style.display = 'none';
        };
        el.addEventListener('mousedown', onGlowMouseDown, true);
      } else {
        // Ensure expected structure exists
        if (!el.querySelector('.wrap')) {
          el.innerHTML = '';
          const wrap = document.createElement('div');
          wrap.className = 'wrap';
          const line = document.createElement('div');
          line.className = 'line';
          const head = document.createElement('div');
          head.className = 'head';
          wrap.appendChild(line);
          wrap.appendChild(head);
          el.appendChild(wrap);
        }
        el.style.cursor = 'pointer';
      }
    };

    const updateGlowOverlay = (baseX: number, baseY: number, endX: number, endY: number) => {
      const gd: any = plotRef.current; if (!gd) return;
      const el = document.getElementById('__glow_dom_vector__') as HTMLDivElement | null;
      if (!el) return;
      const wrap = el.querySelector('.wrap') as HTMLDivElement | null;
      const line = el.querySelector('.line') as HTMLDivElement | null;
      const head = el.querySelector('.head') as HTMLDivElement | null;
      if (!wrap || !line || !head) return;
      const p0 = getPixelFromXY?.(baseX, baseY);
      const p1 = getPixelFromXY?.(endX, endY);
      if (!p0 || !p1) return;
      const sx = p0.px;
      const sy = p0.py;
      const ex = p1.px;
      const ey = p1.py;
      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      wrap.style.transform = `rotate(${ang}rad)`;
      const headW = 12;
      line.style.width = `${Math.max(0, len - headW)}px`;
      line.style.transform = 'none';
      head.style.left = `${Math.max(0, len - headW)}px`;
      head.style.top = `-6px`;
      head.style.transform = 'none';
      (el as any).dataset.baseX = String(baseX);
      (el as any).dataset.baseY = String(baseY);
    };

    const removeGlowOverlay = () => {
      const el = document.getElementById('__glow_dom_vector__');
      if (el && el.parentElement) el.parentElement.removeChild(el);
    };

    // Grey glowing, non-interactive vector at +1 radian from selected base (same r)
    const ensureThetaGlowOverlay = () => {
      let el = document.getElementById('__glow_dom_theta_vector__') as HTMLDivElement | null;
      if (!el) {
        el = document.createElement('div');
        el.id = '__glow_dom_theta_vector__';
        el.style.left = '0px';
        el.style.top = '0px';
        el.style.cursor = 'pointer';
        const wrap = document.createElement('div');
        wrap.className = 'wrap';
        const hit = document.createElement('div');
        hit.className = 'hit';
        hit.style.position = 'absolute';
        hit.style.left = '0px';
        hit.style.top = '-7px';
        hit.style.height = '14px';
        hit.style.width = '0px';
        hit.style.background = 'rgba(0,0,0,0)';
        hit.style.pointerEvents = 'auto';
        const line = document.createElement('div');
        line.className = 'line';
        const head = document.createElement('div');
        head.className = 'head';
        wrap.appendChild(hit);
        wrap.appendChild(line);
        wrap.appendChild(head);
        el.appendChild(wrap);
        const parent = plotRef.current;
        if (parent) {
          parent.style.position = parent.style.position || 'relative';
          parent.appendChild(el);
        } else {
          document.body.appendChild(el);
        }
        // Attach pick handler once for theta-glow drag
        const onThetaGlowMouseDown = (ev: MouseEvent) => {
          if (selectedIndex === null) return;
          const grid = gridRef.current; if (!grid) return;
          const { R, ThetaRad } = grid;
          const rSel = R[selectedIndex];
          const thetaBase = ThetaRad[selectedIndex];
          const thetaStart = thetaBase + 1;
          // Start constrained angular drag along fixed r from thetaStart back to thetaBase
          const bx = rSel * Math.cos(thetaStart);
          const by = rSel * Math.sin(thetaStart);
          dragRef.current = {
            active: true,
            component: 'black',
            line: 'circle',
            r0: rSel,
            theta0Rad: thetaStart,
            currentR: rSel,
            currentThetaRad: thetaStart,
            overlayAdded: false,
            glowFixedR: rSel,
            glowThetaMinRad: Math.min(thetaBase, thetaStart),
            glowThetaMaxRad: Math.max(thetaBase, thetaStart),
          } as any;
          // Compute black vector at thetaStart exactly (field at (rSel, thetaStart))
          const VrT = rSel * Math.sin(thetaStart);
          const VthetaCoeffT = Math.cos(thetaStart);
          const VthetaPhysT = VthetaCoeffT * rSel;
          const uT = VrT * Math.cos(thetaStart) - VthetaPhysT * Math.sin(thetaStart);
          const vT = VrT * Math.sin(thetaStart) + VthetaPhysT * Math.cos(thetaStart);
          dragRef.current.blackVec = { dx: uT, dy: vT };
          // Temporarily disable pan during drag
          if (panEnabled && plotRef.current) {
            panWasEnabledDuringDragRef.current = true;
            Plotly.relayout(plotRef.current as any, { dragmode: false });
          } else {
            panWasEnabledDuringDragRef.current = false;
          }
          updateDragOverlay(bx, by);
          ensureDomDragOverlay();
          const purpleEndX = bx + uT * scale;
          const purpleEndY = by + vT * scale;
          updateDomDragOverlay(bx, by, purpleEndX, purpleEndY);
          // Hide the grey theta overlay while dragging to avoid double visuals
          (el as HTMLDivElement).style.display = 'none';
          ev.preventDefault();
        };
        // Allow picking by any part of the arrow: head, line, or hit track
        el.addEventListener('mousedown', onThetaGlowMouseDown, true);
        const wrapEl = el.querySelector('.wrap') as HTMLDivElement | null;
        const hitEl = el.querySelector('.hit') as HTMLDivElement | null;
        const lineEl = el.querySelector('.line') as HTMLDivElement | null;
        const headEl = el.querySelector('.head') as HTMLDivElement | null;
        if (wrapEl) wrapEl.addEventListener('mousedown', onThetaGlowMouseDown, true);
        if (hitEl) hitEl.addEventListener('mousedown', onThetaGlowMouseDown, true);
        if (lineEl) lineEl.addEventListener('mousedown', onThetaGlowMouseDown, true);
        if (headEl) headEl.addEventListener('mousedown', onThetaGlowMouseDown, true);
      } else {
        if (!el.querySelector('.wrap')) {
          el.innerHTML = '';
          const wrap = document.createElement('div');
          wrap.className = 'wrap';
          const hit = document.createElement('div');
          hit.className = 'hit';
          hit.style.position = 'absolute';
          hit.style.left = '0px';
          hit.style.top = '-7px';
          hit.style.height = '14px';
          hit.style.width = '0px';
          hit.style.background = 'rgba(0,0,0,0)';
          hit.style.pointerEvents = 'auto';
          const line = document.createElement('div');
          line.className = 'line';
          const head = document.createElement('div');
          head.className = 'head';
          wrap.appendChild(hit);
          wrap.appendChild(line);
          wrap.appendChild(head);
          el.appendChild(wrap);
        }
        el.style.cursor = 'pointer';
      }
    };

    const updateThetaGlowOverlay = (baseX: number, baseY: number, endX: number, endY: number) => {
      const gd: any = plotRef.current; if (!gd) return;
      const el = document.getElementById('__glow_dom_theta_vector__') as HTMLDivElement | null;
      if (!el) return;
      const wrap = el.querySelector('.wrap') as HTMLDivElement | null;
      const hit = el.querySelector('.hit') as HTMLDivElement | null;
      const line = el.querySelector('.line') as HTMLDivElement | null;
      const head = el.querySelector('.head') as HTMLDivElement | null;
      if (!wrap || !line || !head || !hit) return;
      const p0 = getPixelFromXY?.(baseX, baseY);
      const p1 = getPixelFromXY?.(endX, endY);
      if (!p0 || !p1) return;
      const sx = p0.px;
      const sy = p0.py;
      const ex = p1.px;
      const ey = p1.py;
      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      wrap.style.transform = `rotate(${ang}rad)`;
      const headW = 12;
      hit.style.width = `${Math.max(0, len)}px`;
      line.style.width = `${Math.max(0, len - headW)}px`;
      line.style.transform = 'none';
      head.style.left = `${Math.max(0, len - headW)}px`;
      head.style.top = `-6px`;
      head.style.transform = 'none';
    };

    const removeThetaGlowOverlay = () => {
      const el = document.getElementById('__glow_dom_theta_vector__');
      if (el && el.parentElement) el.parentElement.removeChild(el);
    };

    const removeDragOverlay = () => {
      const gd: any = plotRef.current; if (!gd) return;
      const traces: any[] = gd.data || [];
      const idx = traces.findIndex((t: any) => t.name === '__drag_marker__');
      if (idx !== -1) Plotly.deleteTraces(gd, [idx]);
    };

    const updateDragAtClient = (clientX: number, clientY: number) => {
      if (!dragRef.current.active || selectedIndex === null) return;
      const pos = getXYFromClient(clientX, clientY);
      if (!pos) return;
      const { x: mx, y: my } = pos;
      const grid = gridRef.current; if (!grid) return;
      const { thetaValsRad, rVals } = grid;
      const minR = rVals[0] ?? 1;
      const maxR = maxRadius;

      const rM = Math.sqrt(mx * mx + my * my);
      const thetaM = Math.atan2(my, mx);
      // If dragging the glow arrow, constrain along its radial segment [glowMinR, glowMaxR] at fixed theta
      if (dragRef.current.glowMinR !== undefined && dragRef.current.glowMaxR !== undefined && dragRef.current.glowThetaRad !== undefined) {
        const thetaFixed = dragRef.current.glowThetaRad;
        const erx = Math.cos(thetaFixed), ery = Math.sin(thetaFixed);
        const rAlong = Math.max(dragRef.current.glowMinR, Math.min(dragRef.current.glowMaxR, mx * erx + my * ery));
        const nx = rAlong * erx; const ny = rAlong * ery;
        dragRef.current.line = 'radial';
        dragRef.current.currentR = rAlong;
        dragRef.current.currentThetaRad = thetaFixed;
        ensureDomDragOverlay();
        const purpleEndX = nx + dragRef.current.blackVec!.dx * scale;
        const purpleEndY = ny + dragRef.current.blackVec!.dy * scale;
        updateDomDragOverlay(nx, ny, purpleEndX, purpleEndY);
        return;
      }
      // If dragging the theta-glow, constrain along fixed radius with theta in [min, max]
      if (dragRef.current.glowFixedR !== undefined && dragRef.current.glowThetaMinRad !== undefined && dragRef.current.glowThetaMaxRad !== undefined) {
        const rFixed = dragRef.current.glowFixedR;
        const thMin = dragRef.current.glowThetaMinRad;
        const thMax = dragRef.current.glowThetaMaxRad;
        const mid = (thMin + thMax) / 2;
        const unwrapToNear = (ang: number, ref: number) => ref + Math.atan2(Math.sin(ang - ref), Math.cos(ang - ref));
        const thetaNear = unwrapToNear(thetaM, mid);
        const thetaAlong = Math.max(thMin, Math.min(thMax, thetaNear));
        const nx = rFixed * Math.cos(thetaAlong);
        const ny = rFixed * Math.sin(thetaAlong);
        dragRef.current.line = 'circle';
        dragRef.current.currentR = rFixed;
        dragRef.current.currentThetaRad = thetaAlong;
        ensureDomDragOverlay();
        const purpleEndX = nx + dragRef.current.blackVec!.dx * scale;
        const purpleEndY = ny + dragRef.current.blackVec!.dy * scale;
        updateDomDragOverlay(nx, ny, purpleEndX, purpleEndY);
        return;
      }
      let thetaIdx = 0; let bestAng = Infinity;
      for (let i = 0; i < thetaValsRad.length; i++) {
        const d = Math.abs(Math.atan2(Math.sin(thetaM - thetaValsRad[i]), Math.cos(thetaM - thetaValsRad[i])));
        if (d < bestAng) { bestAng = d; thetaIdx = i; }
      }
      const thetaStar = thetaValsRad[thetaIdx];
      let rIdx = 0; let bestDR = Infinity;
      for (let i = 0; i < rVals.length; i++) {
        const d = Math.abs(rM - rVals[i]);
        if (d < bestDR) { bestDR = d; rIdx = i; }
      }
      const rStar = rVals[rIdx];

      const distToRadial = Math.abs(-Math.sin(thetaStar) * mx + Math.cos(thetaStar) * my);
      const distToCircle = Math.abs(rM - rStar);

      const current = dragRef.current.line; const margin = 1.15;
      if (current === 'radial') {
        if (distToCircle > distToRadial * margin) dragRef.current.line = 'radial'; else if (distToRadial > distToCircle * margin) dragRef.current.line = 'circle';
      } else if (current === 'circle') {
        if (distToRadial > distToCircle * margin) dragRef.current.line = 'circle'; else if (distToCircle > distToRadial * margin) dragRef.current.line = 'radial';
      } else {
        dragRef.current.line = distToRadial <= distToCircle ? 'radial' : 'circle';
      }

      let nx = 0, ny = 0;
      if (dragRef.current.line === 'radial') {
        const erx = Math.cos(thetaStar), ery = Math.sin(thetaStar);
        let rAlong = clamp(mx * erx + my * ery, minR, maxR);
        nx = rAlong * erx; ny = rAlong * ery;
        dragRef.current.currentR = rAlong;
        dragRef.current.currentThetaRad = thetaStar;
      } else {
        let rUse = rStar; let ang = thetaM;
        nx = rUse * Math.cos(ang); ny = rUse * Math.sin(ang);
        dragRef.current.currentR = rUse;
        dragRef.current.currentThetaRad = ang;
      }
      // Ensure DOM overlay (but do not spam Plotly restyles during drag)
      ensureDomDragOverlay();
      const purpleEndX = nx + dragRef.current.blackVec!.dx * scale;
      const purpleEndY = ny + dragRef.current.blackVec!.dy * scale;
      updateDomDragOverlay(nx, ny, purpleEndX, purpleEndY);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current.active || selectedIndex === null) return;
      console.log('onMouseMove called - dragRef.active:', dragRef.current.active, 'selectedIndex:', selectedIndex);
      pendingDragClientRef.current = { clientX: e.clientX, clientY: e.clientY };
      if (rafDragIdRef.current == null) {
        rafDragIdRef.current = requestAnimationFrame(() => {
          const pending = pendingDragClientRef.current;
          rafDragIdRef.current = null;
          if (!pending) return;
          pendingDragClientRef.current = null;
          updateDragAtClient(pending.clientX, pending.clientY);
        });
      }
    };

    const onMouseUp = () => {
      console.log('Mouse up called, active:', dragRef.current.active, 'selectedIndex:', selectedIndex);
      if (!dragRef.current.active || selectedIndex === null) return;
      // Flush any pending move to get final position before snapping
      if (rafDragIdRef.current != null) {
        try { cancelAnimationFrame(rafDragIdRef.current); } catch {}
        rafDragIdRef.current = null;
      }
      const pending = pendingDragClientRef.current;
      if (pending) {
        pendingDragClientRef.current = null;
        updateDragAtClient(pending.clientX, pending.clientY);
      }
      const grid = gridRef.current; if (!grid) { dragRef.current.active = false; removeDragOverlay(); removeDomDragOverlay(); return; }
      const { X, Y } = grid;
      // Use current position from drag state
      const tx = dragRef.current.currentR * Math.cos(dragRef.current.currentThetaRad);
      const ty = dragRef.current.currentR * Math.sin(dragRef.current.currentThetaRad);
      // Snap to nearest grid dot
      // If this was a glow-constrained drag, force snapping along the same θ to the closest integer r within [glowMinR, glowMaxR]
      let bestIdx = -1; let bestDist = Infinity;
      if (dragRef.current.glowThetaRad !== undefined) {
        const desiredTheta = dragRef.current.glowThetaRad;
        const desiredR = Math.round(Math.max(dragRef.current.glowMinR ?? 1, Math.min(dragRef.current.glowMaxR ?? maxRadius, dragRef.current.currentR)));
        const thetaTol = 1e-6; // radians
        for (let i = 0; i < X.length; i++) {
          const th = Theta[i];
          if (Math.abs(Math.atan2(Math.sin(th - desiredTheta), Math.cos(th - desiredTheta))) > thetaTol) continue;
          if (R[i] !== desiredR) continue;
          const dx = X[i] - tx; const dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
          if (d2 < bestDist) { bestDist = d2; bestIdx = i; }
        }
        // Fallback to global nearest if no exact match found (should not happen)
        if (bestIdx === -1) {
          for (let i = 0; i < X.length; i++) {
            const dx = X[i] - tx; const dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
            if (d2 < bestDist) { bestDist = d2; bestIdx = i; }
          }
        }
      } else if (dragRef.current.glowFixedR !== undefined && dragRef.current.glowThetaMinRad !== undefined && dragRef.current.glowThetaMaxRad !== undefined) {
        // Snap to the base location at same fixed r and base theta (selected index)
        const desiredR = dragRef.current.glowFixedR;
        const desiredTheta = Theta[selectedIndex!];
        const thetaTol = 1e-6;
        for (let i = 0; i < X.length; i++) {
          const th = Theta[i];
          if (R[i] !== desiredR) continue;
          if (Math.abs(Math.atan2(Math.sin(th - desiredTheta), Math.cos(th - desiredTheta))) > thetaTol) continue;
          const dx = X[i] - tx; const dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
          if (d2 < bestDist) { bestDist = d2; bestIdx = i; }
        }
        if (bestIdx === -1) {
          for (let i = 0; i < X.length; i++) {
            const dx = X[i] - tx; const dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
            if (d2 < bestDist) { bestDist = d2; bestIdx = i; }
          }
        }
      } else {
        for (let i = 0; i < X.length; i++) {
          const dx = X[i] - tx; const dy = Y[i] - ty;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDist) { bestDist = d2; bestIdx = i; }
        }
      }
      removeDragOverlay();
      removeDomDragOverlay();
      // After drop, reflect the final position with Plotly traces (single update)
      ensureDragComponentTraces();

      const isGlowDrag = dragRef.current.glowThetaRad !== undefined || dragRef.current.glowFixedR !== undefined;
      // Determine proximity to original selected dot P using pixel distance threshold
      let droppedAtBase = false;
      if (isGlowDrag && selectedIndex !== null) {
        const pSel = getPixelFromXY?.(X[selectedIndex], Y[selectedIndex]);
        const pDrop = getPixelFromXY?.(tx, ty);
        const thresholdPx = 25; // minimum threshold in pixels to count as dropping at P
        if (pSel && pDrop) {
          const dxp = pDrop.px - pSel.px;
          const dyp = pDrop.py - pSel.py;
          droppedAtBase = Math.hypot(dxp, dyp) <= thresholdPx;
        }
      }

      // Special handling for yellow dot mode - select the target dot
      if (dragRef.current.specialYellowDotMode && bestIdx !== -1) {
        console.log('Yellow dot mode: selecting target dot', bestIdx);
        setSelectedIndex(bestIdx);
        // Clear any existing preserved copies to show only red/blue vectors
        setPreservedCopies([]);
        // Clear the special mode flag
        dragRef.current.specialYellowDotMode = false;
      } else {
        // Only persist preserved copies if a glow drop landed exactly at the original selected dot
        // Skip preserved copy creation for special yellow dot mode - we just want to select the target dot
        if (dragRef.current.blackVec && (!isGlowDrag || droppedAtBase)) {
        const baseX = bestIdx !== -1 ? X[bestIdx] : tx;
        const baseY = bestIdx !== -1 ? Y[bestIdx] : ty;
        const base = { x: baseX, y: baseY };
        
        // Purple vector (copy of black vector)
        const purpleEnd = { 
          x: baseX + dragRef.current.blackVec.dx * scale, 
          y: baseY + dragRef.current.blackVec.dy * scale 
        };
        
        // Calculate cyan and magenta components in terms of basis vectors at the dropped location
        const droppedR = bestIdx !== -1 ? R[bestIdx] : Math.sqrt(tx*tx + ty*ty);
        const droppedThetaRad = bestIdx !== -1 ? Theta[bestIdx] : Math.atan2(ty, tx);
        
        // Basis vectors at dropped location
        const erx = Math.cos(droppedThetaRad), ery = Math.sin(droppedThetaRad);
        const etx = -Math.sin(droppedThetaRad), ety = Math.cos(droppedThetaRad);
        
        // Project black vector onto basis vectors at dropped location
        const VrDropped = dragRef.current.blackVec.dx * erx + dragRef.current.blackVec.dy * ery;
        const VthetaDropped = dragRef.current.blackVec.dx * etx + dragRef.current.blackVec.dy * ety;
        
          // Cyan component (radial at dropped location)
        const cyanEnd = { 
          x: baseX + VrDropped * erx * scale, 
          y: baseY + VrDropped * ery * scale 
        };
        
          // Magenta component (tangential at dropped location)
        const magentaEnd = { 
          x: baseX + VthetaDropped * etx * scale, 
          y: baseY + VthetaDropped * ety * scale 
        };
        
        console.log('Creating preserved copy at:', base, 'purpleEnd:', purpleEnd);
        const isThetaDrag = dragRef.current.glowFixedR !== undefined && dragRef.current.glowThetaMinRad !== undefined;
        setPreservedCopies((prev) => [...prev, { base, purpleEnd, cyanEnd, magentaEnd, mode: isThetaDrag ? 'theta' : 'r' }]);
      }
      }
      
      dragRef.current.active = false;
      dragRef.current.line = null;
      if (!isGlowDrag && !dragRef.current.specialYellowDotMode && bestIdx !== -1) setSelectedIndex(bestIdx);
      // For glow drags: only if dropped at base do we remove/suppress overlays; otherwise keep them
      if (isGlowDrag) {
        if (droppedAtBase) {
        suppressGlowRef.current = true;
        glowSuppressedSelectionIdxRef.current = selectedIndex;
          try { removeGlowOverlay(); } catch {}
          try { removeThetaGlowOverlay(); } catch {}
          // Restore any underlying Plotly arrow colors hidden by overlays
        try {
          const idx = glowHiddenIdxRef.current;
          if (idx !== null && plotRef.current) {
            const prop: any = {}; prop[`annotations[${idx}].arrowcolor`] = 'rgba(50,50,50,0.8)';
            Plotly.relayout(plotRef.current as any, prop as any);
            glowHiddenIdxRef.current = null;
          }
        } catch {}
          try {
            const idxT = thetaGlowHiddenIdxRef.current;
            if (idxT !== null && plotRef.current) {
              const prop: any = {}; prop[`annotations[${idxT}].arrowcolor`] = 'rgba(50,50,50,0.8)';
              Plotly.relayout(plotRef.current as any, prop as any);
              thetaGlowHiddenIdxRef.current = null;
            }
          } catch {}
          // Clear all glow constraints
        dragRef.current.glowMinR = undefined;
        dragRef.current.glowMaxR = undefined;
        dragRef.current.glowThetaRad = undefined;
        dragRef.current.glowFixedR = undefined;
        dragRef.current.glowThetaMinRad = undefined;
        dragRef.current.glowThetaMaxRad = undefined;
        } else {
          // Cancel: keep overlays visible and selection unchanged. Restore overlays to original locations.
          try {
            // Restore black r+1 glow overlay
            const el = document.getElementById('__glow_dom_vector__') as HTMLDivElement | null;
            if (el) {
              const lineEl = el.querySelector('.line') as HTMLDivElement | null;
              const headEl = el.querySelector('.head') as HTMLDivElement | null;
              if (lineEl) lineEl.style.background = 'black';
              if (headEl) headEl.style.borderLeftColor = 'black';
              el.style.display = '';
            }
            if (selectedIndex !== null) {
              const rSel = gridRef.current!.R[selectedIndex];
              const theta0Rad = gridRef.current!.ThetaRad[selectedIndex];
              const rTarget = rSel + 1;
              if (rTarget <= gridRef.current!.maxRadius) {
                // find point at (r+1, same theta)
                const tx0 = rTarget * Math.cos(theta0Rad);
                const ty0 = rTarget * Math.sin(theta0Rad);
                let idx0 = -1; let best0 = Infinity;
                for (let i = 0; i < gridRef.current!.X.length; i++) {
                  const dx0 = gridRef.current!.X[i] - tx0, dy0 = gridRef.current!.Y[i] - ty0; const d20 = dx0*dx0 + dy0*dy0;
                  if (d20 < best0) { best0 = d20; idx0 = i; }
                }
                if (idx0 !== -1) {
                  const bx0 = gridRef.current!.X[idx0];
                  const by0 = gridRef.current!.Y[idx0];
                  const ex0 = bx0 + gridRef.current!.U[idx0] * scale;
                  const ey0 = by0 + gridRef.current!.V[idx0] * scale;
                  ensureGlowOverlay();
                  updateGlowOverlay(bx0, by0, ex0, ey0);
                }
              }
            }
          } catch {}
          try {
            // Restore gray theta+1 glow overlay
            const elT = document.getElementById('__glow_dom_theta_vector__') as HTMLDivElement | null;
            if (elT) {
              elT.style.display = '';
            }
            if (selectedIndex !== null) {
              const rSel = gridRef.current!.R[selectedIndex];
              const thetaBase = gridRef.current!.ThetaRad[selectedIndex];
              const thetaStart = thetaBase + 1;
              const bxT = rSel * Math.cos(thetaStart);
              const byT = rSel * Math.sin(thetaStart);
              const VrT = rSel * Math.sin(thetaStart);
              const VthetaCoeffT = Math.cos(thetaStart);
              const VthetaPhysT = VthetaCoeffT * rSel;
              const uT = VrT * Math.cos(thetaStart) - VthetaPhysT * Math.sin(thetaStart);
              const vT = VrT * Math.sin(thetaStart) + VthetaPhysT * Math.cos(thetaStart);
              const exT = bxT + uT * scale;
              const eyT = byT + vT * scale;
              ensureThetaGlowOverlay();
              updateThetaGlowOverlay(bxT, byT, exT, eyT);
            }
          } catch {}
          // Clear constraints for next drag
          dragRef.current.glowMinR = undefined;
          dragRef.current.glowMaxR = undefined;
          dragRef.current.glowThetaRad = undefined;
          dragRef.current.glowFixedR = undefined;
          dragRef.current.glowThetaMinRad = undefined;
          dragRef.current.glowThetaMaxRad = undefined;
        }
      }
      // Restore pan if it was enabled before drag
      if (panWasEnabledDuringDragRef.current) {
        panWasEnabledDuringDragRef.current = false;
        if (plotRef.current) Plotly.relayout(plotRef.current as any, { dragmode: 'pan' });
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // (drag-to-copy removed mouse handlers)

    const onResize = () => Plotly.Plots.resize(plotRef.current!);
    // Show or remove the glowing +r vector overlay and +1 radian grey overlay based on selection
    // Track which underlying vector annotation we hide so we can restore it on cleanup

    if (selectedIndex !== null) {
      // Clear suppression if it was for a different selection
      if (glowSuppressedSelectionIdxRef.current !== null && glowSuppressedSelectionIdxRef.current !== selectedIndex) {
        suppressGlowRef.current = false;
        glowSuppressedSelectionIdxRef.current = null;
      }
      
      // Keep glow suppressed for the specific selection index right after a drop
      if (glowSuppressedSelectionIdxRef.current === selectedIndex) {
        removeGlowOverlay();
        // Do not restore underlying arrow here; it was already restored at drop
        // Clear only the one-shot suppression when selection changes
      } else if (suppressGlowRef.current) {
        // Clear suppression if it was for a previous selection
        suppressGlowRef.current = false;
      }
      
      if (glowSuppressedSelectionIdxRef.current === selectedIndex) {
        // Skip recreating glow for this selection
      } else {
      if (suppressGlowRef.current) {
        // Suppressed once after a drop
        suppressGlowRef.current = false;
        removeGlowOverlay();
        // Ensure any previously hidden underlying annotation is restored
        try {
          const idx = glowHiddenIdxRef.current;
          if (idx !== null && plotRef.current) {
            const prop: any = {}; prop[`annotations[${idx}].arrowcolor`] = 'rgba(50,50,50,0.8)';
            Plotly.relayout(plotRef.current as any, prop as any);
            glowHiddenIdxRef.current = null;
          }
        } catch {}
      } else {
      ensureGlowStyles();
      ensureGlowOverlay();
      const x0 = X[selectedIndex];
      const y0 = Y[selectedIndex];
      const theta0 = Theta[selectedIndex];
      const rSel = R[selectedIndex];
      const rTarget = rSel + 1;
      if (rTarget > maxRadius) {
        removeGlowOverlay();
      } else {
        // Find the existing grid index at (r+1, same θ) and glow that vector
        const tx = rTarget * Math.cos(theta0);
        const ty = rTarget * Math.sin(theta0);
        let idx = -1; let best = Infinity;
        for (let i = 0; i < X.length; i++) {
          const dx = X[i] - tx, dy = Y[i] - ty; const d2 = dx*dx + dy*dy;
          if (d2 < best) { best = d2; idx = i; }
        }
        if (idx !== -1) {
          const bx = X[idx];
          const by = Y[idx];
          const ex = bx + U[idx] * scale;
          const ey = by + V[idx] * scale;
          updateGlowOverlay(bx, by, ex, ey);
          // Hide the underlying Plotly arrow so thickness appears identical
          const gd: any = plotRef.current;
          try {
            if (gd) {
              const prop: any = {};
              prop[`annotations[${idx}].arrowcolor`] = 'rgba(0,0,0,0)';
              Plotly.relayout(gd, prop as any);
              glowHiddenIdxRef.current = idx;
            }
          } catch {}
        } else {
          removeGlowOverlay();
        }
      }
      }
      // Grey theta overlay at exact (r, theta+1) with field vector there (skip when suppressed for this selection)
      if (glowSuppressedSelectionIdxRef.current !== selectedIndex) {
      ensureThetaGlowOverlay();
      {
        const thetaTarget = Theta[selectedIndex] + 1;
        const rSelExact = R[selectedIndex];
        const bx = rSelExact * Math.cos(thetaTarget);
        const by = rSelExact * Math.sin(thetaTarget);
        // Compute field at (r, thetaTarget)
        const VrT = rSelExact * Math.sin(thetaTarget);
        const VthetaCoeffT = Math.cos(thetaTarget);
        const VthetaPhysT = VthetaCoeffT * rSelExact;
        const uT = VrT * Math.cos(thetaTarget) - VthetaPhysT * Math.sin(thetaTarget);
        const vT = VrT * Math.sin(thetaTarget) + VthetaPhysT * Math.cos(thetaTarget);
        const ex = bx + uT * scale;
        const ey = by + vT * scale;
        updateThetaGlowOverlay(bx, by, ex, ey);
        }
      } else {
        try { removeThetaGlowOverlay(); } catch {}
      }
      }
    } else {
      removeGlowOverlay();
      removeThetaGlowOverlay();
    }
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (plotRef.current) {
        plotRef.current.removeAllListeners?.('plotly_click');
        plotRef.current.removeAllListeners?.('plotly_clickannotation');
        plotRef.current.removeAllListeners?.('plotly_annotationclick');
      }
      // Remove DOM listeners
      const gdEl: any = plotRef.current as any;
      try { gdEl?.removeEventListener?.('mousemove', onGdMouseMove, true); } catch {}
      try { gdEl?.removeEventListener?.('mousedown', onGdMouseDown, true); } catch {}
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      // Cancel any pending animation frame
      if (rafDragIdRef.current != null) {
        try { cancelAnimationFrame(rafDragIdRef.current); } catch {}
        rafDragIdRef.current = null;
      }
      pendingDragClientRef.current = null;
      removeDomDragOverlay();
      removeGlowOverlay();
      removeThetaGlowOverlay();
      // Restore hidden underlying vector arrow color
      try {
        if (glowHiddenIdxRef.current !== null && plotRef.current) {
          const prop: any = {};
          prop[`annotations[${glowHiddenIdxRef.current}].arrowcolor`] = 'rgba(50,50,50,0.8)';
          Plotly.relayout(plotRef.current as any, prop as any);
          glowHiddenIdxRef.current = null;
        }
      } catch {}
      try {
        if (thetaGlowHiddenIdxRef.current !== null && plotRef.current) {
          const prop: any = {};
          prop[`annotations[${thetaGlowHiddenIdxRef.current}].arrowcolor`] = 'rgba(50,50,50,0.8)';
          Plotly.relayout(plotRef.current as any, prop as any);
          thetaGlowHiddenIdxRef.current = null;
        }
      } catch {}
    };
  }, [scale, density, maxRadius, selectedIndex, panEnabled, preservedCopies, preservedSelections, diffInfo]);

  // Purge on unmount only
  useEffect(() => {
    return () => {
      if (plotRef.current) {
        try { Plotly.purge(plotRef.current); } catch {}
      }
    };
  }, []);

  // Clear selection on grid parameter changes
  useEffect(() => {
    setSelectedIndex(null);
  }, [density, maxRadius]);

  // Clear glow suppression when selection is cleared
  useEffect(() => {
    if (selectedIndex === null) {
      suppressGlowRef.current = false;
      glowSuppressedSelectionIdxRef.current = null;
    }
  }, [selectedIndex]);

  // External controls
  const setDragMode = (enablePan: boolean) => {
    setPanEnabled(enablePan);
    if (plotRef.current) Plotly.relayout(plotRef.current as any, { dragmode: enablePan ? 'pan' : false });
  };

  const getCurrentRanges = (): { x: [number, number]; y: [number, number] } => {
    const gd: any = plotRef.current;
    const def = initialRangesRef.current || { x: [-5, 5], y: [-5, 5] };
    if (!gd || !gd._fullLayout) return def;
    const xr = gd._fullLayout.xaxis?.range as [number, number] | undefined;
    const yr = gd._fullLayout.yaxis?.range as [number, number] | undefined;
    return { x: xr || def.x, y: yr || def.y };
  };

  const applyRanges = (x: [number, number], y: [number, number]) => {
    if (plotRef.current) Plotly.relayout(plotRef.current as any, { 'xaxis.range': x, 'yaxis.range': y });
  };

  const zoom = (factor: number) => {
    const { x, y } = getCurrentRanges();
    const xc = (x[0] + x[1]) / 2;
    const yc = (y[0] + y[1]) / 2;
    const hx = (x[1] - x[0]) / 2 / factor;
    const hy = (y[1] - y[0]) / 2 / factor;
    applyRanges([xc - hx, xc + hx], [yc - hy, yc + hy]);
  };

  const resetView = () => {
    const init = initialRangesRef.current;
    if (!init) return;
    applyRanges(init.x, init.y);
  };

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <div className="max-w-6xl mx-auto p-4">
        <h2 className="text-xl font-semibold mb-3">
          Vector Field on Parametric Grid: V{superscript('r')} = r sin(θ), V{superscript('θ')} = cos(θ)
        </h2>
        <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-2 text-sm">
          <strong>Parametric Grid:</strong> Parameter lines (r, θ) are mapped through the polar transform, forming a rectangular mesh in Cartesian space.
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="font-medium">Controls:</span>
          <button
            className={`px-2.5 py-1 rounded border ${panEnabled ? 'bg-gray-800 text-white border-gray-800' : 'bg-white border-gray-300'} focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500`}
            onClick={() => setDragMode(!panEnabled)}
          >
            {panEnabled ? 'Pan: On' : 'Pan: Off'}
          </button>
          <button
            className={`px-2.5 py-1 rounded border ${keepHistory ? 'bg-green-600 text-white border-green-600' : 'bg-white border-gray-300'} focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500`}
            onClick={() => setKeepHistory(v => !v)}
            title={keepHistory ? 'History On: keep previous vectors' : 'History Off: clear previous on new selection'}
          >
            {keepHistory ? 'Keep History: On' : 'Keep History: Off'}
          </button>
          <button className="px-2.5 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500" onClick={() => zoom(1.25)}>Zoom In</button>
          <button className="px-2.5 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500" onClick={() => zoom(1/1.25)}>Zoom Out</button>
          <button className="px-2.5 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500" onClick={resetView}>Reset View</button>
          <button
            className="px-2.5 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500"
            onClick={() => setShowLabelsBox(true)}
          >
            Show Labels
          </button>
          <div className="ml-auto flex items-center gap-2">
            <label className="font-medium">Vector Scale:</label>
            <input type="range" min={0.1} max={1.0} step={0.05} value={scale} onChange={(e) => setScale(parseFloat(e.target.value))} />
            <span className="px-2 py-0.5 rounded bg-gray-100 font-mono">{scale.toFixed(2)}</span>
          </div>
        </div>

        <div className="space-y-3 mb-4">
          <div className="flex items-center gap-3">
            <label className="w-40 font-medium">Grid Density:</label>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={densityIdx}
              onChange={(e) => setDensityIdx(parseInt(e.target.value))}
            />
            <span className="px-2 py-0.5 rounded bg-gray-100 font-mono">{Math.round(density)}</span>
            <span className="italic text-gray-600">{description}</span>
          </div>

          <div className="flex items-center gap-3">
            <label className="w-40 font-medium">Max Radius:</label>
            <input
              type="range"
              min={0}
              max={3}
              step={1}
              value={maxRadiusIdx}
              onChange={(e) => setMaxRadiusIdx(parseInt(e.target.value))}
            />
            <span className="px-2 py-0.5 rounded bg-gray-100 font-mono">{maxRadius}</span>
          </div>

          <div className="flex items-center gap-3 text-sm text-gray-700">
            <span className="w-40 font-medium">Interaction:</span>
            <span>Click a point to inspect.</span>
            <button
              className="ml-auto px-3 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500"
              onClick={() => { 
                setSelectedIndex(null); 
                setPreservedCopies([]); 
                suppressGlowRef.current = false;
                glowSuppressedSelectionIdxRef.current = null;
              }}
            >
              Clear Copies
            </button>
            <button
              className="px-3 py-1 rounded border bg-white border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 active:ring-2 active:ring-blue-500"
              onClick={() => { setPreservedSelections([]); }}
            >
              Clear Red/Blue
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[850px,1fr] gap-6 items-start">
          <div ref={plotRef} className="w-full" style={{ height: 850 }} />

          <div className="space-y-4">
            {showLabelsBox && (
              <div className="relative rounded-md border shadow-sm bg-white">
                <button
                  className="absolute top-1 right-1 text-xs px-2 py-1 rounded bg-gray-100 hover:bg-gray-200"
                  onClick={() => setShowLabelsBox(false)}
                >
                  ✕
                </button>
                <div className="p-3">
                  <h3 className="font-semibold mb-2">Vector Labels</h3>
                  <div className="grid grid-cols-1 gap-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'red' }} />
                      <span className="text-gray-800">V<sup>r</sup> (red)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'blue' }} />
                      <span className="text-gray-800">V<sup>θ</sup> (blue)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'purple' }} />
                      <span className="text-gray-800">Resultant |V| (purple)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'cyan' }} />
                      <span className="text-gray-800">Preserved radial (cyan)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'magenta' }} />
                      <span className="text-gray-800">Preserved tangential (magenta)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'black' }} />
                      <span className="text-gray-800">Base field vector (black)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'black' }} />
                      <span className="text-gray-800">Glow r+1 (black glow)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'gray' }} />
                      <span className="text-gray-800">Glow θ+1 (grey glow)</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div className="border rounded p-3 bg-white">
              <h3 className="font-semibold mb-2">Information</h3>
              <div className="text-sm text-gray-800 space-y-2">
                <div>
                  <span className="font-medium">Covariant derivatives (polar):</span>
                  <div className="mt-1 font-mono">
                    <div>&#8711;<sub>r</sub> V<sup>r</sup> = sin(&theta;)</div>
                    <div>&#8711;<sub>&theta;</sub> V<sup>r</sup> = 0</div>
                    <div>&#8711;<sub>r</sub> V<sup>&theta;</sup> = cos(&theta;)/r</div>
                    <div>&#8711;<sub>&theta;</sub> V<sup>&theta;</sup> = 0</div>
                  </div>
                </div>
                <p>
                  These express how V<sup>r</sup> and V<sup>&theta;</sup> vary along the parameter lines: red circles
                  (fixed r) and blue radials (fixed &theta;). They correspond to the plotted field
                  V<sup>r</sup>= r sin(&theta;), V<sup>&theta;</sup>= cos(&theta;), explaining the red/blue component arrows.
                </p>
              </div>
            </div>

            {diffInfo && covarBoxMinimized && (
              <div className="relative rounded-lg p-[1px]" style={{ background: 'linear-gradient(135deg, #ff8a00, #e52e71)' }}>
                <div className="rounded-lg bg-white p-3 shadow-lg">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-orange-700">Covariant derivative (along r)</h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                  </div>
                  <div className="text-sm text-gray-700 mb-2">
                    Take the vector at radius r+1 and move it inward along the same radial line, keeping it parallel to itself. At the base location, decompose that moved vector in the local basis: its radial/tangential components are drawn as cyan/magenta. Comparing these to the original red/blue components gives the covariant derivatives along r.
                  </div>
                  <div className="grid grid-cols-1 gap-2 font-mono text-sm">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'cyan' }} />
                      <span className="text-gray-800">
                        ∇<sub>r</sub> V<sup>r</sup> — Physical: <b>{diffInfo.dVr_dr.toFixed(3)}</b>
                        {' '}| Analytical: <b>{diffInfo.analyticVr.toFixed(3)}</b>
                      </span>
                      {diffInfo.matchVr && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded" style={{ background: 'magenta' }} />
                      <span className="text-gray-800">
                        ∇<sub>r</sub> V<sup>θ</sup> — Physical: <b>{diffInfo.dVtheta_dr.toFixed(3)}</b>
                        {' '}| Analytical: <b>{diffInfo.analyticVthetaCoeff.toFixed(3)}</b>
                      </span>
                      {diffInfo.matchVthetaComp && (
                        <span className="ml-2 text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-gray-700">
                    <div className="font-semibold mb-1">Details</div>
                    <div>θ = {formatThetaPi(diffInfo.base.theta)} | r = {diffInfo.base.r.toFixed(2)}</div>
                    <div className="font-mono">
                      <div>sin(θ) = {diffInfo.analyticVr.toFixed(3)}</div>
                      <div>cos(θ)/r = {diffInfo.analyticVthetaCoeff.toFixed(3)}</div>
                      <div>cos(θ) = {diffInfo.analyticVthetaPhysical.toFixed(3)}</div>
                      <div className="mt-1">Formulas (polar, coordinate basis):</div>
                      <div>(∇<sub>r</sub> V)<sup>r</sup> = ∂<sub>r</sub> V<sup>r</sup></div>
                      <div>(∇<sub>r</sub> V)<sup>θ</sup> = ∂<sub>r</sub> V<sup>θ</sup> + (1/r) V<sup>θ</sup></div>
                      <div className="mt-1">Nonzero Γ: Γ<sup>r</sup><sub>θθ</sub> = −r; Γ<sup>θ</sup><sub>rθ</sub> = Γ<sup>θ</sup><sub>θr</sub> = 1/r</div>
                      <div>With V<sup>r</sup> = r sin(θ), V<sup>θ</sup> = cos(θ):</div>
                      <div>(∇<sub>r</sub> V)<sup>r</sup> = ∂<sub>r</sub>(r sin(θ)) = sin(θ)</div>
                      <div>(∇<sub>r</sub> V)<sup>θ</sup> = ∂<sub>r</sub>(cos(θ)) + (1/r) cos(θ) = cos(θ)/r</div>
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-gray-600">
                    Legend: red/blue = original components; cyan/magenta = components of the vector brought from r+1 and expressed in the basis at this location.
                  </div>
                </div>
              </div>
            )}

            {selectedInfo && (
              <div className="border rounded p-3 bg-gray-50">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold">Vector Decomposition</h3>
                  <button
                    className="text-sm px-2 py-1 rounded bg-red-600 text-white focus:outline-none focus:ring-2 focus:ring-blue-300 focus:ring-offset-1 active:ring-2 active:ring-blue-300"
                    onClick={() => { 
                      setSelectedIndex(null); 
                      setPreservedCopies([]); 
                      suppressGlowRef.current = false;
                      glowSuppressedSelectionIdxRef.current = null;
                    }}
                  >
                    Clear
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 text-sm">
                  <div className="p-2 bg-white rounded border">
                    <div className="text-gray-600">Radial Component (V{superscript('r')})</div>
                    <div className="font-mono">{selectedInfo.Vr.toFixed(3)}</div>
                  </div>
                  <div className="p-2 bg-white rounded border">
                    <div className="text-gray-600">Tangential Component (V{superscript('θ')})</div>
                    <div className="font-mono">{selectedInfo.Vtheta.toFixed(3)}</div>
                  </div>
                  <div className="p-2 bg-white rounded border">
                    <div className="text-gray-600">Physical Tangential Length (|V<sup>θ</sup>|·r)</div>
                    <div className="font-mono">{selectedInfo.physical.toFixed(3)}</div>
                  </div>
                  <div className="p-2 bg-white rounded border">
                    <div className="text-gray-600">Location</div>
                    <div className="font-mono">
                      r = {selectedInfo.r.toFixed(3)} | θ = {formatThetaPi(selectedInfo.theta)} | (x, y) = (
                      {selectedInfo.x.toFixed(3)}, {selectedInfo.y.toFixed(3)})
                    </div>
                  </div>
                </div>
              </div>
            )}
            {diffInfo && diffInfo.mode === 'r' && !covarBoxMinimized && (
              <div className="fixed bottom-4 right-4 z-50 max-w-sm">
                <div className="relative rounded-lg p-[1px]" style={{ background: 'linear-gradient(135deg, #ff8a00, #e52e71)' }}>
                  <div className="rounded-lg bg-white p-3 shadow-lg" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-orange-700">Covariant derivative (along r)</h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                        <button className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700 hover:bg-gray-200" onClick={() => setCovarBoxMinimized(true)}>Close</button>
                      </div>
                    </div>
                    <div className="text-sm text-gray-700 mb-2">
                      Take the vector at radius r+1 and move it inward along the same radial line, keeping it parallel to itself. At the base location, decompose that moved vector in the local basis: its radial/tangential components are drawn as cyan/magenta. Comparing these to the original red/blue components gives the covariant derivatives along r.
                    </div>
                    <div className="grid grid-cols-1 gap-2 font-mono text-sm">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3 h-3 rounded" style={{ background: 'cyan' }} />
                        <span className="text-gray-800">
                          ∇<sub>r</sub> V<sup>r</sup> — Physical: <b>{diffInfo.dVr_dr.toFixed(3)}</b>
                          {' '}| Analytical: <b>{diffInfo.analyticVr.toFixed(3)}</b>
                        </span>
                        {diffInfo.matchVr && (
                          <span className="ml-2 text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3 h-3 rounded" style={{ background: 'magenta' }} />
                        <span className="text-gray-800">
                          ∇<sub>r</sub> V<sup>θ</sup> — Physical: <b>{diffInfo.dVtheta_dr.toFixed(3)}</b>
                          {' '}| Analytical: <b>{diffInfo.analyticVthetaCoeff.toFixed(3)}</b>
                        </span>
                        {diffInfo.matchVthetaComp && (
                          <span className="ml-2 text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-gray-700">
                      <div className="font-semibold mb-1">Details</div>
                      <div>θ = {formatThetaPi(diffInfo.base.theta)} | r = {diffInfo.base.r.toFixed(2)}</div>
                      <div className="font-mono">
                        <div>sin(θ) = {diffInfo.analyticVr.toFixed(3)}</div>
                        <div>cos(θ)/r = {diffInfo.analyticVthetaCoeff.toFixed(3)}</div>
                        <div>cos(θ) = {diffInfo.analyticVthetaPhysical.toFixed(3)}</div>
                        <div className="mt-1">Formulas (polar, coordinate basis):</div>
                        <div>(∇<sub>r</sub> V)<sup>r</sup> = ∂<sub>r</sub> V<sup>r</sup></div>
                        <div>(∇<sub>r</sub> V)<sup>θ</sup> = ∂<sub>r</sub> V<sup>θ</sup> + (1/r) V<sup>θ</sup></div>
                        <div className="mt-1">Nonzero Γ: Γ<sup>r</sup><sub>θθ</sub> = −r; Γ<sup>θ</sup><sub>rθ</sub> = Γ<sup>θ</sup><sub>θr</sub> = 1/r</div>
                        <div>With V<sup>r</sup> = r sin(θ), V<sup>θ</sup> = cos(θ):</div>
                        <div>(∇<sub>r</sub> V)<sup>r</sup> = ∂<sub>r</sub>(r sin(θ)) = sin(θ)</div>
                        <div>(∇<sub>r</sub> V)<sup>θ</sup> = ∂<sub>r</sub>(cos(θ)) + (1/r) cos(θ) = cos(θ)/r</div>
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-gray-600">
                      Legend: red/blue = original components; cyan/magenta = components of the vector brought from r+1 and expressed in the basis at this location.
                    </div>
                  </div>
                </div>
              </div>
            )}
            {diffInfo && diffInfo.mode === 'theta' && !covarBoxMinimized && (
              <div className="fixed bottom-4 right-4 z-50 max-w-sm">
                <div className="relative rounded-lg p-[1px]" style={{ background: 'linear-gradient(135deg, #4f46e5, #06b6d4)' }}>
                  <div className="rounded-lg bg-white p-3 shadow-lg" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-indigo-700">Covariant derivative (along θ)</h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">Matched</span>
                        <button className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700 hover:bg-gray-200" onClick={() => setCovarBoxMinimized(true)}>Close</button>
                      </div>
                    </div>
                    <div className="text-sm text-gray-700 mb-2">
                      Take the vector at angle θ+Δθ at the same radius and move it along the circle back to the base angle, keeping it parallel to itself. At the base, decompose that moved vector in the local basis. Comparing cyan/magenta to the original red/blue gives the covariant derivatives along θ.
                    </div>
                    <div className="grid grid-cols-1 gap-2 font-mono text-sm">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3 h-3 rounded" style={{ background: 'cyan' }} />
                        <span className="text-gray-800">∇<sub>θ</sub> V<sup>r</sup> — Physical: <b>{diffInfo.dVr_dr.toFixed(3)}</b> | Analytical: <b>{diffInfo.analyticVr.toFixed(3)}</b></span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3 h-3 rounded" style={{ background: 'magenta' }} />
                        <span className="text-gray-800">∇<sub>θ</sub> V<sup>θ</sup> — Physical: <b>{diffInfo.dVtheta_dr.toFixed(3)}</b> | Analytical: <b>{diffInfo.analyticVthetaCoeff.toFixed(3)}</b></span>
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-gray-700">
                      <div className="font-semibold mb-1">Details</div>
                      <div>θ = {formatThetaPi(diffInfo.base.theta)} | r = {diffInfo.base.r.toFixed(2)}</div>
                      <div className="font-mono">
                        <div>Expected: (∇<sub>θ</sub> V)<sup>r</sup> = 0</div>
                        <div>Expected: (∇<sub>θ</sub> V)<sup>θ</sup> = 0</div>
                      </div>
                    </div>
                    <div className="mt-3 text-xs text-gray-600">Legend: red/blue = original components; cyan/magenta = components of the vector brought from θ+Δθ and expressed at this location.</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function superscript(symbol: string) {
  return <sup>{symbol}</sup>;
}
