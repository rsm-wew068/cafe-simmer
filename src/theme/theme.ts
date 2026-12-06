import { Platform } from 'react-native';

export const COLORS = {
  // Authentic Parisian Café & Brasserie Print Palette
  // Inspired by Café de Flore, Carette & vintage French letterpress menus
  bg: '#F8F4EC', // Heavy Parchment Cardstock
  bgWarm: '#EFE9DD', // Antique Linen Paper
  surface: '#FCFBF7', // Crisp Press-Stock Ivory
  surfaceMuted: '#F3EEE4', // Soft Eggshell
  border: '#D9CEBC', // Fine Paper Rule
  borderStrong: '#2C221E', // Crisp Letterpress Ink Rule

  // Deep Espresso & Bistro Ink
  ink: '#1F1815',
  inkSecondary: '#54473F',
  inkMuted: '#86786C',

  // Primary Bistro Accent: Classic Parisian Bordeaux / Oxblood
  terracotta: '#7A1F2B',
  terracottaDark: '#59131D',
  terracottaSoft: '#F3E5E7',

  // Secondary Bistro Accent: Café de Flore / Ladurée Botanical Green
  basil: '#2E533E',
  basilSoft: '#E9F0EB',

  // Aged Brass / Gilded Menu Gold
  saffron: '#B58942',
  saffronSoft: '#F7EFE0',

  // Deep Bistro Navy / Fig
  plum: '#263850',
  plumSoft: '#EAEFF5',

  // Vintage Crimson (hearts & alerts)
  danger: '#9E2434',
  dangerSoft: '#F8E4E7',

  // Stationery framing tokens
  blushBorder: '#CFA8AE',
  lilacBorder: '#C3CDD8',
  matchaBorder: '#B9CCB9',
  buttercream: '#F8F0DF',
  butterBorder: '#D8C299',
  roseGold: '#C5A059', // Aged Brass Gold

  white: '#FFFFFF',
};

export const FONTS = {
  // High-contrast Didone / Parisian Editorial Serif (unified across iOS & Web!)
  serif: Platform.select({
    ios: 'Didot',
    android: 'serif',
    web: '"Didot", "Playfair Display", "Bodoni 72", Georgia, "Times New Roman", serif',
    default: 'serif',
  }) as string,
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    web: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", sans-serif',
    default: 'System',
  }) as string,
};

export const GRADIENTS = {
  primary: ['#842331', '#641722'] as const, // Solid Bistro Bordeaux
  blushBanner: ['#FCFBF7', '#F6F0E4', '#F8F4EC'] as const,
  softCard: ['#FCFBF7', '#F5EFE3'] as const,
  lilacRose: ['#F5EFE3', '#F3E5E7'] as const,
  fallbackPhoto: ['#EFE9DD', '#E6DEC9'] as const,
  photoScrim: ['rgba(31,24,21,0)', 'rgba(31,24,21,0.52)'] as const,
  moodCafe: ['#FCFBF7', '#F6F0E5'] as const,
  moodCozy: ['#FCFBF7', '#F6F0E5'] as const,
  moodGlow: ['#FCFBF7', '#F6F0E5'] as const,
  moodDinner: ['#FCFBF7', '#F6F0E5'] as const,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
};

// Sharp, architectural Parisian print corners (NO bubbly SaaS pills on cards!)
export const RADIUS = {
  sm: 2,
  md: 4,
  lg: 4,
  xl: 6,
  pill: 999,
};

// Subtle flat print elevation (parchment cardstock, not glossy floating bubbles)
export const SHADOW = {
  card: {
    shadowColor: '#1F1815',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  floating: {
    shadowColor: '#1F1815',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
};
