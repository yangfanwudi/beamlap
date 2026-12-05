import { DEFAULT_PRESET_ID } from '../data/presets';
import type { QuestionKind } from '../predict/machine';
import type { Beam, Load } from '../types';

export interface ShareState {
  presetId: string;
  question: QuestionKind;
  locked: boolean;
  /** 当前梁：只带梁型、L 与第一个荷载，改过的梁靠它带回去。 */
  beam?: Beam;
}

export interface DecodedShare extends Omit<ShareState, 'beam'> {
  /** 非法 presetId 时回退到默认示例梁。 */
  fallback: boolean;
  /** 链接里的梁参数；缺失或非法时为 null，由调用方回退到 preset 的梁。 */
  beam: Beam | null;
}

/** 梁参数键名统一加 b 前缀，避免与题目键 q 撞名。 */
const KEYS = {
  type: 'bt',
  L: 'bL',
  kind: 'bk',
  P: 'bP',
  a: 'ba',
  q: 'bq',
  b: 'bb',
  q0: 'bq0',
  M0: 'bM0',
  zeroAt: 'bz',
} as const;

/** 去掉浮点尾巴（2.4000000000000004 → 2.4）。 */
function num(v: number): string {
  return String(Number(v.toFixed(6)));
}

function numOf(raw: string | null): number | null {
  if (raw == null || raw.trim() === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

/** 编码：#p=&q=&locked=&bt=&bL=&bk=&…；答案、x*、M 值都不进 URL。 */
export function encodeShare(state: ShareState): string {
  const q = state.question === 'Q2' ? 'Q2' : 'Q1';
  const parts = [
    `p=${encodeURIComponent(state.presetId)}`,
    `q=${q}`,
    `locked=${state.locked ? 1 : 0}`,
  ];
  const beam = state.beam;
  const load = beam?.loads[0];
  if (beam && load) {
    parts.push(`${KEYS.type}=${beam.type}`, `${KEYS.L}=${num(beam.L)}`, `${KEYS.kind}=${load.kind}`);
    if (load.kind === 'point') parts.push(`${KEYS.P}=${num(load.P)}`);
    else if (load.kind === 'udl') parts.push(`${KEYS.q}=${num(load.q)}`);
    else if (load.kind === 'moment') parts.push(`${KEYS.M0}=${num(load.M0)}`);
    else parts.push(`${KEYS.q0}=${num(load.q0)}`);
    parts.push(`${KEYS.a}=${num(load.a)}`);
    if (load.kind === 'udl' || load.kind === 'tri') parts.push(`${KEYS.b}=${num(load.b)}`);
    if (load.kind === 'tri') parts.push(`${KEYS.zeroAt}=${load.zeroAt}`);
  }
  return `#${parts.join('&')}`;
}

function decodeBeam(params: URLSearchParams, id: string): Beam | null {
  const type = params.get(KEYS.type);
  const L = numOf(params.get(KEYS.L));
  const kind = params.get(KEYS.kind);
  const aRaw = numOf(params.get(KEYS.a));
  if ((type !== 'simple' && type !== 'cantilever') || L == null || !(L > 0) || aRaw == null) return null;
  const clamp = (v: number): number => Math.min(L, Math.max(0, v));
  const a = clamp(aRaw);
  let load: Load | null = null;
  if (kind === 'point') {
    const P = numOf(params.get(KEYS.P));
    if (P != null) load = { kind: 'point', P, a };
  } else if (kind === 'udl') {
    const q = numOf(params.get(KEYS.q));
    const b = numOf(params.get(KEYS.b));
    if (q != null && b != null) load = { kind: 'udl', q, a, b: clamp(b) };
  } else if (kind === 'moment') {
    const M0 = numOf(params.get(KEYS.M0));
    if (M0 != null) load = { kind: 'moment', M0, a };
  } else if (kind === 'tri') {
    const q0 = numOf(params.get(KEYS.q0));
    const b = numOf(params.get(KEYS.b));
    const zeroAt = params.get(KEYS.zeroAt);
    if (q0 != null && b != null && (zeroAt === 'a' || zeroAt === 'b')) {
      load = { kind: 'tri', q0, a, b: clamp(b), zeroAt };
    }
  }
  if (!load) return null;
  return { id, type, L, loads: [load] };
}

export function decodeShare(hash: string, isValidPreset: (id: string) => boolean): DecodedShare {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  const p = params.get('p') ?? '';
  const q = params.get('q');
  const locked = params.get('locked') === '1';
  const ok = p.length > 0 && isValidPreset(p);
  return {
    presetId: ok ? p : DEFAULT_PRESET_ID,
    question: q === 'Q2' ? 'Q2' : 'Q1',
    locked,
    fallback: !ok,
    beam: ok ? decodeBeam(params, p) : null,
  };
}
