import { beamBreakpoints } from '../solver';
import type { Beam, Load, SolverResult } from '../types';
import { VIEW, fmt, scaleFor, xToPx } from './layout';

export interface RenderOptions {
  /** 是否绘制内力图；预测提问态为 false。 */
  showDiagrams: boolean;
  /** BMD 从左到右生长的进度 0..1。 */
  reveal?: number;
  /** 学生在梁上点的位置（揭晓后显示 pin）。 */
  studentX?: number | null;
  /** 正确截面高亮。 */
  correctX?: number | null;
  /** 是否渲染集中力拖拽手柄。 */
  showDragHandle?: boolean;
  /** 是否渲染预测提问态的点击命中区。 */
  pickBand?: boolean;
  /** 诊断标记：一条竖线 + 标签；只在揭晓态传入。 */
  diagMark?: { x: number; label: string } | null;
  /** 显示用符号：1 = M>0 下侧受拉；-1 = 只翻转显示的符号，物理受拉侧不变。 */
  displaySign?: 1 | -1;
  /** 采样点上限（≤400）。 */
  maxPoints?: number;
  title?: string;
}

interface SamplePoint {
  x: number;
  V: number;
  M: number;
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);
}

/** 采样：按分段均匀取点，并把段内的 V=0 截面并入，段首取右极限、段尾取左极限。 */
function buildSamples(result: SolverResult, xs: number[], maxPoints: number): SamplePoint[] {
  const n = xs.length - 1;
  const roots = result.zeroShear;
  const budget = Math.max(2 * n, maxPoints - n - roots.length);
  const per = Math.max(2, Math.floor(budget / n));
  const pts: SamplePoint[] = [];
  for (let i = 0; i < n; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const len = x1 - x0;
    const local: number[] = [];
    for (let k = 0; k <= per; k++) local.push(x0 + (len * k) / per);
    for (const z of roots) {
      if (z > x0 + 1e-9 && z < x1 - 1e-9) local.push(z);
    }
    local.sort((a, b) => a - b);
    for (let k = 0; k < local.length; k++) {
      const x = local[k];
      const s = k === local.length - 1 ? result.sampleSide(x1, 'L') : result.sample(x);
      pts.push({ x, V: s.V, M: s.M });
    }
  }
  return pts;
}

function maxAbsOf(pts: SamplePoint[], pick: (p: SamplePoint) => number): number {
  let m = 0;
  for (const p of pts) m = Math.max(m, Math.abs(pick(p)));
  return m;
}

function momentPath(cx: number, cy: number, r: number, ccw: boolean): string {
  const t1 = Math.PI / 2;
  const t2 = ccw ? t1 - 1.5 * Math.PI : t1 + 1.5 * Math.PI;
  const x1 = cx + r * Math.cos(t1);
  const y1 = cy + r * Math.sin(t1);
  const x2 = cx + r * Math.cos(t2);
  const y2 = cy + r * Math.sin(t2);
  return `M ${fmt(x1, 2)} ${fmt(y1, 2)} A ${r} ${r} 0 1 ${ccw ? 0 : 1} ${fmt(x2, 2)} ${fmt(y2, 2)}`;
}

function defs(reveal: number): string {
  const width = Math.max(0, Math.min(1, reveal)) * (VIEW.x1 - VIEW.x0 + 24);
  return `
  <defs>
    <marker id="mk-load" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M 0 0 L 10 5 L 0 10 z" class="mk-load" />
    </marker>
    <marker id="mk-moment" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 0 L 10 5 L 0 10 z" class="mk-moment" />
    </marker>
    <clipPath id="bmd-reveal"><rect data-reveal-rect x="${VIEW.x0 - 12}" y="0" width="${fmt(width, 2)}" height="${VIEW.height}" /></clipPath>
  </defs>`;
}

function background(): string {
  const lines: string[] = [];
  for (let x = 0; x <= VIEW.width; x += 40) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${VIEW.height}" />`);
  }
  for (let y = 0; y <= VIEW.height; y += 40) {
    lines.push(`<line x1="0" y1="${y}" x2="${VIEW.width}" y2="${y}" />`);
  }
  return `<g class="grid" aria-hidden="true">${lines.join('')}</g>`;
}

