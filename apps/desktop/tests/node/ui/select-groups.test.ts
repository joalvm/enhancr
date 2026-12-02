import { describe, expect, it } from 'vitest';
import { groupsOf } from '../../../src/renderer/src/components/ui/lib/select-groups';

const A = { value: 'a', label: 'A' };
const B = { value: 'b', label: 'B' };

describe('splitting a menu where its titles are', () => {
  it('keeps the choices before a title on their own', () => {
    expect(groupsOf([A, { heading: 'Others' }, B])).toEqual([
      { options: [A] },
      { heading: 'Others', options: [B] },
    ]);
  });

  it('leaves a menu without titles as it is', () => {
    expect(groupsOf([A, B])).toEqual([{ options: [A, B] }]);
    expect(groupsOf([])).toEqual([]);
  });
});
