/** 梁型：简支（两端支承）与悬臂（x=0 固定、x=L 自由）。 */
export type BeamType = 'simple' | 'cantilever';

/**
 * 荷载。约定见 README「符号约定」：
 * - 荷载向下为正；力偶逆时针为正。
 * - 长度单位 m，力单位 kN，力偶单位 kN·m。
 */
export type Load =
  | { kind: 'point'; P: number; a: number }
  | { kind: 'udl'; q: number; a: number; b: number }
  | { kind: 'moment'; M0: number; a: number }
  | { kind: 'tri'; q0: number; a: number; b: number; zeroAt: 'a' | 'b' };

export interface Beam {
  id: string;
  type: BeamType;
  L: number;
  loads: Load[];
}

export interface Sample {
  V: number;
  M: number;
}

export interface Reactions {
  RA: number;
  RB?: number;
  MA?: number;
}

export interface MaxAbsM {
  /** |M| 取到最大值的截面位置。 */
  x: number;
  /** |M| 的最大值。 */
  value: number;
  /** 该截面处 M 的带符号值（M>0 = 下侧受拉）。 */
  signed: number;
  /** 第二候选与最大值相差 <5% 时为 true，此时不出题。 */
  tied: boolean;
  /** 候选截面位置（梁两端 + V=0 的截面 + 力偶两侧）。 */
  candidates: number[];
}

export interface SolverResult {
  reactions: Reactions;
  /** 取右极限：x 落在跳变点时返回跳变后的值。 */
  sample(x: number): Sample;
  /** 取指定侧极限；x 不在跳变点时两侧相同。 */
  sampleSide(x: number, side: 'L' | 'R'): Sample;
  maxAbsM: MaxAbsM;
  zeroShear: number[];
}
