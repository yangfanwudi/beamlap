import type { Beam, Load } from '../types';
import { clampX } from './drag';

export type NumericKey = 'P' | 'a' | 'q' | 'M0';

export interface NumericFieldSpec {
  key: NumericKey;
  label: string;
  unit: string;
  value: number;
}

/** 数值面板字段：按当前梁的第一个荷载给出 P / q / M0 与位置 a。 */
export function numericFields(beam: Beam): NumericFieldSpec[] {
  const load = beam.loads[0];
  if (!load) return [];
  const out: NumericFieldSpec[] = [];
  if (load.kind === 'point') out.push({ key: 'P', label: 'P', unit: 'kN', value: load.P });
  else if (load.kind === 'udl') out.push({ key: 'q', label: 'q', unit: 'kN/m', value: load.q });
  else if (load.kind === 'tri') out.push({ key: 'q', label: 'q0', unit: 'kN/m', value: load.q0 });
  else out.push({ key: 'M0', label: 'M0', unit: 'kN·m', value: load.M0 });
  out.push({ key: 'a', label: 'a', unit: 'm', value: load.a });
  return out;
}

/** 解析输入框文本；非法输入回退到原值。 */
export function parseNumber(raw: string, fallback: number): number {
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

/** 数值输入改写第一个荷载的某个参数；非法输入原样返回。 */
export function setNumeric(beam: Beam, key: NumericKey, value: number): Beam {
  if (!Number.isFinite(value)) return beam;
  const a = clampX(value, beam.L);
  const loads = beam.loads.map((l): Load => {
    if (key === 'a') {
      if (l.kind === 'point') return { kind: 'point', P: l.P, a };
      if (l.kind === 'moment') return { kind: 'moment', M0: l.M0, a };
      if (l.kind === 'udl') return { kind: 'udl', q: l.q, a, b: l.b };
      return { kind: 'tri', q0: l.q0, a, b: l.b, zeroAt: l.zeroAt };
    }
    if (l.kind === 'point' && key === 'P') return { kind: 'point', P: value, a: l.a };
    if (l.kind === 'udl' && key === 'q') return { kind: 'udl', q: value, a: l.a, b: l.b };
    if (l.kind === 'tri' && key === 'q') {
      return { kind: 'tri', q0: value, a: l.a, b: l.b, zeroAt: l.zeroAt };
    }
    if (l.kind === 'moment' && key === 'M0') return { kind: 'moment', M0: value, a: l.a };
    return l;
  });
  return { ...beam, loads };
}
