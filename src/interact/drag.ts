import type { Beam } from '../types';

/** 把 x 夹到 [0, L]。 */
export function clampX(x: number, L: number): number {
  return Math.min(L, Math.max(0, x));
}

/** 吸附到 0.1 m。 */
export function snapX(x: number, step = 0.1): number {
  return Math.round(x / step) * step;
}

/**
 * 拖动集中力：只改第一个集中力的位置，吸附 0.1 m 并夹到 [0, L]。
 * 非法输入（NaN/Infinity）或梁上没有集中力时原样返回。
 */
export function updatePointLoad(beam: Beam, x: number): Beam {
  if (!Number.isFinite(x)) return beam;
  const idx = beam.loads.findIndex((l) => l.kind === 'point');
  if (idx < 0) return beam;
  const a = clampX(snapX(x), beam.L);
  const loads = beam.loads.map((l, i) =>
    i === idx && l.kind === 'point' ? { kind: 'point' as const, P: l.P, a } : l,
  );
  return { ...beam, loads };
}

/** 切换 preset：整根梁替换，拖拽位置不保留。 */
export function applyPreset(next: Beam): Beam {
  return { id: next.id, type: next.type, L: next.L, loads: next.loads.map((l) => ({ ...l })) };
}

export interface DragHandle {
  destroy(): void;
}

/**
 * 挂载拖拽。监听挂在稳定的容器上（而不是会被重绘替换的手柄），
 * 这样拖动过程中重绘 SVG 不会丢失 pointer capture。
 */
export function mountDrag(
  host: HTMLElement,
  getBeam: () => Beam,
  pxToX: (px: number, L: number) => number,
  onMove: (x: number) => void,
  onEnd: () => void,
): DragHandle {
  let dragging = false;
  let raf = 0;
  let pending: number | null = null;

  const toX = (ev: PointerEvent): number | null => {
    const svg = host.querySelector('svg');
    const ctm = svg?.getScreenCTM();
    if (!ctm || ctm.a === 0) return null;
    const beam = getBeam();
    const px = (ev.clientX - ctm.e) / ctm.a;
    return clampX(snapX(pxToX(px, beam.L)), beam.L);
  };

  const flush = (): void => {
    raf = 0;
    if (pending != null) {
      onMove(pending);
      pending = null;
    }
  };

  const onDown = (ev: PointerEvent): void => {
    const target = ev.target as Element | null;
    if (!target?.closest('[data-drag-handle="point"]')) return;
    dragging = true;
    host.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  };

  const onPointerMove = (ev: PointerEvent): void => {
    if (!dragging) return;
    const x = toX(ev);
    if (x == null) return;
    pending = x;
    if (raf === 0) raf = requestAnimationFrame(flush);
  };

  const onUp = (ev: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    if (host.hasPointerCapture(ev.pointerId)) host.releasePointerCapture(ev.pointerId);
    if (raf !== 0) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (pending != null) {
      onMove(pending);
      pending = null;
    }
    onEnd();
  };

  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);

  return {
    destroy: () => {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onUp);
    },
  };
}
