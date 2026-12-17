import { useCallback, useEffect, useState } from 'react';
import {
  getPalette,
  getTheme,
  savePalette,
  saveTheme,
  type ThemeMode,
} from '../services/config';
import { getPaletteById, type PaletteId } from '../services/palettes';

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => getTheme());
  const [palette, setPaletteState] = useState<PaletteId>(() => getPalette());

  const paletteDef = getPaletteById(palette);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.dataset.palette = palette;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? paletteDef.bgDark : '#F2F2F7');
    }
    saveTheme(theme);
    savePalette(palette);
  }, [theme, palette, paletteDef.bgDark]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setPalette = useCallback((next: PaletteId) => {
    setPaletteState(next);
  }, []);

  return { theme, setTheme, toggleTheme, palette, setPalette, paletteDef };
}
