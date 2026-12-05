import { describe, expect, it } from 'vitest';
import { resultantX, solve, totalLoad } from './solver';
import type { Beam } from './types';

const EPS = 1e-9;

describe('教材算例 1–8', () => {
  it('1 简支 L=6，集中力 P=20 kN @3.0', () => {
    const beam: Beam = { id: 'c1', type: 'simple', L: 6, loads: [{ kind: 'point', P: 20, a: 3 }] };
    const r = solve(beam);
    expect(r.reactions.RA).toBeCloseTo(10, 6);
    expect(r.reactions.RB).toBeCloseTo(10, 6);
    expect(r.maxAbsM.value).toBeCloseTo(30, 6);
    expect(r.maxAbsM.x).toBeCloseTo(3, 6);
  });

  it('2 简支 L=6，均布 q=10 kN/m 满跨', () => {
    const beam: Beam = {
      id: 'c2',
      type: 'simple',
      L: 6,
      loads: [{ kind: 'udl', q: 10, a: 0, b: 6 }],
    };
    const r = solve(beam);
    expect(r.reactions.RA).toBeCloseTo(30, 6);
    expect(r.reactions.RB).toBeCloseTo(30, 6);
    expect(r.maxAbsM.value).toBeCloseTo(45, 6);
    expect(r.maxAbsM.x).toBeCloseTo(3, 6);
  });

  it('3 简支 L=6，集中力偶 M0=30 kN·m（逆时针）@2.0', () => {
    const beam: Beam = {
      id: 'c3',
      type: 'simple',
      L: 6,
      loads: [{ kind: 'moment', M0: 30, a: 2 }],
    };
    const r = solve(beam);
    expect(r.reactions.RA).toBeCloseTo(5, 6);
    expect(r.reactions.RB).toBeCloseTo(-5, 6);
    expect(r.sampleSide(2, 'L').M).toBeCloseTo(10, 6);
    expect(r.sampleSide(2, 'R').M).toBeCloseTo(-20, 6);
    expect(Math.abs(r.sampleSide(2, 'L').M - r.sampleSide(2, 'R').M)).toBeCloseTo(30, 6);
  });

  it('4 简支 L=6，三角 0@0 → q0=12@6', () => {
    const beam: Beam = {
      id: 'c4',
      type: 'simple',
      L: 6,
      loads: [{ kind: 'tri', q0: 12, a: 0, b: 6, zeroAt: 'a' }],
    };
    const r = solve(beam);
    expect(r.reactions.RA).toBeCloseTo(12, 6);
    expect(r.reactions.RB).toBeCloseTo(24, 6);
    expect(r.maxAbsM.value).toBeCloseTo(27.712812921, 6);
    expect(r.maxAbsM.x).toBeCloseTo(3.464101615, 6);
    expect(r.zeroShear).toHaveLength(1);
    expect(r.zeroShear[0]).toBeCloseTo(3.464101615, 6);
  });

  it('5 悬臂 L=4，自由端 P=15 kN', () => {
    const beam: Beam = {
      id: 'c5',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'point', P: 15, a: 4 }],
    };
    const r = solve(beam);
    expect(r.sample(0).M).toBeCloseTo(-60, 6);
    expect(r.sample(4).M).toBeCloseTo(0, 6);
    expect(r.reactions.RA).toBeCloseTo(15, 6);
  });

  it('6 悬臂 L=4，均布 q=8 kN/m 满跨', () => {
    const beam: Beam = {
      id: 'c6',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'udl', q: 8, a: 0, b: 4 }],
    };
    const r = solve(beam);
    expect(r.sample(0).M).toBeCloseTo(-64, 6);
    expect(r.sample(4).M).toBeCloseTo(0, 6);
  });

  it('7 悬臂 L=4，自由端 M0=12 kN·m（逆时针）', () => {
    const beam: Beam = {
      id: 'c7',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'moment', M0: 12, a: 4 }],
    };
    const r = solve(beam);
    for (const x of [0, 1, 2, 3, 4 - EPS]) {
      expect(Math.abs(r.sample(x).M)).toBeCloseTo(12, 6);
    }
  });

  it('8 悬臂 L=4，三角 0@4 → q0=9@0', () => {
    const beam: Beam = {
      id: 'c8',
      type: 'cantilever',
      L: 4,
      loads: [{ kind: 'tri', q0: 9, a: 0, b: 4, zeroAt: 'b' }],
    };
    const r = solve(beam);
    expect(r.sample(0).M).toBeCloseTo(-24, 6);
    expect(totalLoad(beam)).toBeCloseTo(18, 6);
    expect(resultantX(beam)).toBeCloseTo(4 / 3, 6);
  });
});
