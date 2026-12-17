import { describe, expect, it } from 'vitest';
import { checkCode, generateCode, type CodeState } from './codes';

const start: CodeState = { customerCode: '4827', codeAttempts: 0, codeLocked: false };

describe('customer code', () => {
  it('accepts the right code', () => {
    expect(checkCode(start, '4827').outcome).toEqual({ result: 'correct' });
  });

  it('counts down wrong tries and locks on the third (S14)', () => {
    let s = start;
    const r1 = checkCode(s, '0000');
    expect(r1.outcome).toEqual({ result: 'wrong', attemptsLeft: 2 });
    s = { ...s, ...r1.next };
    const r2 = checkCode(s, '1111');
    expect(r2.outcome).toEqual({ result: 'wrong', attemptsLeft: 1 });
    s = { ...s, ...r2.next };
    const r3 = checkCode(s, '2222');
    expect(r3.outcome).toEqual({ result: 'locked' });
    expect(r3.next).toEqual({ codeAttempts: 3, codeLocked: true });
    s = { ...s, ...r3.next };
    // Once locked, even the right code is refused.
    expect(checkCode(s, '4827').outcome).toEqual({ result: 'locked' });
  });

  it('generates 4-digit codes', () => {
    for (let i = 0; i < 50; i += 1) expect(generateCode()).toMatch(/^\d{4}$/);
    expect(generateCode(() => 0.99)).toBe('9999');
  });
});
