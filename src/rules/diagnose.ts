import type { Answer, QuestionKind, Side } from '../predict/machine';
import type { Beam } from '../types';

export type DiagCode = 'E1' | 'E2' | 'E7' | 'GENERIC';
export type SignConvention = 'sagging-positive' | 'hogging-positive';

export interface DiagnoseInput {
  beam: Beam;
  question: QuestionKind;
  answer: Answer;
  /** 正确截面位置。 */
  xStar: number;
  /** 正确截面处 M 的物理符号（M>0 = 下侧受拉）。 */
  M: number;
  signConvention?: SignConvention;
}

export interface Diagnosis {
  code: DiagCode;
  text: string;
  highlight: { x: number; label: string };
}

const SIDE_LABEL: Record<Side, string> = { top: '上侧', bottom: '下侧' };

function other(side: Side): Side {
  return side === 'top' ? 'bottom' : 'top';
}

/** 支座位置：简支两端，悬臂只有固定端。 */
function supports(beam: Beam): number[] {
  return beam.type === 'simple' ? [0, beam.L] : [0];
}

const GENERIC_TEXT_Q1 = '这次不是典型错法：先找 V=0 的截面，再看它落在哪';
const GENERIC_TEXT_Q2 = '这次不是典型错法：先看弯矩图在零轴哪一侧，再判断受拉侧';

/** 兜底文案按题型分：位置题给找截面步骤，受拉侧题给看图步骤。 */
function genericText(question: QuestionKind): string {
  return question === 'Q2' ? GENERIC_TEXT_Q2 : GENERIC_TEXT_Q1;
}

/**
 * 规则化诊断。每条 ≤40 字；不说「你错了」，只说「你把 X 当成了 Y」。
 * 优先级：E1（Q2）→ E2（Q1 均布）→ E7（Q1 集中力）→ GENERIC。
 */
export function diagnose(input: DiagnoseInput): Diagnosis {
  const { beam, question, answer, xStar, M } = input;
  const sign = input.signConvention === 'hogging-positive' ? -1 : 1;

  if (question === 'Q2' && answer.kind === 'Q2') {
    const physical: Side = M > 0 ? 'bottom' : 'top';
    if (answer.side !== physical) {
      const displayed = M * sign;
      const positiveSide: Side = sign === 1 ? 'bottom' : 'top';
      const truth = displayed > 0 ? positiveSide : other(positiveSide);
      return {
        code: 'E1',
        text: `受拉侧判反了：本页 M${displayed > 0 ? '>0' : '<0'} 表示${SIDE_LABEL[truth]}受拉，不是${SIDE_LABEL[answer.side]}`,
        highlight: { x: xStar, label: '受拉侧' },
      };
    }
    return { code: 'GENERIC', text: genericText('Q2'), highlight: { x: xStar, label: 'V=0 截面' } };
  }

  if (question === 'Q1' && answer.kind === 'Q1') {
    const clickX = answer.x;
    const wrong = Math.abs(clickX - xStar) > 0.15;
    if (!wrong) {
      return { code: 'GENERIC', text: genericText('Q1'), highlight: { x: xStar, label: 'V=0 截面' } };
    }
    const udl = beam.loads.find((l) => l.kind === 'udl');
    if (udl && udl.kind === 'udl') {
      const nearEnd = Math.abs(clickX - udl.a) <= 0.4 || Math.abs(clickX - udl.b) <= 0.4;
      if (nearEnd) {
        return {
          code: 'E2',
          text: '均布荷载的合力在段中点，不在端点；再看 V=0 的截面',
          highlight: { x: (udl.a + udl.b) / 2, label: '合力作用点' },
        };
      }
    }
    if (beam.loads.some((l) => l.kind === 'point')) {
      for (const sx of supports(beam)) {
        const nearSupport = Math.abs(clickX - sx) <= 0.2;
        const correctNotHere = Math.abs(xStar - sx) > 0.15;
        if (nearSupport && correctNotHere) {
          return {
            code: 'E7',
            text: '|V| 最大处 M 往往不是最大；M 的极值在 V=0 处',
            highlight: { x: sx, label: '支座' },
          };
        }
      }
    }
  }

  return { code: 'GENERIC', text: genericText(question), highlight: { x: xStar, label: 'V=0 截面' } };
}
