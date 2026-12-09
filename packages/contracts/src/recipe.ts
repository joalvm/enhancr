import type { z } from 'zod';
import { jobStepSchema } from './job.js';

/** A step as it may have been saved: with its defaults still left out. */
type Given = z.input<typeof jobStepSchema>;

/**
 * The steps as what they do, spelled one way: each as the schema reads it — defaults filled in —
 * without the id it happens to carry, and with its fields always in the same order.
 */
export function canonicalSteps(steps: readonly Given[]): string {
  return JSON.stringify(steps.map((step) => withoutId(jobStepSchema.parse(step))));
}

/**
 * A chain's fingerprint: the same steps always give the same name, and a chain that differs in
 * any setting gives another — so material made by one recipe never stands in for another's.
 */
export async function recipeId(steps: readonly Given[]): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalSteps(steps));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, RECIPE_DIGITS);
}

/** How many hex digits name a recipe: 64 bits tell apart every chain one person will ever make. */
const RECIPE_DIGITS = 16;

/** The step without the id it happens to carry; a parsed step's fields come out in the schema's order, so none is sorted here. */
function withoutId(step: object): Record<string, unknown> {
  const fields: Record<string, unknown> = { ...step };
  delete fields.id;

  return fields;
}
