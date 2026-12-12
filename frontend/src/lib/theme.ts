export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export function getCurrentSeason(): Season {
  const month = new Date().getMonth(); // 0-11
  if (month >= 2 && month <= 4) return 'spring'; // Mar-May
  if (month >= 5 && month <= 7) return 'summer'; // Jun-Aug
  if (month >= 8 && month <= 10) return 'autumn'; // Sep-Nov
  return 'winter'; // Dec-Feb
}

export const seasonalPalettes = {
  spring: {
    accent: '#10b981',
    accentSoft: '#6ee7b7',
    accentSoft2: '#d1fae5',
    accentBg: 'rgba(16, 185, 129, 0.08)',
    accentBgStrong: 'rgba(16, 185, 129, 0.15)',
    accentMuted: '#059669',
  },
  summer: {
    accent: '#f59e0b',
    accentSoft: '#fcd34d',
    accentSoft2: '#fef3c7',
    accentBg: 'rgba(245, 158, 11, 0.08)',
    accentBgStrong: 'rgba(245, 158, 11, 0.15)',
    accentMuted: '#d97706',
  },
  autumn: {
    accent: '#d97706',
    accentSoft: '#fb923c',
    accentSoft2: '#fed7aa',
    accentBg: 'rgba(217, 119, 6, 0.08)',
    accentBgStrong: 'rgba(217, 119, 6, 0.15)',
    accentMuted: '#b45309',
  },
  winter: {
    accent: '#3b82f6',
    accentSoft: '#93c5fd',
    accentSoft2: '#dbeafe',
    accentBg: 'rgba(59, 130, 246, 0.08)',
    accentBgStrong: 'rgba(59, 130, 246, 0.15)',
    accentMuted: '#1d4ed8',
  },
};

export function applySeason(season: Season) {
  const root = document.documentElement;
  const palette = seasonalPalettes[season];

  Object.entries(palette).forEach(([key, value]) => {
    root.style.setProperty(`--accent-${key}`, value);
  });

  root.setAttribute('data-season', season);
}
