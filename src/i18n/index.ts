import { LGAS, PROHIBITED_ITEMS, type LgaId } from '../config/pilot';
import type { ItemChoice } from '../domain/types';
import { en } from './en';

/** The active language. Only English for now. */
export const t = en;

export function lgaLabel(id: LgaId): string {
  return LGAS.find((l) => l.id === id)?.name ?? t.lga.notSure;
}

export function isProhibited(choice: string): choice is (typeof PROHIBITED_ITEMS)[number] {
  return (PROHIBITED_ITEMS as readonly string[]).includes(choice);
}

export function itemLabel(choice: ItemChoice): string {
  return isProhibited(choice) ? t.prohibited[choice] : t.items[choice];
}

/** "food and drinks, medicines, cash, fuel or gas, weapons or anything illegal" */
export function prohibitedSentence(): string {
  const names = PROHIBITED_ITEMS.map((id) => t.prohibited[id].toLowerCase());
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('');
}
