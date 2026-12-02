/** Joins class groups into one class string; a group is one line of intent. */
export function cn(...groups: Array<string | false | null | undefined>): string {
  return groups.filter(Boolean).join(' ');
}
