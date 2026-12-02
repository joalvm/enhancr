import fs from 'node:fs';
import path from 'node:path';
import { type AppSettings, appSettingsSchema, defaultAppSettings } from '@contracts';

/** Where finished renders land — inside the app's own folder in Documents. */
export function defaultOutputDir(documents: string): string {
  return path.join(documents, 'enhancr', 'outputs');
}

/**
 * Settings persistence. Interface: get() / set(partial).
 * Deep module: validation, defaults, atomic writes and migration live here.
 */
export class SettingsStore {
  private readonly file: string;
  private cache: AppSettings;

  constructor(userDataDir: string) {
    this.file = path.join(userDataDir, 'settings.json');
    this.cache = this.load();
  }

  get(): AppSettings {
    return this.cache;
  }

  set(partial: AppSettings): AppSettings {
    const parsed = appSettingsSchema.safeParse(partial);
    if (!parsed.success) {
      throw new Error(`Invalid settings: ${parsed.error.message}`);
    }
    this.cache = parsed.data;
    this.persist();
    return this.cache;
  }

  private load(): AppSettings {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf-8')) as unknown;
      const parsed = appSettingsSchema.safeParse(raw);
      if (!parsed.success) {
        console.error('[settings] parse failed:', parsed.error.message);
        return defaultAppSettings;
      }
      return parsed.data;
    } catch (error) {
      console.error(
        '[settings] unreadable, using defaults:',
        error instanceof Error ? error.message : error,
      );
      return defaultAppSettings;
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    // Write to a sibling temp file then rename — a crash mid-write can never
    // leave a half-JSON settings file behind.
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.cache, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
