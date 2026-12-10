// Modèles de slogans : des textes déjà mis en forme (polices, couleurs, tailles), à modifier ensuite.
// Couleurs choisies pour un textile blanc (sublimation) : jamais de blanc.
export type TemplateLine = { text: string; font: string; weight: number; size: number; fill: string; italic?: boolean };
export type SloganTemplate = { id: string; group: string; lines: TemplateLine[] };

const INK = '#11151f';
const BLUE = '#2f4bd8';
const RED = '#c83535';
const GOLD = '#d4900a';
const GREEN = '#1f9d76';
const PINK = '#e84393';
const PURPLE = '#6a3fa0';
const ORANGE = '#e8731c';

const t = (id: string, group: string, ...lines: TemplateLine[]): SloganTemplate => ({ id, group, lines });
const l = (text: string, font: string, weight: number, size: number, fill: string, italic = false): TemplateLine => ({ text, font, weight, size, fill, italic });

export const TEMPLATE_GROUPS = ['Haïti', 'Streetwear', 'Motivation', 'Foi et famille', 'Fêtes et amour'] as const;

export const SLOGAN_TEMPLATES: SloganTemplate[] = [
  // Haïti
  t('ht-1', 'Haïti', l('HAÏTI', 'Anton', 400, 1.6, BLUE), l('fier de mes racines', 'Pacifico', 400, 0.6, RED)),
  t('ht-2', 'Haïti', l('Ayiti Cheri', 'Lobster', 400, 1.3, RED)),
  t('ht-3', 'Haïti', l('509', 'Bebas Neue', 400, 2.2, BLUE), l('MADE IN HAITI', 'Montserrat', 700, 0.5, INK)),
  t('ht-4', 'Haïti', l('AYITI', 'Bowlby One', 400, 1.5, INK), l('pap peri', 'Permanent Marker', 400, 0.9, RED)),
  t('ht-5', 'Haïti', l('Ansanm', 'Playfair Display', 900, 1.3, BLUE), l('nou pi fò', 'Dancing Script', 700, 1, RED)),
  t('ht-6', 'Haïti', l('FIER D’ÊTRE', 'Staatliches', 400, 1, INK), l('HAÏTIEN', 'Anton', 400, 1.9, RED)),
  t('ht-7', 'Haïti', l('Nou la', 'Permanent Marker', 400, 1.6, BLUE), l('SE PA FASIL, MEN NOU LA', 'Montserrat', 700, 0.32, INK)),
  // Streetwear
  t('st-1', 'Streetwear', l('STAY', 'Anton', 400, 1.4, INK), l('HUMBLE', 'Anton', 400, 1.4, BLUE)),
  t('st-2', 'Streetwear', l('GOOD VIBES', 'Bangers', 400, 1.5, ORANGE), l('ONLY', 'Bangers', 400, 1.5, INK)),
  t('st-3', 'Streetwear', l('HUSTLE', 'Russo One', 400, 1.6, INK), l('never stop', 'Caveat', 700, 0.8, RED)),
  t('st-4', 'Streetwear', l('DREAM', 'Archivo Black', 400, 1.5, INK), l('BIG', 'Archivo Black', 400, 2.4, PURPLE)),
  t('st-5', 'Streetwear', l('Born to', 'Great Vibes', 400, 1.1, INK), l('SHINE', 'Alfa Slab One', 400, 1.6, GOLD)),
  t('st-6', 'Streetwear', l('NO DAYS OFF', 'League Spartan', 900, 1.2, INK)),
  t('st-7', 'Streetwear', l('Lakay', 'Righteous', 400, 1.6, GREEN), l('se lakay', 'Fredoka', 600, 0.8, INK)),
  // Motivation
  t('mo-1', 'Motivation', l('NEVER', 'Bebas Neue', 400, 1.5, INK), l('GIVE UP', 'Bebas Neue', 400, 1.5, RED)),
  t('mo-2', 'Motivation', l('Toujours debout', 'Playfair Display', 700, 1, INK, true)),
  t('mo-3', 'Motivation', l('Fait avec', 'Satisfy', 400, 0.9, INK), l('AMBITION', 'Montserrat', 900, 1.1, BLUE)),
  t('mo-4', 'Motivation', l('Je suis', 'Caveat', 700, 0.9, INK), l('IMPARABLE', 'Anton', 400, 1.5, RED)),
  t('mo-5', 'Motivation', l('Chaque jour', 'Raleway', 600, 0.7, INK), l('un pas de plus', 'Pacifico', 400, 1, BLUE)),
  t('mo-6', 'Motivation', l('FOCUS', 'Staatliches', 400, 2, INK), l('& PATIENCE', 'Poppins', 600, 0.55, GREEN)),
  // Foi et famille
  t('fo-1', 'Foi et famille', l('Bondye', 'Great Vibes', 400, 1.8, PURPLE), l('Bon', 'Great Vibes', 400, 1.8, PURPLE)),
  t('fo-2', 'Foi et famille', l('BÉNIE', 'Playfair Display', 900, 1.2, GOLD), l('et reconnaissante', 'Dancing Script', 600, 0.8, INK)),
  t('fo-3', 'Foi et famille', l('Fanmi', 'Lobster', 400, 1.5, RED), l('se tout', 'Fredoka', 600, 0.8, INK)),
  t('fo-4', 'Foi et famille', l('FOI', 'Abril Fatface', 400, 1.9, INK), l('ESPÉRANCE • AMOUR', 'Raleway', 700, 0.3, PURPLE)),
  t('fo-5', 'Foi et famille', l('Meilleure', 'Satisfy', 400, 1, INK), l('MAMAN', 'Alfa Slab One', 400, 1.5, PINK), l('du monde', 'Satisfy', 400, 0.9, INK)),
  t('fo-6', 'Foi et famille', l('Meilleur', 'Satisfy', 400, 1, INK), l('PAPA', 'Alfa Slab One', 400, 1.8, BLUE), l('du monde', 'Satisfy', 400, 0.9, INK)),
  // Fêtes et amour
  t('fe-1', 'Fêtes et amour', l('Bon fèt!', 'Pacifico', 400, 1.4, PINK)),
  t('fe-2', 'Fêtes et amour', l('HAPPY', 'Bangers', 400, 1.2, ORANGE), l('BIRTHDAY', 'Bangers', 400, 1.6, INK)),
  t('fe-3', 'Fêtes et amour', l('Mwen renmen ou', 'Dancing Script', 700, 1.2, RED)),
  t('fe-4', 'Fêtes et amour', l('LOVE', 'Chewy', 400, 2, PINK), l('toujours et à jamais', 'Caveat', 400, 0.7, INK)),
  t('fe-5', 'Fêtes et amour', l('Joyeux', 'Lobster', 400, 1, RED), l('NOËL', 'Abril Fatface', 400, 1.8, GREEN)),
  t('fe-6', 'Fêtes et amour', l('Team', 'Permanent Marker', 400, 1, INK), l('MARIÉE', 'Anton', 400, 1.6, PINK)),
];