function supports(beam: Beam): string {
  const y = VIEW.beamY;
  const xa = VIEW.x0;
  const xb = VIEW.x1;
  if (beam.type === 'simple') {
    return `
    <g class="supports" aria-label="支座">
      <polygon class="support" points="${xa},${y + 3} ${xa - 16},${y + 28} ${xa + 16},${y + 28}" />
      <line class="ground" x1="${xa - 26}" y1="${y + 28}" x2="${xa + 26}" y2="${y + 28}" />
      <polygon class="support" points="${xb},${y + 3} ${xb - 16},${y + 28} ${xb + 16},${y + 28}" />
      <circle class="roller" cx="${xb - 8}" cy="${y + 34}" r="5" />
      <circle class="roller" cx="${xb + 8}" cy="${y + 34}" r="5" />
      <line class="ground" x1="${xb - 26}" y1="${y + 40}" x2="${xb + 26}" y2="${y + 40}" />
    </g>`;
  }
  const hatch: string[] = [];
  for (let i = -3; i <= 3; i++) {
    hatch.push(`<line class="hatch" x1="${xa}" y1="${y + i * 12}" x2="${xa - 20}" y2="${y + i * 12 + 12}" />`);
  }
  return `
    <g class="supports" aria-label="支座">
      <line class="fixed" x1="${xa}" y1="${y - 42}" x2="${xa}" y2="${y + 42}" />
      ${hatch.join('')}
    </g>`;
}

function loadGlyph(beam: Beam, load: Load): string {
  const L = beam.L;
  const y = VIEW.beamY;
  const top = y - 62;
  if (load.kind === 'point') {
    const px = xToPx(load.a, L);
    // P<0 表示向上的力：箭头从梁面指向荷载上方，标签保留负号。
    const up = load.P < 0;
    const y1 = up ? y - 6 : top;
    const y2 = up ? top : y - 6;
    return `
      <g class="load load-point" aria-label="集中力 P=${fmt(load.P, 1)} kN，位置 x=${fmt(load.a, 2)} m">
        <line class="arrow" x1="${fmt(px, 2)}" y1="${y1}" x2="${fmt(px, 2)}" y2="${y2}" marker-end="url(#mk-load)" />
        <text class="load-label" x="${fmt(px, 2)}" y="${top - 10}" text-anchor="middle">P=${fmt(load.P, 1)} kN</text>
      </g>`;
  }
  if (load.kind === 'moment') {
    const px = xToPx(load.a, L);
    const ccw = load.M0 > 0;
    return `
      <g class="load load-moment" aria-label="集中力偶 M0=${fmt(load.M0, 1)} kN·m，位置 x=${fmt(load.a, 2)} m">
        <path class="moment-arc" d="${momentPath(px, y, 26, ccw)}" marker-end="url(#mk-moment)" />
        <text class="load-label" x="${fmt(px, 2)}" y="${y - 38}" text-anchor="middle">M0=${fmt(load.M0, 1)} kN·m</text>
      </g>`;
  }
  const xa = xToPx(load.a, L);
  const xb = xToPx(load.b, L);
  const span = Math.max(1, Math.abs(xb - xa));
  const count = Math.max(2, Math.round(span / 34));
  const arrows: string[] = [];
  const ratioAt = (t: number): number =>
    load.kind === 'udl' ? 1 : load.zeroAt === 'a' ? t : 1 - t;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const px = xa + (xb - xa) * t;
    const len = 62 * ratioAt(t);
    if (len < 6) continue;
    arrows.push(
      `<line class="arrow" x1="${fmt(px, 2)}" y1="${fmt(y - len, 2)}" x2="${fmt(px, 2)}" y2="${y - 6}" marker-end="url(#mk-load)" />`,
    );
  }
  const label = load.kind === 'udl' ? `q=${fmt(load.q, 1)} kN/m` : `q0=${fmt(load.q0, 1)} kN/m`;
  const mid = (xa + xb) / 2;
  const topLine =
    load.kind === 'udl'
      ? `<line class="load-top" x1="${fmt(xa, 2)}" y1="${top}" x2="${fmt(xb, 2)}" y2="${top}" />`
      : `<line class="load-top" x1="${fmt(xa, 2)}" y1="${fmt(y - 62 * ratioAt(0), 2)}" x2="${fmt(xb, 2)}" y2="${fmt(y - 62 * ratioAt(1), 2)}" />`;
  return `
      <g class="load load-dist" aria-label="分布荷载 ${esc(label)}，区间 x=${fmt(load.a, 2)}–${fmt(load.b, 2)} m">
        ${topLine}
        ${arrows.join('')}
        <text class="load-label" x="${fmt(mid, 2)}" y="${top - 10}" text-anchor="middle">${esc(label)}</text>
      </g>`;
}

