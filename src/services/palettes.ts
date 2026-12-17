export type PaletteId = 'ios-blue' | 'apple-fitness' | 'titanium';

export interface PaletteDefinition {
  id: PaletteId;
  name: string;
  tagline: string;
  bgDark: string;
  cardDark: string;
  lineDark: string;
  accentDark: string;
  accentLight: string;
  successDark: string;
  successLight: string;
  swatches: [string, string, string];
}

export const PALETTES: PaletteDefinition[] = [
  {
    id: 'ios-blue',
    name: 'iOS Natif',
    tagline: 'Rappels · Santé · Réglages',
    bgDark: '#000000',
    cardDark: '#1C1C1E',
    lineDark: '#38383A',
    accentDark: '#0A84FF',
    accentLight: '#007AFF',
    successDark: '#30D158',
    successLight: '#34C759',
    swatches: ['#000000', '#0A84FF', '#30D158'],
  },
  {
    id: 'apple-fitness',
    name: 'Apple Fitness',
    tagline: 'Forme · Apple Watch',
    bgDark: '#000000',
    cardDark: '#1C1C1E',
    lineDark: '#38383A',
    accentDark: '#A6FF00',
    accentLight: '#3EA800',
    successDark: '#A6FF00',
    successLight: '#34C759',
    swatches: ['#000000', '#A6FF00', '#FA114F'],
  },
  {
    id: 'titanium',
    name: '15 Pro Titanium',
    tagline: 'Titane naturel · OLED',
    bgDark: '#000000',
    cardDark: '#1C1C1E',
    lineDark: '#38383A',
    accentDark: '#D4CFC7',
    accentLight: '#484642',
    successDark: '#30D158',
    successLight: '#34C759',
    swatches: ['#000000', '#D4CFC7', '#FF9F0A'],
  },
];

export function getPaletteById(id: string | null | undefined): PaletteDefinition {
  if (id === 'oled') {
    return PALETTES.find((p) => p.id === 'titanium') ?? PALETTES[0];
  }
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}
