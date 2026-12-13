import type { PixelAccentTheme } from '../types';

export interface ThemeToneTokens {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  surface: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceGlass: string;
  outline: string;
  ink: string;
  muted: string;
  heroGradient: string;
  ambientGlow: string;
  buttonGradient: string;
}

export interface PixelPaletteTokens {
  id: PixelAccentTheme;
  label: string;
  swatch: string;
  secondarySwatch: string;
  light: ThemeToneTokens;
  dark: ThemeToneTokens;
}

export const PIXEL_PALETTES: Record<PixelAccentTheme, PixelPaletteTokens> = {
  pixel_blue: {
    id: 'pixel_blue',
    label: 'Charcoal Indigo',
    swatch: '#6366F1',
    secondarySwatch: '#22D3EE',
    light: {
      primary: '#4338CA',
      onPrimary: '#FFFFFF',
      primaryContainer: '#E0E7FF',
      onPrimaryContainer: '#1E1B4B',
      secondary: '#0E7490',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#CFFAFE',
      onSecondaryContainer: '#083344',
      surface: '#F4F6FA',
      surfaceContainer: '#FFFFFF',
      surfaceContainerHigh: '#E9EDF5',
      surfaceGlass: '#FFFFFF',
      outline: '#CBD5E1',
      ink: '#0F172A',
      muted: '#475569',
      heroGradient:
        'radial-gradient(110% 105% at 88% 10%, rgba(14, 116, 144, 0.12) 0%, rgba(67, 56, 202, 0.11) 46%, #FFFFFF 100%), linear-gradient(135deg, #F8FAFC 0%, #EEF2F8 100%)',
      ambientGlow:
        'radial-gradient(58% 42% at 85% 0%, rgba(14, 116, 144, 0.06), transparent 72%), radial-gradient(48% 38% at 18% 10%, rgba(67, 56, 202, 0.06), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #4338CA 0%, #0E7490 100%)',
    },
    dark: {
      primary: '#818CF8',
      onPrimary: '#0B1024',
      primaryContainer: '#1E2544',
      onPrimaryContainer: '#E0E7FF',
      secondary: '#22D3EE',
      onSecondary: '#062129',
      secondaryContainer: '#132C36',
      onSecondaryContainer: '#CFFAFE',
      surface: '#0D1015',
      surfaceContainer: '#141821',
      surfaceContainerHigh: '#1C222E',
      surfaceGlass: '#141821',
      outline: '#2B3444',
      ink: '#F1F5F9',
      muted: '#94A3B8',
      heroGradient:
        'radial-gradient(110% 105% at 86% 14%, rgba(34, 211, 238, 0.14) 0%, rgba(99, 102, 241, 0.18) 44%, #0D1015 100%), linear-gradient(145deg, #131823 0%, #0D1015 100%)',
      ambientGlow:
        'radial-gradient(60% 42% at 84% 0%, rgba(34, 211, 238, 0.08), transparent 72%), radial-gradient(48% 38% at 16% 10%, rgba(99, 102, 241, 0.10), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #4F46E5 0%, #0891B2 100%)',
    },
  },
  sage: {
    id: 'sage',
    label: 'Meadow Sage',
    swatch: '#2E7255',
    secondarySwatch: '#B46A7A',
    light: {
      primary: '#256B4E',
      onPrimary: '#FFFFFF',
      primaryContainer: '#D7F1E2',
      onPrimaryContainer: '#0D3825',
      secondary: '#A65D72',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#F8EAEF',
      onSecondaryContainer: '#692539',
      surface: '#F4F8F6',
      surfaceContainer: '#FFFFFF',
      surfaceContainerHigh: '#E8F0EC',
      surfaceGlass: 'rgba(255, 255, 255, 0.80)',
      outline: '#D3E0D9',
      ink: '#13201A',
      muted: '#4C6157',
      heroGradient:
        'radial-gradient(120% 110% at 90% 10%, rgba(166, 93, 114, 0.22) 0%, rgba(57, 133, 98, 0.22) 48%, rgba(255, 255, 255, 0.94) 100%), linear-gradient(135deg, #F5FBF8 0%, #EAF5EF 100%)',
      ambientGlow:
        'radial-gradient(60% 45% at 85% 0%, rgba(166, 93, 114, 0.08), transparent 70%), radial-gradient(50% 40% at 15% 15%, rgba(46, 114, 85, 0.10), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #256B4E 0%, #4E7878 100%)',
    },
    dark: {
      primary: '#9ADBB8',
      onPrimary: '#0B3521',
      primaryContainer: '#1A4532',
      onPrimaryContainer: '#D4F5E2',
      secondary: '#E298AE',
      onSecondary: '#3E1422',
      secondaryContainer: '#3D232E',
      onSecondaryContainer: '#FADEE7',
      surface: '#0F1512',
      surfaceContainer: '#171F1B',
      surfaceContainerHigh: '#212B26',
      surfaceGlass: 'rgba(23, 31, 27, 0.76)',
      outline: '#2F3D36',
      ink: '#EEF7F2',
      muted: '#A3BCB0',
      heroGradient:
        'radial-gradient(110% 115% at 88% 15%, rgba(180, 106, 122, 0.36) 0%, rgba(44, 102, 77, 0.48) 45%, rgba(17, 25, 21, 0.96) 100%), linear-gradient(145deg, #192821 0%, #121A16 100%)',
      ambientGlow:
        'radial-gradient(65% 45% at 88% 4%, rgba(180, 106, 122, 0.12), transparent 72%), radial-gradient(50% 40% at 12% 10%, rgba(154, 219, 184, 0.10), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #2B7053 0%, #4E6F78 100%)',
    },
  },
  clay: {
    id: 'clay',
    label: 'Warm Terracotta',
    swatch: '#A64B58',
    secondarySwatch: '#6D5AE6',
    light: {
      primary: '#A64656',
      onPrimary: '#FFFFFF',
      primaryContainer: '#FCE7EA',
      onPrimaryContainer: '#691D2A',
      secondary: '#6254C8',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#EEECFB',
      onSecondaryContainer: '#362A84',
      surface: '#FBF6F6',
      surfaceContainer: '#FFFFFF',
      surfaceContainerHigh: '#F4EAEC',
      surfaceGlass: 'rgba(255, 255, 255, 0.80)',
      outline: '#E8D9DC',
      ink: '#24171A',
      muted: '#6C5459',
      heroGradient:
        'radial-gradient(120% 110% at 90% 10%, rgba(109, 90, 230, 0.20) 0%, rgba(206, 118, 130, 0.28) 46%, rgba(255, 255, 255, 0.94) 100%), linear-gradient(135deg, #FDF8F8 0%, #F9ECF0 100%)',
      ambientGlow:
        'radial-gradient(60% 45% at 85% 0%, rgba(166, 70, 86, 0.10), transparent 70%), radial-gradient(50% 40% at 15% 15%, rgba(98, 84, 200, 0.08), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #A64656 0%, #874E96 100%)',
    },
    dark: {
      primary: '#F0A4B0',
      onPrimary: '#4B1520',
      primaryContainer: '#48222B',
      onPrimaryContainer: '#FDE4E8',
      secondary: '#B4AAFF',
      onSecondary: '#201953',
      secondaryContainer: '#2E284D',
      onSecondaryContainer: '#EAE6FF',
      surface: '#161113',
      surfaceContainer: '#21191D',
      surfaceContainerHigh: '#2D2227',
      surfaceGlass: 'rgba(33, 25, 29, 0.76)',
      outline: '#423238',
      ink: '#FAF2F4',
      muted: '#C3ACB1',
      heroGradient:
        'radial-gradient(110% 115% at 88% 15%, rgba(186, 98, 120, 0.50) 0%, rgba(102, 74, 112, 0.45) 45%, rgba(26, 19, 22, 0.96) 100%), linear-gradient(145deg, #2D1D23 0%, #191315 100%)',
      ambientGlow:
        'radial-gradient(65% 45% at 88% 4%, rgba(240, 164, 176, 0.14), transparent 72%), radial-gradient(50% 40% at 12% 10%, rgba(180, 170, 255, 0.10), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #A8495B 0%, #7C4B94 100%)',
    },
  },
  lavender: {
    id: 'lavender',
    label: 'Iris Velvet',
    swatch: '#7356BF',
    secondarySwatch: '#C66B98',
    light: {
      primary: '#6D4EC2',
      onPrimary: '#FFFFFF',
      primaryContainer: '#EFE8FE',
      onPrimaryContainer: '#3B217D',
      secondary: '#BA5C88',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#FCEBF3',
      onSecondaryContainer: '#77224B',
      surface: '#F8F5FC',
      surfaceContainer: '#FFFFFF',
      surfaceContainerHigh: '#EFEAF8',
      surfaceGlass: 'rgba(255, 255, 255, 0.78)',
      outline: '#E0D9EC',
      ink: '#1C1728',
      muted: '#5D5472',
      heroGradient:
        'radial-gradient(120% 110% at 90% 10%, rgba(198, 107, 152, 0.28) 0%, rgba(139, 108, 222, 0.24) 48%, rgba(255, 255, 255, 0.95) 100%), linear-gradient(135deg, #FAF7FE 0%, #F1EAFA 100%)',
      ambientGlow:
        'radial-gradient(60% 45% at 85% 0%, rgba(198, 107, 152, 0.10), transparent 70%), radial-gradient(50% 40% at 15% 15%, rgba(109, 78, 194, 0.10), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #6D4EC2 0%, #BA5C88 100%)',
    },
    dark: {
      primary: '#C8B6FF',
      onPrimary: '#29175A',
      primaryContainer: '#382B5C',
      onPrimaryContainer: '#EFE9FF',
      secondary: '#E89AC0',
      onSecondary: '#44152D',
      secondaryContainer: '#44263A',
      onSecondaryContainer: '#FDE4F0',
      surface: '#131019',
      surfaceContainer: '#1D1826',
      surfaceContainerHigh: '#272133',
      surfaceGlass: 'rgba(29, 24, 38, 0.75)',
      outline: '#3A314A',
      ink: '#F7F3FC',
      muted: '#B8AEC9',
      heroGradient:
        'radial-gradient(110% 115% at 88% 15%, rgba(198, 107, 152, 0.52) 0%, rgba(105, 76, 158, 0.48) 45%, rgba(23, 18, 32, 0.96) 100%), linear-gradient(145deg, #271E38 0%, #171320 100%)',
      ambientGlow:
        'radial-gradient(65% 45% at 88% 4%, rgba(232, 154, 192, 0.15), transparent 72%), radial-gradient(50% 40% at 12% 10%, rgba(200, 182, 255, 0.12), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #6E4FC2 0%, #B25284 100%)',
    },
  },
  monochrome: {
    id: 'monochrome',
    label: 'Obsidian Ink',
    swatch: '#383A42',
    secondarySwatch: '#8C6E7C',
    light: {
      primary: '#2A2C34',
      onPrimary: '#FFFFFF',
      primaryContainer: '#E9EBF0',
      onPrimaryContainer: '#16171C',
      secondary: '#7C5E6D',
      onSecondary: '#FFFFFF',
      secondaryContainer: '#F3ECEF',
      onSecondaryContainer: '#3D2732',
      surface: '#F7F7F9',
      surfaceContainer: '#FFFFFF',
      surfaceContainerHigh: '#ECEEF2',
      surfaceGlass: 'rgba(255, 255, 255, 0.82)',
      outline: '#D8DBE3',
      ink: '#14151A',
      muted: '#575A66',
      heroGradient:
        'radial-gradient(120% 110% at 90% 10%, rgba(124, 94, 109, 0.18) 0%, rgba(72, 76, 92, 0.14) 48%, rgba(255, 255, 255, 0.95) 100%), linear-gradient(135deg, #FAFAFC 0%, #F0F1F5 100%)',
      ambientGlow:
        'radial-gradient(60% 45% at 85% 0%, rgba(124, 94, 109, 0.08), transparent 70%), radial-gradient(50% 40% at 15% 15%, rgba(42, 44, 52, 0.06), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #2A2C34 0%, #584B55 100%)',
    },
    dark: {
      primary: '#E6E4EC',
      onPrimary: '#16161B',
      primaryContainer: '#2F2E37',
      onPrimaryContainer: '#F5F4F8',
      secondary: '#D4A5B9',
      onSecondary: '#2C1822',
      secondaryContainer: '#36272E',
      onSecondaryContainer: '#F7E7EE',
      surface: '#0F0F13',
      surfaceContainer: '#18181E',
      surfaceContainerHigh: '#23232C',
      surfaceGlass: 'rgba(24, 24, 30, 0.78)',
      outline: '#33333F',
      ink: '#F4F4F8',
      muted: '#A8A8B6',
      heroGradient:
        'radial-gradient(110% 115% at 88% 15%, rgba(168, 118, 140, 0.34) 0%, rgba(70, 68, 86, 0.40) 45%, rgba(18, 18, 24, 0.96) 100%), linear-gradient(145deg, #201E26 0%, #131318 100%)',
      ambientGlow:
        'radial-gradient(65% 45% at 88% 4%, rgba(212, 165, 185, 0.10), transparent 72%), radial-gradient(50% 40% at 12% 10%, rgba(230, 228, 236, 0.06), transparent 70%)',
      buttonGradient: 'linear-gradient(135deg, #3D3B4B 0%, #785465 100%)',
    },
  },
};

