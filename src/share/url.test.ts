import { describe, expect, it } from 'vitest';
import { PRESETS } from '../data/presets';
import type { Beam } from '../types';
import { decodeShare, encodeShare } from './url';

const isValid = (id: string): boolean => PRESETS.some((p) => p.id === id);
const presetBeam = (id: string): Beam => PRESETS.find((p) => p.id === id)!.beam;

describe('URL 分享', () => {
  it('往返 3 例（带梁参数）', () => {
    const cases = [
      { presetId: 'ss-point', question: 'Q1' as const, locked: true },
      { presetId: 'cant-udl', question: 'Q2' as const, locked: true },
      { presetId: 'ss-moment', question: 'Q1' as const, locked: false },
    ];
    for (const c of cases) {
      const beam = presetBeam(c.presetId);
      const hash = encodeShare({ ...c, beam });
      expect(hash).not.toMatch(/answer|x\*|M=/);
      const back = decodeShare(hash, isValid);
      expect(back.presetId).toBe(c.presetId);
      expect(back.question).toBe(c.question);
      expect(back.locked).toBe(c.locked);
      expect(back.fallback).toBe(false);
      expect(back.beam).toEqual({ ...beam, loads: [beam.loads[0]] });
    }
  });

  it('编码格式为 #p=&q=&locked=&bt=&bL=&bk=…', () => {
    expect(
      encodeShare({ presetId: 'ss-udl', question: 'Q2', locked: true, beam: presetBeam('ss-udl') }),
    ).toBe('#p=ss-udl&q=Q2&locked=1&bt=simple&bL=6&bk=udl&bq=10&ba=0&bb=6');
  });

  it('拖过的梁能带回来', () => {
    const moved: Beam = {
      id: 'ss-point',
      type: 'simple',
      L: 6,
      loads: [{ kind: 'point', P: 20, a: 4.2 }],
    };
    const back = decodeShare(
      encodeShare({ presetId: 'ss-point', question: 'Q1', locked: true, beam: moved }),
      isValid,
    );
    expect(back.beam).toEqual(moved);
  });

  it('不带梁参数时 beam 为 null', () => {
    const back = decodeShare('#p=ss-udl&q=Q1&locked=1', isValid);
    expect(back.beam).toBeNull();
    expect(back.fallback).toBe(false);
  });

  it('非法 presetId 回退到 ss-point 并标记 fallback', () => {
    const back = decodeShare('#p=not-a-preset&q=Q1&locked=1&bt=simple&bL=6&bk=point', isValid);
    expect(back.presetId).toBe('ss-point');
    expect(back.fallback).toBe(true);
    expect(back.locked).toBe(true);
    expect(back.beam).toBeNull();
  });

  it('空 hash 回退到 ss-point', () => {
    const back = decodeShare('', isValid);
    expect(back.presetId).toBe('ss-point');
    expect(back.fallback).toBe(true);
    expect(back.locked).toBe(false);
    expect(back.beam).toBeNull();
  });
});
