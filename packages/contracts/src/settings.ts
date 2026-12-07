import { z } from 'zod';

export const themeIdSchema = z.enum(['dark', 'light', 'dark-contrast', 'light-contrast']);
export type ThemeId = z.infer<typeof themeIdSchema>;

export const dayThemeSchema = z.enum(['light', 'light-contrast']);
export type DayTheme = z.infer<typeof dayThemeSchema>;

export const nightThemeSchema = z.enum(['dark', 'dark-contrast']);
export type NightTheme = z.infer<typeof nightThemeSchema>;

export const themeModeSchema = z.enum(['system', 'manual']);
export type ThemeMode = z.infer<typeof themeModeSchema>;

export const densitySchema = z.enum(['comfortable', 'compact']);
export type Density = z.infer<typeof densitySchema>;

export const languageSchema = z.enum(['system', 'en', 'es']);
export type LanguagePreference = z.infer<typeof languageSchema>;

export const appearanceSettingsSchema = z.object({
  /** Follow OS light/dark schedule (`system`) or pin one theme (`manual`). */
  themeMode: themeModeSchema.default('manual'),
  /** Theme used when `themeMode` is `manual`. */
  theme: themeIdSchema.default('dark'),
  /** Light theme chosen when `themeMode` is `system` and OS is light. */
  dayTheme: dayThemeSchema.default('light'),
  /** Dark theme chosen when `themeMode` is `system` and OS is dark. */
  nightTheme: nightThemeSchema.default('dark'),
  /** Control height and spacing rhythm. */
  density: densitySchema.default('comfortable'),
  /** Interface language; `system` follows the OS locale with English fallback. */
  language: languageSchema.default('system'),
});
export type AppearanceSettings = z.infer<typeof appearanceSettingsSchema>;

/**
 * User preferences. Only settings that change behaviour live here: a switch
 * that nothing reads is a lie in the UI.
 */
export const appSettingsSchema = z.object({
  appearance: appearanceSettingsSchema.prefault({}),
  hardware: z
    .object({
      /** Concurrent inference streams a new step starts with. */
      numStreams: z.number().int().min(1).max(16).default(4),
    })
    .prefault({}),
  paths: z
    .object({
      /** Runtime root (bin/, plugins/, models/, engines/) — the backend's ENHANCR_HOME. Empty → the bundled one. */
      home: z.string().nullish(),
      /** Interpreter that runs the backend package. Empty → the bundled one. */
      pythonEnv: z.string().nullish(),
      /** Where finished renders land. Empty → the app's output folder in Documents. */
      outputDir: z.string().nullish(),
      /** Where projects live, each in its own folder. Empty → the app's projects folder in Documents. */
      projectsDir: z.string().nullish(),
    })
    .prefault({}),
  processing: z
    .object({
      /** New upscale steps start with tiling on. */
      tilingByDefault: z.boolean().default(false),
      /** New interpolation steps start with scene detection on. */
      sceneDetectionByDefault: z.boolean().default(true),
    })
    .prefault({}),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;

export const defaultAppSettings: AppSettings = appSettingsSchema.parse({});
