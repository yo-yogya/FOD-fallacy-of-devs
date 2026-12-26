export type CosmeticSlot = 'skin' | 'hat';

export interface CosmeticItem {
  id: string;
  name: string;
  slot: CosmeticSlot;
  category: string;
  requiredXp: number;
  icon: string;
  accent: string;
  description: string;
}

export const COSMETIC_CATALOG: CosmeticItem[] = [
  {
    id: 'default',
    name: 'Standard Agent',
    slot: 'skin',
    category: 'Skin',
    requiredXp: 0,
    icon: '🧑‍💻',
    accent: '#94a3b8',
    description: 'Default developer uniform issued to all new agents.',
  },
  {
    id: 'none',
    name: 'No Accessory',
    slot: 'hat',
    category: 'Accessory',
    requiredXp: 0,
    icon: '▫️',
    accent: '#64748b',
    description: 'Clean look with no equipped hat or emblem.',
  },
  {
    id: 'hat-headphones',
    name: 'Lo-Fi Headset',
    slot: 'hat',
    category: 'Accessory',
    requiredXp: 100,
    icon: '🎧',
    accent: '#38bdf8',
    description: 'Studio headphones earned after your first match milestones.',
  },
  {
    id: 'skin-neon',
    name: 'Neon Coder',
    slot: 'skin',
    category: 'Skin',
    requiredXp: 150,
    icon: '🟢',
    accent: '#a3ea2a',
    description: 'High-contrast cyber-lime badge unlocked at 150 XP.',
  },
  {
    id: 'skin-hacker',
    name: 'Dark Hacker',
    slot: 'skin',
    category: 'Skin',
    requiredXp: 300,
    icon: '💻',
    accent: '#c084fc',
    description: 'Stealth terminal persona unlocked at 300 XP.',
  },
  {
    id: 'effect-trail',
    name: 'Cursor Spark',
    slot: 'hat',
    category: 'Accessory',
    requiredXp: 400,
    icon: '✨',
    accent: '#2dd4bf',
    description: 'Signature spark badge unlocked at 400 XP.',
  },
  {
    id: 'theme-matrix',
    name: 'Matrix Grid',
    slot: 'skin',
    category: 'Skin',
    requiredXp: 500,
    icon: '🌐',
    accent: '#22c55e',
    description: 'Veteran cipher skin unlocked at Level 2 (500 XP).',
  },
  {
    id: 'effect-confetti',
    name: 'Win Confetti',
    slot: 'hat',
    category: 'Accessory',
    requiredXp: 600,
    icon: '🎉',
    accent: '#facc15',
    description: 'Celebratory emblem for experienced code detectives.',
  },
  {
    id: 'theme-retro',
    name: 'Retro Terminal',
    slot: 'skin',
    category: 'Skin',
    requiredXp: 750,
    icon: '📟',
    accent: '#fb7185',
    description: 'CRT monochrome elite badge unlocked at 750 XP.',
  },
  {
    id: 'hat-crown',
    name: 'Gold Crown',
    slot: 'hat',
    category: 'Accessory',
    requiredXp: 1000,
    icon: '👑',
    accent: '#facc15',
    description: 'Apex detective crown unlocked at 1,000 XP.',
  },
];

export function findCosmeticItem(itemId: string): CosmeticItem | undefined {
  return COSMETIC_CATALOG.find((c) => c.id === itemId);
}
