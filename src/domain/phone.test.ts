import { describe, expect, it } from 'vitest';
import { formatPhone, isValidPhone, normalizePhone } from './phone';

describe('phone check', () => {
  it.each(['07000000001', '08000000001', '08100000001', '09000000001', '09100000001'])(
    'accepts 11-digit numbers starting with an allowed prefix: %s',
    (n) => expect(normalizePhone(n)).toBe(n),
  );

  it('ignores spaces and dashes', () => {
    expect(normalizePhone('0800 000 0001')).toBe('08000000001');
    expect(normalizePhone('0800-000-0001')).toBe('08000000001');
    expect(normalizePhone(' 0800 - 000 0001 ')).toBe('08000000001');
  });

  it('accepts the +234 form and returns the local form', () => {
    expect(normalizePhone('+2348000000001')).toBe('08000000001');
    expect(normalizePhone('+234 800 000 0001')).toBe('08000000001');
    expect(normalizePhone('+234-901-000-0001')).toBe('09010000001');
  });

  it.each([
    ['', 'empty'],
    ['0800000000', '10 digits'],
    ['080000000012', '12 digits'],
    ['06000000001', 'wrong prefix 060'],
    ['08200000001', 'wrong prefix 082'],
    ['2348000000001', '234 without +'],
    ['+23408000000001', '+234 with a leading 0'],
    ['0800 000 000a', 'letters'],
    ['(0800) 000 0001', 'brackets are not ignored'],
  ])('rejects %s (%s)', (n) => {
    expect(normalizePhone(n)).toBeNull();
    expect(isValidPhone(n)).toBe(false);
  });

  it('formats for display', () => {
    expect(formatPhone('08000000001')).toBe('0800 000 0001');
  });
});
