import { z } from 'zod';

export const numberInput = z.string().transform(Number).pipe(z.number());
export const countInput = numberInput.pipe(z.number().int());
export const manualStageInput = z.enum(['transcript', 'translation']);
export const issueLevelInput = z.enum(['fatal', 'error', 'warning']);

export function requireOption<T extends string | number>(value: T | undefined, name: string): T {
  if (value === undefined) {
    throw new Error(`${name} is required.`);
  }
  return value;
}
