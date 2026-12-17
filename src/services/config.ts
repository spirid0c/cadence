import type { PaletteId } from './palettes';

const KEY_API_URL = 'cadence_api_url';
const KEY_API_TOKEN = 'cadence_api_token';
const KEY_THEME = 'cadence_theme';
const KEY_PALETTE = 'cadence_palette_v2';
const KEY_REST_PREFS = 'cadence_rest_prefs';
const KEY_ACTIVE_WORKOUT = 'cadence_active_workout_id';
const KEY_LAST_SYNC = 'cadence_last_sync_at';

export interface ApiConfig {
  url: string;
  token: string;
  source: 'local' | 'env' | 'none';
}

export function getApiConfig(): ApiConfig {
  const localUrl = (localStorage.getItem(KEY_API_URL) ?? '').trim();
  const localToken = (localStorage.getItem(KEY_API_TOKEN) ?? '').trim();
  const envUrl = (import.meta.env.VITE_API_URL ?? '').trim();
  const envToken = (import.meta.env.VITE_API_TOKEN ?? '').trim();

  if (localUrl) {
    return {
      url: localUrl,
      token: localToken || envToken,
      source: 'local',
    };
  }
  if (envUrl) {
    return {
      url: envUrl,
      token: localToken || envToken,
      source: 'env',
    };
  }
  return {
    url: '',
    token: localToken || envToken,
    source: 'none',
  };
}

export function isEnvConfigured(): boolean {
  return Boolean((import.meta.env.VITE_API_URL ?? '').trim());
}

export function hasLocalOverride(): boolean {
  return Boolean(
    (localStorage.getItem(KEY_API_URL) ?? '').trim() ||
      (localStorage.getItem(KEY_API_TOKEN) ?? '').trim()
  );
}

export function saveApiConfig(url: string, token: string): void {
  const cleanUrl = url.trim();
  const cleanToken = token.trim();
  if (cleanUrl) {
    localStorage.setItem(KEY_API_URL, cleanUrl);
  } else {
    localStorage.removeItem(KEY_API_URL);
  }
  if (cleanToken) {
    localStorage.setItem(KEY_API_TOKEN, cleanToken);
  } else {
    localStorage.removeItem(KEY_API_TOKEN);
  }
}

export function clearApiOverrides(): void {
  localStorage.removeItem(KEY_API_URL);
  localStorage.removeItem(KEY_API_TOKEN);
}

export type ThemeMode = 'dark' | 'light';

export function getTheme(): ThemeMode {
  const raw = localStorage.getItem(KEY_THEME);
  return raw === 'light' ? 'light' : 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  localStorage.setItem(KEY_THEME, theme);
}

const VALID_PALETTES: PaletteId[] = ['ios-blue', 'apple-fitness', 'titanium'];

export function getPalette(): PaletteId {
  const raw = localStorage.getItem(KEY_PALETTE) as PaletteId | null;
  return raw && VALID_PALETTES.includes(raw) ? raw : 'ios-blue';
}

export function savePalette(palette: PaletteId): void {
  localStorage.setItem(KEY_PALETTE, palette);
}

export interface RestPrefs {
  defaultSeconds: number;
  autoStart: boolean;
}

const DEFAULT_REST_PREFS: RestPrefs = {
  defaultSeconds: 120,
  autoStart: true,
};

export function getRestPrefs(): RestPrefs {
  try {
    const raw = localStorage.getItem(KEY_REST_PREFS);
    if (!raw) return DEFAULT_REST_PREFS;
    const parsed = JSON.parse(raw) as Partial<RestPrefs>;
    return {
      defaultSeconds:
        typeof parsed.defaultSeconds === 'number' && parsed.defaultSeconds > 0
          ? parsed.defaultSeconds
          : DEFAULT_REST_PREFS.defaultSeconds,
      autoStart:
        typeof parsed.autoStart === 'boolean'
          ? parsed.autoStart
          : DEFAULT_REST_PREFS.autoStart,
    };
  } catch {
    return DEFAULT_REST_PREFS;
  }
}

export function saveRestPrefs(prefs: RestPrefs): void {
  localStorage.setItem(KEY_REST_PREFS, JSON.stringify(prefs));
}

export function getActiveWorkoutId(): string | null {
  return localStorage.getItem(KEY_ACTIVE_WORKOUT);
}

export function setActiveWorkoutId(id: string | null): void {
  if (id) {
    localStorage.setItem(KEY_ACTIVE_WORKOUT, id);
  } else {
    localStorage.removeItem(KEY_ACTIVE_WORKOUT);
  }
}

export function getLastSyncAt(): string | null {
  return localStorage.getItem(KEY_LAST_SYNC);
}

export function setLastSyncAt(iso: string | null): void {
  if (iso) {
    localStorage.setItem(KEY_LAST_SYNC, iso);
  } else {
    localStorage.removeItem(KEY_LAST_SYNC);
  }
}
