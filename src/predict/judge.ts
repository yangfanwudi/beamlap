import type { SolverResult } from '../types';
import type { Answer, QuestionKind, Side } from './machine';

export interface Verdict {
  correct: boolean;
  /** 正确截面位置（Q2 的 x* 必须等于 maxAbsM.x）。 */
  xStar: number;
  /** 正确截面处的 M（带符号，M>0 = 下侧受拉）。 */
  M: number;
  V: number;
}

/** 物理受拉侧：M>0 下侧受拉，M<0 上侧受拉。 */
export function tensionSide(M: number): Side {
  return M > 0 ? 'bottom' : 'top';
}

/** Q1：|x − x*| ≤ 0.15 m 算对；Q2：与物理受拉侧一致算对。 */
export function judgeAnswer(
  kind: QuestionKind,
  answer: Answer,
  result: SolverResult,
): Verdict {
  const xStar = result.maxAbsM.x;
  const s = result.sample(xStar);
  const correct =
    kind === 'Q1' && answer.kind === 'Q1'
      ? Math.abs(answer.x - xStar) <= 0.15
      : kind === 'Q2' && answer.kind === 'Q2'
        ? answer.side === tensionSide(s.M)
        : false;
  return { correct, xStar, M: s.M, V: s.V };
}
