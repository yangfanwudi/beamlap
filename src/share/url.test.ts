import { describe, expect, it } from 'vitest';
import { PRESETS } from '../data/presets';
import { decodeShare, encodeShare } from './url';

const isValid = (id: string): boolean => PRESETS.some((p) => p.id === id);

describe('URL 分享', () => {
  it('往返 3 例', () => {
    const cases = [
      { presetId: 'ss-point', question: 'Q1' as const, locked: true },
      { presetId: 'cant-udl', question: 'Q2' as const, locked: true },
      { presetId: 'ss-moment', question: 'Q1' as const, locked: false },
    ];
    for (const c of cases) {
      const hash = encodeShare(c);
      expect(hash).not.toMatch(/answer|x\*|M=/);
      const back = decodeShare(hash, isValid);
      expect(back.presetId).toBe(c.presetId);
      expect(back.question).toBe(c.question);
      expect(back.locked).toBe(c.locked);
      expect(back.fallback).toBe(false);
    }
  });

  it('编码格式为 #p=&q=&locked=', () => {
    expect(encodeShare({ presetId: 'ss-udl', question: 'Q2', locked: true })).toBe(
      '#p=ss-udl&q=Q2&locked=1',
    );
  });

  it('非法 presetId 回退到 ss-point 并标记 fallback', () => {
    const back = decodeShare('#p=not-a-preset&q=Q1&locked=1', isValid);
    expect(back.presetId).toBe('ss-point');
    expect(back.fallback).toBe(true);
    expect(back.locked).toBe(true);
  });

  it('空 hash 回退到 ss-point', () => {
    const back = decodeShare('', isValid);
    expect(back.presetId).toBe('ss-point');
    expect(back.fallback).toBe(true);
    expect(back.locked).toBe(false);
  });
});
