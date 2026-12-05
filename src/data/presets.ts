import type { DiagCode } from '../rules/diagnose';
import type { Beam } from '../types';

export interface Preset {
  id: string;
  title: string;
  /** 一句话说明（夜简报式短句）。 */
  brief: string;
  beam: Beam;
  /** 是否可以出题；力偶 preset 只演示。 */
  quizzable: boolean;
}

export const PRESETS: Preset[] = [
  {
    id: 'ss-point',
    title: '简支 · 集中力 20 kN @2.4 m',
    brief: 'L=6 m，集中力偏置在 2.4 m。',
    quizzable: true,
    beam: { id: 'ss-point', type: 'simple', L: 6, loads: [{ kind: 'point', P: 20, a: 2.4 }] },
  },
  {
    id: 'ss-udl',
    title: '简支 · 满跨均布 10 kN/m',
    brief: 'L=6 m，均布荷载满跨。',
    quizzable: true,
    beam: { id: 'ss-udl', type: 'simple', L: 6, loads: [{ kind: 'udl', q: 10, a: 0, b: 6 }] },
  },
  {
    id: 'ss-moment',
    title: '简支 · 力偶 30 kN·m @2.0 m',
    brief: 'L=6 m，集中力偶只演示，不出题。',
    quizzable: false,
    beam: { id: 'ss-moment', type: 'simple', L: 6, loads: [{ kind: 'moment', M0: 30, a: 2 }] },
  },
  {
    id: 'cant-point',
    title: '悬臂 · 自由端 15 kN',
    brief: 'L=4 m，自由端一个集中力。',
    quizzable: true,
    beam: {
      id: 'cant-point',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'point', P: 15, a: 4 }],
    },
  },
  {
    id: 'cant-udl',
    title: '悬臂 · 满跨均布 8 kN/m',
    brief: 'L=4 m，均布荷载满跨。',
    quizzable: true,
    beam: {
      id: 'cant-udl',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'udl', q: 8, a: 0, b: 4 }],
    },
  },
  {
    id: 'cant-moment',
    title: '悬臂 · 自由端力偶 12 kN·m',
    brief: 'L=4 m，自由端力偶只演示，不出题。',
    quizzable: false,
    beam: {
      id: 'cant-moment',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'moment', M0: 12, a: 4 }],
    },
  },
];

export const DEFAULT_PRESET_ID = 'ss-point';

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function quizzablePresets(): Preset[] {
  return PRESETS.filter((p) => p.quizzable);
}

function loadKind(beam: Beam): string {
  return beam.loads[0]?.kind ?? 'none';
}

/**
 * 同型推荐：同梁型优先、同荷载次之、排除当前题。
 * 传入错因 code 时先按错因挑荷载：E7 优先集中力、E2 优先均布；
 * 其余情况保持「同梁型优先、同荷载次之」。
 * 返回其余全部可出题 preset（因此 4 个可出题 preset 两两可达）。
 */
export function recommend(presetId: string, code?: DiagCode): string[] {
  const current = getPreset(presetId);
  const others = quizzablePresets().filter((p) => p.id !== presetId);
  if (!current) return others.map((p) => p.id);
  const prefer = code === 'E7' ? 'point' : code === 'E2' ? 'udl' : null;
  return others
    .map((p) => {
      let score = 0;
      // 错因偏好的权重高于「同梁型 + 同荷载」之和，保证它排第一。
      if (prefer && loadKind(p.beam) === prefer) score += 4;
      if (p.beam.type === current.beam.type) score += 2;
      if (loadKind(p.beam) === loadKind(current.beam)) score += 1;
      return { id: p.id, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
}
