import { describe, expect, it } from 'vitest';
import { loadMomentAboutA, qAt, solve, totalLoad } from './solver';
import type { Beam, Load } from './types';

/** 固定种子伪随机数（mulberry32），不使用 Math.random。 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function randomBeam(rng: () => number, index: number): Beam {
  const type = rng() < 0.5 ? 'simple' : 'cantilever';
  const L = round2(2 + rng() * 8);
  const loads: Load[] = [];
  const count = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const roll = rng();
    if (roll < 0.35) {
      loads.push({ kind: 'point', P: round2(5 + rng() * 40), a: round2(rng() * L) });
    } else if (roll < 0.65) {
      const a = round2(rng() * (L - 1.5));
      const b = round2(a + 0.5 + rng() * (L - a - 0.5));
      loads.push({ kind: 'udl', q: round2(2 + rng() * 15), a, b });
    } else if (roll < 0.85) {
      const a = round2(rng() * (L - 1.5));
      const b = round2(a + 0.5 + rng() * (L - a - 0.5));
      loads.push({
        kind: 'tri',
        q0: round2(3 + rng() * 20),
        a,
        b,
        zeroAt: rng() < 0.5 ? 'a' : 'b',
      });
    } else {
      // 力偶不放在两端，保证简支 M(0)=M(L)=0 的边界断言成立。
      loads.push({
        kind: 'moment',
        M0: round2((rng() < 0.5 ? -1 : 1) * (5 + rng() * 40)),
        a: round2(L * (0.1 + rng() * 0.8)),
      });
    }
  }
  return { id: `rand-${index}`, type, L, loads };
}

function loadEndpoints(beam: Beam): number[] {
  const pts: number[] = [];
  for (const load of beam.loads) {
    pts.push(load.a);
    if (load.kind === 'udl' || load.kind === 'tri') pts.push(load.b);
  }
  return pts;
}

describe('性质测试', () => {
  it('平衡残差：30 根随机梁，竖向与对 x=0 的力矩残差 < 1e-8', () => {
    const rng = mulberry32(20261205);
    for (let i = 0; i < 30; i++) {
      const beam = randomBeam(rng, i);
      const r = solve(beam);
      const W = totalLoad(beam);
      const mA = loadMomentAboutA(beam);
      if (beam.type === 'simple') {
        expect(Math.abs((r.reactions.RA ?? 0) + (r.reactions.RB ?? 0) - W)).toBeLessThan(1e-8);
        expect(Math.abs((r.reactions.RB ?? 0) * beam.L + mA)).toBeLessThan(1e-8);
      } else {
        expect(Math.abs((r.reactions.RA ?? 0) - W)).toBeLessThan(1e-8);
        expect(Math.abs((r.reactions.MA ?? 0) + mA)).toBeLessThan(1e-8);
      }
    }
  });

  it('微分关系：200 个内部采样点，dM/dx=V 与 dV/dx=-q', () => {
    const rng = mulberry32(20261206);
    const h = 1e-5;
    for (let b = 0; b < 6; b++) {
      const beam = randomBeam(rng, 100 + b);
      const r = solve(beam);
      const ends = loadEndpoints(beam);
      let checked = 0;
      let guard = 0;
      while (checked < 200 && guard < 20000) {
        guard++;
        const x = 0.02 + rng() * (beam.L - 0.04);
        if (ends.some((e) => Math.abs(e - x) < 0.01)) continue;
        const s = r.sample(x);
        const dM = (r.sample(x + h).M - r.sample(x - h).M) / (2 * h);
        const dV = (r.sample(x + h).V - r.sample(x - h).V) / (2 * h);
        // 分母取 max(1, |理论值|)，避免 V≈0 处相对误差失真。
        expect(Math.abs(dM - s.V)).toBeLessThan(1e-4 * Math.max(1, Math.abs(s.V)));
        expect(Math.abs(dV + qAt(beam, x))).toBeLessThan(1e-4 * Math.max(1, Math.abs(qAt(beam, x))));
        checked++;
      }
      expect(checked).toBe(200);
    }
  });

  it('边界条件：支座弯矩、自由端内力、集中力跳变、力偶跳变', () => {
    const rng = mulberry32(20261207);
    for (let i = 0; i < 30; i++) {
      const beam = randomBeam(rng, 200 + i);
      const r = solve(beam);
      if (beam.type === 'simple') {
        expect(r.sample(0).M).toBeCloseTo(0, 9);
        expect(r.sample(beam.L).M).toBeCloseTo(0, 9);
      } else {
        expect(r.sample(beam.L).V).toBeCloseTo(0, 9);
        expect(r.sample(beam.L).M).toBeCloseTo(0, 9);
      }
      for (const load of beam.loads) {
        if (load.kind === 'point') {
          const dv = r.sampleSide(load.a, 'L').V - r.sampleSide(load.a, 'R').V;
          expect(dv).toBeCloseTo(load.P, 6);
        } else if (load.kind === 'moment') {
          const dm = r.sampleSide(load.a, 'L').M - r.sampleSide(load.a, 'R').M;
          expect(Math.abs(dm)).toBeCloseTo(Math.abs(load.M0), 6);
        }
      }
    }
  });
});
