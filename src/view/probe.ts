import type { Beam, SolverResult } from '../types';
import { VIEW, fmt, pxToX, xToPx } from './layout';

export interface ProbeHandle {
  update(x: number | null): void;
  destroy(): void;
}

const NS = 'http://www.w3.org/2000/svg';

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * 探针：mousemove → 最近截面，显示 x / V / M 读数。
 * 只在 explore 模式挂载；destroy() 会移除 data-probe 与事件。
 */
export function mountProbe(
  svg: SVGSVGElement,
  readout: HTMLElement,
  beam: Beam,
  result: SolverResult,
): ProbeHandle {
  const layer = svg.querySelector<SVGGElement>('[data-probe-layer]');
  if (!layer) return { update: () => undefined, destroy: () => undefined };

  const line = document.createElementNS(NS, 'line');
  line.setAttribute('class', 'probe-line');
  line.setAttribute('y1', String(VIEW.beamY - 62));
  line.setAttribute('y2', String(VIEW.bmdY + VIEW.plotHalf));
  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('class', 'probe-dot');
  dot.setAttribute('r', '5');
  layer.append(line, dot);
  layer.setAttribute('data-probe', '');
  readout.setAttribute('data-probe-readout', '');

  const paint = (x: number | null): void => {
    if (x == null) {
      line.setAttribute('visibility', 'hidden');
      dot.setAttribute('visibility', 'hidden');
      readout.textContent = '把鼠标移到梁上，读 x / V / M';
      return;
    }
    const px = xToPx(x, beam.L);
    const s = result.sample(x);
    line.setAttribute('x1', fmt(px, 2));
    line.setAttribute('x2', fmt(px, 2));
    line.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', fmt(px, 2));
    dot.setAttribute('cy', fmt(VIEW.beamY, 2));
    dot.setAttribute('visibility', 'visible');
    readout.textContent = `x = ${fmt(x, 2)} m · V = ${fmt(s.V, 2)} kN · M = ${fmt(s.M, 2)} kN·m`;
  };

  const onMove = (ev: PointerEvent): void => {
    const ctm = svg.getScreenCTM();
    if (!ctm || ctm.a === 0) return;
    const px = (ev.clientX - ctm.e) / ctm.a;
    const x = clamp(pxToX(px, beam.L), 0, beam.L);
    paint(Math.round(x * 100) / 100);
  };

  const onLeave = (): void => paint(null);

  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerleave', onLeave);
  paint(null);

  return {
    update: paint,
    destroy: () => {
      svg.removeEventListener('pointermove', onMove);
      svg.removeEventListener('pointerleave', onLeave);
      layer.removeAttribute('data-probe');
      layer.replaceChildren();
      readout.removeAttribute('data-probe-readout');
    },
  };
}
