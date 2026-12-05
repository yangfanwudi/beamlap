import { describe, expect, it } from 'vitest';
import { getPreset } from '../data/presets';
import { solve } from '../solver';
import type { Beam } from '../types';
import { applyPreset, clampX, snapX, updatePointLoad } from './drag';
import { numericFields, parseNumber, setNumeric } from './numeric';

const ssPoint = (): Beam => getPreset('ss-point')!.beam;

describe('clampX / snapX / updatePointLoad（8 个用例）', () => {
  it('1 clampX：x<0 夹到 0', () => {
    expect(clampX(-3, 6)).toBe(0);
  });

  it('2 clampX：x>L 夹到 L', () => {
    expect(clampX(9.5, 6)).toBe(6);
  });

  it('3 snapX：吸附到 0.1 m', () => {
    expect(snapX(2.44)).toBeCloseTo(2.4, 10);
    expect(snapX(2.46)).toBeCloseTo(2.5, 10);
  });

  it('4 updatePointLoad：a=0 合法', () => {
    const next = updatePointLoad(ssPoint(), -1);
    expect(next.loads[0]).toEqual({ kind: 'point', P: 20, a: 0 });
  });

  it('5 updatePointLoad：a=L 合法', () => {
    const next = updatePointLoad(ssPoint(), 99);
    expect(next.loads[0]).toEqual({ kind: 'point', P: 20, a: 6 });
  });

  it('6 updatePointLoad：P=0 时位置仍可改', () => {
    const zero: Beam = { id: 'z', type: 'simple', L: 6, loads: [{ kind: 'point', P: 0, a: 2 }] };
    const next = updatePointLoad(zero, 3.04);
    expect(next.loads[0]).toEqual({ kind: 'point', P: 0, a: 3 });
  });

  it('7 切 preset 后重置：位置取新 preset 的 a', () => {
    const dragged = updatePointLoad(ssPoint(), 5.2);
    const next = applyPreset(getPreset('cant-point')!.beam);
    expect(dragged.loads[0]).toEqual({ kind: 'point', P: 20, a: 5.2 });
    expect(next.loads[0]).toEqual({ kind: 'point', P: 15, a: 4 });
  });

  it('8 非法输入回退：NaN 不改梁', () => {
    const beam = ssPoint();
    expect(updatePointLoad(beam, Number.NaN)).toBe(beam);
    expect(parseNumber('abc', 2.4)).toBe(2.4);
    expect(setNumeric(beam, 'P', Number.NaN)).toBe(beam);
  });
});

describe('拖动过程中 sample(x) 随 a 变化', () => {
  it('至少 3 个 x 点的内力随集中力位置改变', () => {
    const base = solve(ssPoint());
    const moved = solve(updatePointLoad(ssPoint(), 4.2));
    const changed = [1, 3, 5].filter((x) => {
      const a = base.sample(x);
      const b = moved.sample(x);
      return Math.abs(a.M - b.M) > 1e-6 || Math.abs(a.V - b.V) > 1e-6;
    });
    expect(changed.length).toBeGreaterThanOrEqual(3);
  });
});

describe('数值面板', () => {
  it('字段随荷载类型给出', () => {
    expect(numericFields(getPreset('ss-point')!.beam).map((f) => f.key)).toEqual(['P', 'a']);
    expect(numericFields(getPreset('ss-udl')!.beam).map((f) => f.key)).toEqual(['q', 'a']);
    expect(numericFields(getPreset('ss-moment')!.beam).map((f) => f.key)).toEqual(['M0', 'a']);
  });

  it('setNumeric 改写对应参数并夹住位置', () => {
    const beam = getPreset('ss-point')!.beam;
    expect(setNumeric(beam, 'P', 30).loads[0]).toEqual({ kind: 'point', P: 30, a: 2.4 });
    expect(setNumeric(beam, 'a', 12).loads[0]).toEqual({ kind: 'point', P: 20, a: 6 });
  });
});