function dragHandle(beam: Beam): string {
  const point = beam.loads.find((l) => l.kind === 'point');
  if (!point || point.kind !== 'point') return '';
  const px = xToPx(point.a, beam.L);
  // 描边圆环 = 抓手圈；「可拖」小字与荷载标签同一基线，放在标签右侧。
  return `
      <g class="drag-handle-group">
        <circle class="drag-handle" data-drag-handle="point" cx="${fmt(px, 2)}" cy="${VIEW.beamY - 36}" r="22" />
        <text class="drag-hint" x="${fmt(px + 44, 2)}" y="${VIEW.beamY - 72}" text-anchor="start">可拖</text>
      </g>`;
}

/** 预测提问态的点击命中区：覆盖梁与支座，两端各外扩 22px（≥44px 命中区）。 */
function pickBand(): string {
  return `<rect class="pick-band" data-pick-band x="${VIEW.x0 - 22}" y="${VIEW.beamY - 44}" width="${VIEW.x1 - VIEW.x0 + 44}" height="96" />`;
}

/** 诊断标记：一条贯穿梁与内力图的竖线 + 标签（揭晓态才画）。 */
function diagMark(mark: { x: number; label: string }, L: number): string {
  const px = xToPx(mark.x, L);
  const labelX = Math.min(VIEW.x1, Math.max(VIEW.x0, px));
  return `<g class="diag-mark" aria-label="诊断标记：${esc(mark.label)}（x=${fmt(mark.x, 2)} m）"><line x1="${fmt(px, 2)}" y1="${VIEW.beamY - 70}" x2="${fmt(px, 2)}" y2="${VIEW.bmdY + VIEW.plotHalf}" /><text x="${fmt(labelX, 2)}" y="${VIEW.sfdY - VIEW.plotHalf - 6}" text-anchor="middle">${esc(mark.label)}</text></g>`;
}

function reactions(beam: Beam, result: SolverResult): string {
  const y = VIEW.beamY + 62;
  const parts: string[] = [];
  parts.push(
    `<text class="reaction" x="${VIEW.x0}" y="${y}" text-anchor="start">RA=${fmt(result.reactions.RA, 2)} kN</text>`,
  );
  if (beam.type === 'simple') {
    parts.push(
      `<text class="reaction" x="${VIEW.x1}" y="${y}" text-anchor="end">RB=${fmt(result.reactions.RB ?? 0, 2)} kN</text>`,
    );
  } else {
    parts.push(
      `<text class="reaction" x="${VIEW.x0 + 120}" y="${y}" text-anchor="start">MA=${fmt(result.reactions.MA ?? 0, 2)} kN·m</text>`,
    );
  }
  return `<g class="reactions" aria-label="支座反力">${parts.join('')}</g>`;
}

function xTicks(beam: Beam, xs: number[]): string {
  const y = VIEW.bmdY + VIEW.plotHalf + 22;
  const parts = xs.map(
    (x) =>
      `<g class="tick"><line x1="${fmt(xToPx(x, beam.L), 2)}" y1="${VIEW.bmdY + VIEW.plotHalf + 6}" x2="${fmt(xToPx(x, beam.L), 2)}" y2="${VIEW.bmdY + VIEW.plotHalf + 12}" /><text x="${fmt(xToPx(x, beam.L), 2)}" y="${y}" text-anchor="middle">${fmt(x, 2)}</text></g>`,
  );
  return `<g class="x-ticks" aria-label="x 坐标（m）">${parts.join('')}<text class="axis-unit" x="${VIEW.x1 + 14}" y="${y}" text-anchor="start">x (m)</text></g>`;
}

