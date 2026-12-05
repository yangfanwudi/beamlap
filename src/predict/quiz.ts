import type { Beam, SolverResult } from '../types';
import type { QuestionKind, Side } from './machine';

export interface Question {
  kind: QuestionKind;
  text: string;
  options?: { side: Side; label: string }[];
}

function fmt2(v: number): string {
  const s = v.toFixed(2);
  return s === '-0.00' ? '0.00' : s;
}

/**
 * 出题（一轮只出一题）。
 * - 梁上没有内力（|M|max ≤ 1e-9）不出题；
 * - `tied`（第二候选差 <5%）不出题；
 * - Q2 在 |M(x*)| < 5% max 时不出题；
 * - 返回 null 时由调用方 toast 并换一道。
 */
export function pickQuestion(
  beam: Beam,
  result: SolverResult,
  kind: QuestionKind,
): Question | null {
  if (result.maxAbsM.value <= 1e-9) return null;
  if (result.maxAbsM.tied) return null;
  if (kind === 'Q1') {
    return { kind: 'Q1', text: '|M| 最大的截面在哪？在梁上点一下。' };
  }
  const xStar = result.maxAbsM.x;
  if (Math.abs(result.maxAbsM.signed) < 0.05 * result.maxAbsM.value) return null;
  const text =
    beam.type === 'cantilever' && Math.abs(xStar) < 1e-9
      ? `在 x = ${fmt2(xStar)} m（固定端）处，哪一侧受拉？`
      : `在 x = ${fmt2(xStar)} m 处，哪一侧受拉？`;
  return {
    kind: 'Q2',
    text,
    options: [
      { side: 'top', label: '上侧' },
      { side: 'bottom', label: '下侧' },
    ],
  };
}