export function applyPixelThemeVars(
  accentTheme: PixelAccentTheme,
  isDark: boolean,
  oledDark: boolean
): void {
  if (typeof document === 'undefined') return;
  const palette = PIXEL_PALETTES[accentTheme] ?? PIXEL_PALETTES.pixel_blue;
  const tokens = isDark ? palette.dark : palette.light;
  const root = document.documentElement.style;

  root.setProperty('--m3-primary', tokens.primary);
  root.setProperty('--m3-on-primary', tokens.onPrimary);
  root.setProperty('--m3-primary-container', tokens.primaryContainer);
  root.setProperty('--m3-on-primary-container', tokens.onPrimaryContainer);

  root.setProperty('--hub-secondary', tokens.secondary);
  root.setProperty('--hub-on-secondary', tokens.onSecondary);
  root.setProperty('--hub-secondary-container', tokens.secondaryContainer);
  root.setProperty('--hub-on-secondary-container', tokens.onSecondaryContainer);

  const surface = isDark && oledDark ? '#000000' : tokens.surface;
  const panel = isDark && oledDark ? '#110F16' : tokens.surfaceContainer;
  const panelHigh = isDark && oledDark ? '#1A1722' : tokens.surfaceContainerHigh;
  const glass = isDark && oledDark ? 'rgba(17, 15, 22, 0.84)' : tokens.surfaceGlass;

  root.setProperty('--m3-surface', surface);
  root.setProperty('--m3-surface-container', panel);
  root.setProperty('--m3-surface-container-high', panelHigh);
  root.setProperty('--hub-surface-glass', glass);
  root.setProperty('--m3-outline', tokens.outline);
  root.setProperty('--hub-ink', tokens.ink);
  root.setProperty('--hub-muted', tokens.muted);
  root.setProperty('--hub-hero-gradient', tokens.heroGradient);
  root.setProperty('--hub-ambient-glow', tokens.ambientGlow);
  root.setProperty('--hub-button-gradient', tokens.buttonGradient);

  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', panel);
}
