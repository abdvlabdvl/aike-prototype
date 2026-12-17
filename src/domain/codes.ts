import { CODE_LENGTH, MAX_CODE_ATTEMPTS } from '../config/pilot';

export type CodeResult =
  | { result: 'correct' }
  | { result: 'wrong'; attemptsLeft: number }
  | { result: 'locked' };

export interface CodeState {
  customerCode: string;
  codeAttempts: number;
  codeLocked: boolean;
}

/**
 * Checks an entered customer code. Pure: returns the result and the new
 * attempt state. After MAX_CODE_ATTEMPTS wrong entries, entry locks and even
 * the right code is refused until an operator unlocks it.
 */
export function checkCode(
  state: CodeState,
  entered: string,
  maxAttempts: number = MAX_CODE_ATTEMPTS,
): { outcome: CodeResult; next: Pick<CodeState, 'codeAttempts' | 'codeLocked'> } {
  if (state.codeLocked) {
    return { outcome: { result: 'locked' }, next: { codeAttempts: state.codeAttempts, codeLocked: true } };
  }
  const clean = entered.replace(/\s/g, '');
  if (clean === state.customerCode) {
    return { outcome: { result: 'correct' }, next: { codeAttempts: state.codeAttempts, codeLocked: false } };
  }
  const attempts = state.codeAttempts + 1;
  if (attempts >= maxAttempts) {
    return { outcome: { result: 'locked' }, next: { codeAttempts: attempts, codeLocked: true } };
  }
  return {
    outcome: { result: 'wrong', attemptsLeft: maxAttempts - attempts },
    next: { codeAttempts: attempts, codeLocked: false },
  };
}

export function isWellFormedCode(entered: string): boolean {
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(entered.replace(/\s/g, ''));
}

/** Random customer code, e.g. "4827". */
export function generateCode(random: () => number = secureRandom): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += Math.floor(random() * 10).toString();
  return code;
}

function secureRandom(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return (buf[0] ?? 0) / 2 ** 32;
}
