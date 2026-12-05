/** 画布几何：viewBox 960×640；梁线 y=170；SFD 零线 y=330；BMD 零线 y=500。 */
export const VIEW = {
  width: 960,
  height: 640,
  x0: 80,
  x1: 880,
  beamY: 170,
  sfdY: 330,
  bmdY: 500,
  /** 每张内力图的纵向半高（px）。 */
  plotHalf: 78,
} as const;

/** 梁坐标 x∈[0,L] → SVG 像素。 */
export function xToPx(x: number, L: number): number {
  if (L <= 0) return VIEW.x0;
  return VIEW.x0 + (x / L) * (VIEW.x1 - VIEW.x0);
}

/** SVG 像素 → 梁坐标。 */
export function pxToX(px: number, L: number): number {
  return ((px - VIEW.x0) / (VIEW.x1 - VIEW.x0)) * L;
}

/** 纵向比例：让 maxAbs 对应 plotHalf 像素。 */
export function scaleFor(maxAbs: number): number {
  if (!(maxAbs > 0)) return 1;
  return VIEW.plotHalf / maxAbs;
}

export function fmt(v: number, digits = 2): string {
  const s = v.toFixed(digits);
  return s === '-0.00' || s === '-0.0' || s === '-0' ? s.slice(1) : s;
}
