/** One choice of a menu: its value as text, its name, and — where it helps choosing — what it is for. */
export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  /** The model or setting behind the choice, shown small beside its name. */
  tag?: string;
  hint?: string;
  /** Shown but not choosable — the reason belongs in `hint`. */
  disabled?: boolean;
};

/** A title that splits a menu's choices, so a short list of the best stands apart from the rest. */
type SelectHeading = { heading: string };

export type SelectEntry = SelectOption | SelectHeading;

/** The choices under one title; the first group has none. */
export type SelectGroup = { heading?: string; options: SelectOption[] };

function isHeading(entry: SelectEntry): entry is SelectHeading {
  return 'heading' in entry;
}

/** Splits a menu's entries where its titles are, so each can be named for what follows. */
export function groupsOf(entries: readonly SelectEntry[]): SelectGroup[] {
  const groups: SelectGroup[] = [];

  for (const entry of entries) {
    const last = groups.at(-1);

    if (isHeading(entry)) {
      groups.push({ heading: entry.heading, options: [] });
    } else if (last === undefined) {
      groups.push({ options: [entry] });
    } else {
      last.options.push(entry);
    }
  }

  return groups;
}
