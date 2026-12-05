import { describe, expect, it } from 'vitest';
import { getPreset } from '../data/presets';
import { solve } from '../solver';
import { diagnose, type SignConvention } from './diagnose';

function facts(id: string) {
  const preset = getPreset(id)!;
  const result = solve(preset.beam);
  return { beam: preset.beam, xStar: result.maxAbsM.x, M: result.maxAbsM.signed };
}

describe('诊断：6 个构造用例 + 1 个 GENERIC', () => {
  it('E1：ss-udl 答「上侧」', () => {
    const f = facts('ss-udl');
    const d = diagnose({ ...f, question: 'Q2', answer: { kind: 'Q2', side: 'top' } });
    expect(d.code).toBe('E1');
    expect(d.text).toBe('受拉侧判反了：本页 M>0 表示下侧受拉，不是上侧');
  });

  it('E1：cant-udl 答「下侧」', () => {
    const f = facts('cant-udl');
    const d = diagnose({ ...f, question: 'Q2', answer: { kind: 'Q2', side: 'bottom' } });
    expect(d.code).toBe('E1');
    expect(d.text).toBe('受拉侧判反了：本页 M<0 表示上侧受拉，不是下侧');
  });

  it('E2：ss-udl 点 x=0', () => {
    const f = facts('ss-udl');
    const d = diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 0 } });
    expect(d.code).toBe('E2');
    expect(d.text).toBe('均布荷载的合力在段中点，不在端点；再看 V=0 的截面');
  });

  it('E2：cant-udl 点 x=4', () => {
    const f = facts('cant-udl');
    const d = diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 4 } });
    expect(d.code).toBe('E2');
  });

  it('E7：ss-point 点 x=0（左支座）', () => {
    const f = facts('ss-point');
    const d = diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 0 } });
    expect(d.code).toBe('E7');
    expect(d.text).toBe('|V| 最大处 M 往往不是最大；M 的极值在 V=0 处');
  });

  it('E7：ss-point 点 x=6（右支座）', () => {
    const f = facts('ss-point');
    const d = diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 6 } });
    expect(d.code).toBe('E7');
  });

  it('GENERIC：ss-point 点 x=3.0', () => {
    const f = facts('ss-point');
    const d = diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 3 } });
    expect(d.code).toBe('GENERIC');
    expect(d.text).toBe('这次不是典型错法：先找 V=0 的截面，再看它落在哪');
  });

  it('GENERIC：Q2 走受拉侧那句，与 Q1 不同', () => {
    const d = diagnose({
      ...facts('ss-udl'),
      question: 'Q2',
      answer: { kind: 'Q2', side: 'bottom' },
    });
    expect(d.code).toBe('GENERIC');
    expect(d.text).toBe('这次不是典型错法：先看弯矩图在零轴哪一侧，再判断受拉侧');
  });

  it('悬臂固定端是真最大值，不触发 E7', () => {
    const f = facts('cant-point');
    expect(diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 0 } }).code).not.toBe('E7');
    expect(diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 0 } }).code).toBe('GENERIC');
  });

  it('每条文案 ≤40 字，且不说「你错了」', () => {
    const f = facts('ss-point');
    const texts = [
      diagnose({ ...facts('ss-udl'), question: 'Q2', answer: { kind: 'Q2', side: 'top' } }).text,
      diagnose({ ...facts('ss-udl'), question: 'Q2', answer: { kind: 'Q2', side: 'bottom' } }).text,
      diagnose({ ...facts('ss-udl'), question: 'Q1', answer: { kind: 'Q1', x: 0 } }).text,
      diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 0 } }).text,
      diagnose({ ...f, question: 'Q1', answer: { kind: 'Q1', x: 3 } }).text,
    ];
    for (const t of texts) {
      expect([...t].length).toBeLessThanOrEqual(40);
      expect(t).not.toContain('你错了');
    }
  });
});

describe('符号约定切换', () => {
  const conv: SignConvention[] = ['sagging-positive', 'hogging-positive'];

  for (const signConvention of conv) {
    it(`E1 两例在 ${signConvention} 下仍为 E1，文案跟随约定`, () => {
      const a = diagnose({
        ...facts('ss-udl'),
        question: 'Q2',
        answer: { kind: 'Q2', side: 'top' },
        signConvention,
      });
      const b = diagnose({
        ...facts('cant-udl'),
        question: 'Q2',
        answer: { kind: 'Q2', side: 'bottom' },
        signConvention,
      });
      expect(a.code).toBe('E1');
      expect(b.code).toBe('E1');
      if (signConvention === 'hogging-positive') {
        expect(a.text).toBe('受拉侧判反了：本页 M<0 表示下侧受拉，不是上侧');
        expect(b.text).toBe('受拉侧判反了：本页 M>0 表示上侧受拉，不是下侧');
      } else {
        expect(a.text).toBe('受拉侧判反了：本页 M>0 表示下侧受拉，不是上侧');
        expect(b.text).toBe('受拉侧判反了：本页 M<0 表示上侧受拉，不是下侧');
      }
    });
  }
});
