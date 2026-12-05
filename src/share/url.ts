import { DEFAULT_PRESET_ID } from '../data/presets';
import type { QuestionKind } from '../predict/machine';

export interface ShareState {
  presetId: string;
  question: QuestionKind;
  locked: boolean;
}

export interface DecodedShare extends ShareState {
  /** 非法 presetId 时回退到默认示例梁。 */
  fallback: boolean;
}

/** 编码：#p=<presetId>&q=<Q1|Q2>&locked=1；答案、x*、M 值都不进 URL。 */
export function encodeShare(state: ShareState): string {
  const q = state.question === 'Q2' ? 'Q2' : 'Q1';
  return `#p=${encodeURIComponent(state.presetId)}&q=${q}&locked=${state.locked ? 1 : 0}`;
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
  };
}
