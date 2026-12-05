import type { Beam, Load, MaxAbsM, Reactions, Sample, SolverResult } from './types';

/** 每段 Simpson 积分的区间数（必须为偶数）。 */
const SIMPSON_N = 20;
/** 判定两个坐标是否重合的容差。 */
const SAME_X = 1e-9;
/** 判定 V 是否为零的容差。 */
const ZERO_TOL = 1e-12;
/** 并列最优判定：第二候选与最大值相差小于该比例时 tied=true。 */
const TIED_RATIO = 0.05;

interface Seg {
  x0: number;
  x1: number;
  /** 段左端（右侧极限）与段右端（左侧极限）的分布荷载强度，向下为正。 */
  qa: number;
  qb: number;
}

interface Section {
  x: number;
  side: 'L' | 'R';
  V: number;
  M: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** 把荷载位置夹到梁内；分布荷载区间过短时丢弃。 */
function normalizeLoads(beam: Beam): Load[] {
  const L = beam.L;
  const out: Load[] = [];
  for (const load of beam.loads) {
    if (load.kind === 'point') {
      out.push({ kind: 'point', P: load.P, a: clamp(load.a, 0, L) });
    } else if (load.kind === 'moment') {
      out.push({ kind: 'moment', M0: load.M0, a: clamp(load.a, 0, L) });
    } else {
      const a = clamp(Math.min(load.a, load.b), 0, L);
      const b = clamp(Math.max(load.a, load.b), 0, L);
      if (b - a <= SAME_X) continue;
      out.push(
        load.kind === 'udl'
          ? { kind: 'udl', q: load.q, a, b }
          : { kind: 'tri', q0: load.q0, a, b, zeroAt: load.zeroAt },
      );
    }
  }
  return out;
}

/**
 * 分布荷载强度 q(x)，向下为正。集中力与力偶不计入。
 * side 用于取单侧极限：段左端用 'R'，段右端用 'L'，避免相邻荷载在公共端点重复计入。
 */
function qOfLoads(loads: Load[], x: number, side: 'L' | 'R' | 'any'): number {
  let q = 0;
  for (const load of loads) {
    if (load.kind !== 'udl' && load.kind !== 'tri') continue;
    const { a, b } = load;
    const inRange =
      side === 'R' ? x >= a && x < b : side === 'L' ? x > a && x <= b : x >= a && x <= b;
    if (!inRange) continue;
    if (load.kind === 'udl') {
      q += load.q;
    } else {
      const t = (x - a) / (b - a);
      q += load.zeroAt === 'a' ? load.q0 * t : load.q0 * (1 - t);
    }
  }
  return q;
}

/** 分布荷载强度 q(x)，向下为正。 */
export function qAt(beam: Beam, x: number): number {
  return qOfLoads(normalizeLoads(beam), x, 'any');
}

/** 竖向荷载总量（向下为正）。 */
export function totalLoad(beam: Beam): number {
  let W = 0;
  for (const load of normalizeLoads(beam)) {
    if (load.kind === 'point') W += load.P;
    else if (load.kind === 'udl') W += load.q * (load.b - load.a);
    else if (load.kind === 'tri') W += (load.q0 * (load.b - load.a)) / 2;
  }
  return W;
}

/** 全部荷载对 x=0 的力矩和（逆时针为正）。 */
export function loadMomentAboutA(beam: Beam): number {
  let m = 0;
  for (const load of normalizeLoads(beam)) {
    if (load.kind === 'point') {
      m -= load.P * load.a;
    } else if (load.kind === 'udl') {
      m -= load.q * (load.b - load.a) * ((load.a + load.b) / 2);
    } else if (load.kind === 'tri') {
      const W = (load.q0 * (load.b - load.a)) / 2;
      const span = load.b - load.a;
      const xc = load.zeroAt === 'a' ? load.a + (2 / 3) * span : load.a + (1 / 3) * span;
      m -= W * xc;
    } else {
      m += load.M0;
    }
  }
  return m;
}

/** 竖向合力作用点（相对 x=0）；没有竖向荷载或存在力偶时无意义，返回 null。 */
export function resultantX(beam: Beam): number | null {
  const W = totalLoad(beam);
  if (Math.abs(W) <= 1e-12) return null;
  return -loadMomentAboutA(beam) / W;
}

/** 分段点：梁两端 + 所有荷载端点（升序、去重）。 */
export function beamBreakpoints(beam: Beam): number[] {
  const pts: number[] = [0, beam.L];
  for (const load of normalizeLoads(beam)) {
    pts.push(load.a);
    if (load.kind === 'udl' || load.kind === 'tri') pts.push(load.b);
  }
  pts.sort((p, q) => p - q);
  const out: number[] = [];
  for (const p of pts) {
    if (out.length === 0 || p - out[out.length - 1] > SAME_X) out.push(p);
  }
  return out;
}

function pointSumAt(loads: Load[], x: number): number {
  let s = 0;
  for (const load of loads) {
    if (load.kind === 'point' && Math.abs(load.a - x) <= SAME_X) s += load.P;
  }
  return s;
}

function momentSumAt(loads: Load[], x: number): number {
  let s = 0;
  for (const load of loads) {
    if (load.kind === 'moment' && Math.abs(load.a - x) <= SAME_X) s += load.M0;
  }
  return s;
}

function qSeg(seg: Seg, x: number): number {
  const span = seg.x1 - seg.x0;
  if (span <= 0) return seg.qa;
  return seg.qa + ((seg.qb - seg.qa) * (x - seg.x0)) / span;
}

/** Simpson 积分 ∫_a^b q dx（a、b 位于同一段内，段内 q 线性）。 */
function integrateQ(seg: Seg, a: number, b: number): number {
  const h = (b - a) / SIMPSON_N;
  if (h === 0) return 0;
  let s = qSeg(seg, a) + qSeg(seg, b);
  for (let i = 1; i < SIMPSON_N; i++) {
    s += (i % 2 === 1 ? 4 : 2) * qSeg(seg, a + i * h);
  }
  return (s * h) / 3;
}

/**
 * 段内剪力。mode='left'：V(x) = base − ∫_{x0}^{x} q；
 * mode='right'：V(x) = base + ∫_{x}^{x1} q。
 */
function vInSeg(seg: Seg, base: number, x: number, mode: 'left' | 'right'): number {
  return mode === 'left' ? base - integrateQ(seg, seg.x0, x) : base + integrateQ(seg, x, seg.x1);
}

/** Simpson 积分 ∫_a^b V dx。 */
function integrateV(seg: Seg, base: number, a: number, b: number, mode: 'left' | 'right'): number {
  const h = (b - a) / SIMPSON_N;
  if (h === 0) return 0;
  let s = vInSeg(seg, base, a, mode) + vInSeg(seg, base, b, mode);
  for (let i = 1; i < SIMPSON_N; i++) {
    s += (i % 2 === 1 ? 4 : 2) * vInSeg(seg, base, a + i * h, mode);
  }
  return (s * h) / 3;
}

function bisect(f: (x: number) => number, a: number, b: number, fa: number): number {
  let lo = a;
  let hi = b;
  let flo = fa;
  for (let i = 0; i < 120; i++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (fm > 0 === flo > 0) {
      lo = mid;
      flo = fm;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

function pushUnique(list: number[], x: number): void {
  for (const v of list) {
    if (Math.abs(v - x) <= SAME_X) return;
  }
  list.push(x);
}

export function solve(beam: Beam): SolverResult {
  const loads = normalizeLoads(beam);
  const xs = beamBreakpoints(beam);
  const n = xs.length - 1;

  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    segs.push({
      x0: xs[i],
      x1: xs[i + 1],
      qa: qOfLoads(loads, xs[i], 'R'),
      qb: qOfLoads(loads, xs[i + 1], 'L'),
    });
  }

  // 支座反力：简支由 ΣFy=0、ΣM_A=0 求 RA、RB；悬臂 RA 等于总竖向荷载。
  const W = totalLoad(beam);
  const mA = loadMomentAboutA(beam);
  const reactions: Reactions =
    beam.type === 'simple' ? { RA: W + mA / beam.L, RB: -mA / beam.L } : { RA: W, MA: -mA };

  const VL = new Array<number>(n + 1);
  const ML = new Array<number>(n + 1);
  const VR = new Array<number>(n + 1);
  const MR = new Array<number>(n + 1);

  if (beam.type === 'simple') {
    // 从左往右累加：M(0)=0，V(0+) 由 RA 与 x=0 处的集中力共同决定。
    VL[0] = reactions.RA;
    ML[0] = 0;
    VR[0] = VL[0] - pointSumAt(loads, xs[0]);
    MR[0] = ML[0] - momentSumAt(loads, xs[0]);
    for (let i = 0; i < n; i++) {
      const seg = segs[i];
      // 先算到段右端的左极限，再在端点处施加集中力与力偶跳变得到右极限。
      const vEnd = VR[i] - integrateQ(seg, seg.x0, seg.x1);
      const mEnd = MR[i] + integrateV(seg, VR[i], seg.x0, seg.x1, 'left');
      VL[i + 1] = vEnd;
      ML[i + 1] = mEnd;
      VR[i + 1] = vEnd - pointSumAt(loads, xs[i + 1]);
      MR[i + 1] = mEnd - momentSumAt(loads, xs[i + 1]);
    }
  } else {
    // 从自由端往左累加：V(L)=M(L)=0，符号最不容易错。
    VR[n] = 0;
    MR[n] = 0;
    VL[n] = VR[n] + pointSumAt(loads, xs[n]);
    ML[n] = MR[n] + momentSumAt(loads, xs[n]);
    for (let i = n; i > 0; i--) {
      const seg = segs[i - 1];
      VR[i - 1] = VL[i] + integrateQ(seg, seg.x0, seg.x1);
      MR[i - 1] = ML[i] - integrateV(seg, VL[i], seg.x0, seg.x1, 'right');
      VL[i - 1] = VR[i - 1] + pointSumAt(loads, xs[i - 1]);
      ML[i - 1] = MR[i - 1] + momentSumAt(loads, xs[i - 1]);
    }
  }

  const simple = beam.type === 'simple';
  const segIndex = (x: number): number => {
    let i = 0;
    while (i < n - 1 && x >= xs[i + 1]) i++;
    return i;
  };

  function sample(x: number): Sample {
    const xc = clamp(x, 0, beam.L);
    if (xc >= beam.L) return { V: VR[n], M: MR[n] };
    const i = segIndex(xc);
    const seg = segs[i];
    if (simple) {
      return {
        V: vInSeg(seg, VR[i], xc, 'left'),
        M: MR[i] + integrateV(seg, VR[i], seg.x0, xc, 'left'),
      };
    }
    return {
      V: vInSeg(seg, VL[i + 1], xc, 'right'),
      M: ML[i + 1] - integrateV(seg, VL[i + 1], xc, seg.x1, 'right'),
    };
  }

  function sampleSide(x: number, side: 'L' | 'R'): Sample {
    const xc = clamp(x, 0, beam.L);
    for (let i = 0; i <= n; i++) {
      if (Math.abs(xs[i] - xc) <= SAME_X) {
        return side === 'L' ? { V: VL[i], M: ML[i] } : { V: VR[i], M: MR[i] };
      }
    }
    return sample(xc);
  }

  // V=0 的截面：在每个 Simpson 子区间内找符号变化并二分求根，不做整段线性插值。
  const zeroShear: number[] = [];
  for (let i = 0; i < n; i++) {
    const seg = segs[i];
    const base = simple ? VR[i] : VL[i + 1];
    const mode = simple ? 'left' : 'right';
    const vAt = (x: number): number => vInSeg(seg, base, x, mode);
    const h = (seg.x1 - seg.x0) / SIMPSON_N;
    let prevX = seg.x0;
    let prevV = vAt(prevX);
    if (Math.abs(prevV) <= ZERO_TOL) pushUnique(zeroShear, prevX);
    for (let k = 1; k <= SIMPSON_N; k++) {
      const x = seg.x0 + k * h;
      const v = vAt(x);
      if (Math.abs(v) <= ZERO_TOL) {
        pushUnique(zeroShear, x);
      } else if (prevV * v < 0) {
        pushUnique(zeroShear, bisect(vAt, prevX, x, prevV));
      }
      prevX = x;
      prevV = v;
    }
  }
  zeroShear.sort((p, q) => p - q);

  // 候选截面：梁两端 + V=0 的截面 + 力偶两侧。
  const candidateXs: number[] = [0, beam.L];
  for (const z of zeroShear) pushUnique(candidateXs, z);
  for (const load of loads) {
    if (load.kind === 'moment') pushUnique(candidateXs, load.a);
  }
  candidateXs.sort((p, q) => p - q);

  // 极值评估截面：候选截面 + 全部分段点（力偶处取两侧）。
  const sections: Section[] = [];
  for (let i = 0; i <= n; i++) {
    sections.push({ x: xs[i], side: 'R', V: VR[i], M: MR[i] });
    if (Math.abs(momentSumAt(loads, xs[i])) > 0) {
      sections.push({ x: xs[i], side: 'L', V: VL[i], M: ML[i] });
    }
  }
  for (const z of zeroShear) {
    sections.push({ x: z, side: 'R', ...sample(z) });
  }

  let best: Section = sections[0];
  for (const s of sections) {
    if (Math.abs(s.M) > Math.abs(best.M)) best = s;
  }

  // 相邻候选之间用三分法找段内极值（安全网：只允许严格刷新最大值）。
  for (let i = 0; i < n; i++) {
    const seg = segs[i];
    const absAt = (x: number): number => Math.abs(sample(x).M);
    let lo = seg.x0;
    let hi = seg.x1;
    for (let k = 0; k < 80; k++) {
      const m1 = lo + (hi - lo) / 3;
      const m2 = hi - (hi - lo) / 3;
      if (absAt(m1) < absAt(m2)) lo = m1;
      else hi = m2;
    }
    const x = (lo + hi) / 2;
    if (x <= seg.x0 + SAME_X || x >= seg.x1 - SAME_X) continue;
    const s = sample(x);
    if (Math.abs(s.M) > Math.abs(best.M)) {
      best = { x, side: 'R', V: s.V, M: s.M };
    }
  }

  let second = 0;
  let hasSecond = false;
  for (const s of sections) {
    if (s === best) continue;
    const abs = Math.abs(s.M);
    if (!hasSecond || abs > second) {
      second = abs;
      hasSecond = true;
    }
  }
  const bestAbs = Math.abs(best.M);
  const tied = hasSecond && bestAbs > 0 && (bestAbs - second) / bestAbs < TIED_RATIO;

  const maxAbsM: MaxAbsM = {
    x: best.x,
    value: bestAbs,
    signed: best.M,
    tied,
    candidates: candidateXs,
  };

  return { reactions, sample, sampleSide, maxAbsM, zeroShear };
}