function diagram(
  kind: 'sfd' | 'bmd',
  beam: Beam,
  pts: SamplePoint[],
  scale: number,
  zeroY: number,
  result: SolverResult,
  displaySign: 1 | -1,
): string {
  const value = (p: SamplePoint): number => (kind === 'sfd' ? p.V : p.M);
  const yOf = (p: SamplePoint): number =>
    kind === 'sfd' ? zeroY - p.V * scale : zeroY + p.M * scale;
  const line = pts.map((p) => `${fmt(xToPx(p.x, beam.L), 2)},${fmt(yOf(p), 2)}`).join(' ');
  const area = `${fmt(xToPx(pts[0].x, beam.L), 2)},${zeroY} ${line} ${fmt(xToPx(pts[pts.length - 1].x, beam.L), 2)},${zeroY}`;
  let maxP = pts[0];
  let minP = pts[0];
  for (const p of pts) {
    if (value(p) > value(maxP)) maxP = p;
    if (value(p) < value(minP)) minP = p;
  }
  const unit = kind === 'sfd' ? 'kN' : 'kN·m';
  const title = kind === 'sfd' ? '剪力图 V' : '弯矩图 M';
  const extra: string[] = [];
  if (kind === 'sfd') {
    for (const z of result.zeroShear) {
      const px = xToPx(z, beam.L);
      extra.push(
        `<circle class="zero-mark" cx="${fmt(px, 2)}" cy="${zeroY}" r="4" /><text class="zero-label" x="${fmt(px, 2)}" y="${zeroY + 18}" text-anchor="middle">V=0 @ ${fmt(z, 2)} m</text>`,
      );
    }
  } else {
    const px = xToPx(result.maxAbsM.x, beam.L);
    extra.push(
      `<line class="max-mark" x1="${fmt(px, 2)}" y1="${zeroY - VIEW.plotHalf}" x2="${fmt(px, 2)}" y2="${zeroY + VIEW.plotHalf}" /><text class="max-label" x="${fmt(px, 2)}" y="${zeroY - VIEW.plotHalf - 6}" text-anchor="middle">|M|max=${fmt(result.maxAbsM.value, 2)} ${unit} @ ${fmt(result.maxAbsM.x, 2)} m</text>`,
    );
  }
  const label = (v: number): string => fmt(v * (kind === 'bmd' ? displaySign : 1), 2);
  // 极值标注夹在图内，避免压住左侧轴标题。
  const labelX = (p: SamplePoint): number =>
    Math.min(VIEW.x1 - 26, Math.max(VIEW.x0 + 26, xToPx(p.x, beam.L)));
  // 极值标注写在远离零轴的一侧，避免压住曲线。
  const labelY = (p: SamplePoint): number => {
    const y = yOf(p);
    const positive = value(p) > 0;
    const above = kind === 'sfd' ? positive : !positive;
    return above ? y - 8 : y + 16;
  };
  const clip = kind === 'bmd' ? ' clip-path="url(#bmd-reveal)"' : '';
  return `
    <g class="diagram ${kind}" aria-label="${title}"${clip}>
      <line class="zero-line" x1="${VIEW.x0}" y1="${zeroY}" x2="${VIEW.x1}" y2="${zeroY}" />
      <polygon class="area" points="${area}" />
      <polyline class="curve" points="${line}" />
      ${extra.join('')}
      <text class="axis-title" x="${VIEW.x0 - 12}" y="${zeroY - VIEW.plotHalf + 4}" text-anchor="end">${title}</text>
      <text class="axis-unit" x="${VIEW.x0 - 12}" y="${zeroY - VIEW.plotHalf + 20}" text-anchor="end">${unit}</text>
      <text class="extreme" x="${fmt(labelX(maxP), 2)}" y="${fmt(labelY(maxP), 2)}" text-anchor="middle">${label(value(maxP))}</text>
      <text class="extreme" x="${fmt(labelX(minP), 2)}" y="${fmt(labelY(minP), 2)}" text-anchor="middle">${label(value(minP))}</text>
      <g class="scale-bar" aria-label="纵向比例">
        <line x1="${VIEW.x1 + 12}" y1="${zeroY - 20}" x2="${VIEW.x1 + 12}" y2="${zeroY + 20}" />
        <text x="${VIEW.x1 + 18}" y="${zeroY + 4}" text-anchor="start">${fmt(40 / scale, 1)} ${unit}</text>
      </g>
    </g>`;
}

