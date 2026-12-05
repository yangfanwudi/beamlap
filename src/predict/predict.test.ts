import { describe, expect, it } from 'vitest';
import { getPreset, quizzablePresets, recommend } from '../data/presets';
import { solve } from '../solver';
import { canDrag, canProbe } from './machine';
import { judgeAnswer, tensionSide } from './judge';
import { pickQuestion } from './quiz';

describe('judgeAnswer：4 preset × Q1/Q2 正确答案', () => {
  const cases = [
    { id: 'ss-point', x: 2.4, side: 'bottom' as const },
    { id: 'ss-udl', x: 3, side: 'bottom' as const },
    { id: 'cant-point', x: 0, side: 'top' as const },
    { id: 'cant-udl', x: 0, side: 'top' as const },
  ];

  for (const c of cases) {
    it(`${c.id} Q1 判对`, () => {
      const result = solve(getPreset(c.id)!.beam);
      const v = judgeAnswer('Q1', { kind: 'Q1', x: c.x }, result);
      expect(v.correct).toBe(true);
      expect(v.xStar).toBeCloseTo(c.x, 6);
    });

    it(`${c.id} Q2 判对`, () => {
      const result = solve(getPreset(c.id)!.beam);
      const v = judgeAnswer('Q2', { kind: 'Q2', side: c.side }, result);
      expect(v.correct).toBe(true);
      expect(tensionSide(v.M)).toBe(c.side);
    });
  }

  it('Q1 超出 0.15 m 判错', () => {
    const result = solve(getPreset('ss-point')!.beam);
    expect(judgeAnswer('Q1', { kind: 'Q1', x: 2.7 }, result).correct).toBe(false);
    expect(judgeAnswer('Q1', { kind: 'Q1', x: 2.55 }, result).correct).toBe(true);
  });

  it('Q2 的 x* 必须等于 maxAbsM.x', () => {
    for (const preset of quizzablePresets()) {
      const result = solve(preset.beam);
      const q = pickQuestion(preset.beam, result, 'Q2');
      expect(q).not.toBeNull();
      const v = judgeAnswer('Q2', { kind: 'Q2', side: 'top' }, result);
      expect(v.xStar).toBe(result.maxAbsM.x);
    }
  });
});

describe('预测模式约束', () => {
  it('canDrag / canProbe 在 predict 下为 false', () => {
    expect(canDrag('predict')).toBe(false);
    expect(canProbe('predict')).toBe(false);
    expect(canDrag('explore')).toBe(true);
    expect(canProbe('explore')).toBe(true);
  });
});

describe('出题与同型推荐', () => {
  it('4 个可出题 preset 两两可达', () => {
    const ids = quizzablePresets().map((p) => p.id);
    for (const a of ids) {
      const list = recommend(a);
      for (const b of ids) {
        if (a === b) continue;
        expect(list).toContain(b);
      }
    }
  });

  it('同型优先：简支题先推荐简支题', () => {
    expect(recommend('ss-point')[0]).toBe('ss-udl');
    expect(recommend('cant-point')[0]).toBe('cant-udl');
  });

  it('并列最优不出题', () => {
    const result = solve(getPreset('cant-moment')!.beam);
    expect(result.maxAbsM.tied).toBe(true);
    expect(pickQuestion(getPreset('cant-moment')!.beam, result, 'Q1')).toBeNull();
  });

  it('Q1 题干固定', () => {
    const preset = getPreset('ss-udl')!;
    const q = pickQuestion(preset.beam, solve(preset.beam), 'Q1');
    expect(q?.text).toBe('|M| 最大的截面在哪？在梁上点一下。');
  });

  it('悬臂固定端的 Q2 题干带「固定端」', () => {
    const preset = getPreset('cant-point')!;
    const q = pickQuestion(preset.beam, solve(preset.beam), 'Q2');
    expect(q?.text).toBe('在 x = 0.00 m（固定端）处，哪一侧受拉？');
  });
});