export function renderScene(beam: Beam, result: SolverResult, options: RenderOptions): string {
  const displaySign = options.displaySign ?? 1;
  const reveal = options.reveal ?? 1;
  const xs = beamBreakpoints(beam);
  const pts = buildSamples(result, xs, options.maxPoints ?? 400);
  const maxV = maxAbsOf(pts, (p) => p.V);
  const maxM = maxAbsOf(pts, (p) => p.M);
  const vScale = scaleFor(maxV);
  const mScale = scaleFor(maxM);
  const title = options.title ?? `梁鉴 BeamLab：${beam.type === 'simple' ? '简支梁' : '悬臂梁'} L=${beam.L} m`;

  const convention =
    displaySign === 1
      ? '本页约定：M>0 = 下侧受拉（弯矩图画在受拉侧）'
      : '本页约定：M>0 = 上侧受拉（弯矩图仍画在受拉侧）';

  const pins: string[] = [];
  if (options.studentX != null) {
    const px = xToPx(options.studentX, beam.L);
    pins.push(
      `<g class="student-pin" aria-label="你的答案 x=${fmt(options.studentX, 2)} m"><line x1="${fmt(px, 2)}" y1="${VIEW.beamY - 46}" x2="${fmt(px, 2)}" y2="${VIEW.beamY + 46}" /><circle cx="${fmt(px, 2)}" cy="${VIEW.beamY - 46}" r="6" /><text x="${fmt(px, 2)}" y="${VIEW.beamY - 56}" text-anchor="middle">你点的是 x=${fmt(options.studentX, 2)} m</text></g>`,
    );
  }
  if (options.correctX != null) {
    const px = xToPx(options.correctX, beam.L);
    pins.push(
      `<rect class="correct-band" x="${fmt(px - 9, 2)}" y="${VIEW.beamY - 70}" width="18" height="${VIEW.bmdY + VIEW.plotHalf - (VIEW.beamY - 70)}" aria-label="正确截面 x=${fmt(options.correctX, 2)} m" />`,
    );
  }

  const diagrams = options.showDiagrams
    ? `${diagram('sfd', beam, pts, vScale, VIEW.sfdY, result, displaySign)}${diagram('bmd', beam, pts, mScale, VIEW.bmdY, result, displaySign)}${xTicks(beam, xs)}`
    : '';

  return `<svg class="scene" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-labelledby="scene-title scene-desc" xmlns="http://www.w3.org/2000/svg">
  <title id="scene-title">${esc(title)}</title>
  <desc id="scene-desc">${esc(convention)}；梁长 ${beam.L} m；${options.showDiagrams ? '含剪力图与弯矩图' : '内力图已隐藏'}。</desc>
  ${defs(reveal)}
  <rect class="bg" x="0" y="0" width="${VIEW.width}" height="${VIEW.height}" />
  ${background()}
  <g class="beam-group" aria-label="梁与支座">
    <line class="beam" x1="${VIEW.x0}" y1="${VIEW.beamY}" x2="${VIEW.x1}" y2="${VIEW.beamY}" />
    ${supports(beam)}
  </g>
  <g class="loads" aria-label="荷载">
    ${beam.loads.map((l) => loadGlyph(beam, l)).join('')}
  </g>
  ${options.showDragHandle ? dragHandle(beam) : ''}
  ${options.pickBand ? pickBand() : ''}
  ${options.showDiagrams ? reactions(beam, result) : ''}
  ${diagrams}
  ${pins.join('')}
  ${options.diagMark ? diagMark(options.diagMark, beam.L) : ''}
  <g class="legend" aria-label="图例">
    <text x="${VIEW.x0}" y="${VIEW.height - 14}">${esc(convention)}</text>
    <text x="${VIEW.x1}" y="${VIEW.height - 14}" text-anchor="end">V>0 画在轴上 · 虚线为弯矩图 · 实线为剪力图</text>
  </g>
  <g data-probe-layer></g>
</svg>`;
}
