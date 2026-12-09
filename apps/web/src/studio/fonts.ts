// Polices du studio, installées avec le site (aucun service externe). Les fichiers ne sont téléchargés que lorsqu'une police est utilisée.

import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/600.css';
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/900.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/900.css';
import '@fontsource/raleway/400.css';
import '@fontsource/raleway/600.css';
import '@fontsource/raleway/700.css';
import '@fontsource/raleway/900.css';
import '@fontsource/league-spartan/400.css';
import '@fontsource/league-spartan/600.css';
import '@fontsource/league-spartan/700.css';
import '@fontsource/league-spartan/900.css';
import '@fontsource/archivo-black/400.css';
import '@fontsource/anton/400.css';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/oswald/400.css';
import '@fontsource/oswald/600.css';
import '@fontsource/staatliches/400.css';
import '@fontsource/russo-one/400.css';
import '@fontsource/bowlby-one/400.css';
import '@fontsource/alfa-slab-one/400.css';
import '@fontsource/righteous/400.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/playfair-display/900.css';
import '@fontsource/abril-fatface/400.css';
import '@fontsource/roboto-slab/400.css';
import '@fontsource/roboto-slab/700.css';
import '@fontsource/roboto-slab/900.css';
import '@fontsource/pacifico/400.css';
import '@fontsource/lobster/400.css';
import '@fontsource/dancing-script/400.css';
import '@fontsource/dancing-script/600.css';
import '@fontsource/dancing-script/700.css';
import '@fontsource/satisfy/400.css';
import '@fontsource/great-vibes/400.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/600.css';
import '@fontsource/caveat/700.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource/bangers/400.css';
import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/chewy/400.css';
import { refreshImages } from '../lib/images';

export type StudioFont = { value: string; label: string; weights: number[]; group: string };

export const STUDIO_FONTS: StudioFont[] = [
  { value: 'Inter', label: 'Inter', weights: [400, 500, 600, 700], group: 'Classique' },
  { value: 'Montserrat', label: 'Montserrat', weights: [400, 600, 700, 900], group: 'Classique' },
  { value: 'Poppins', label: 'Poppins', weights: [400, 600, 700, 900], group: 'Classique' },
  { value: 'Raleway', label: 'Raleway', weights: [400, 600, 700, 900], group: 'Classique' },
  { value: 'League Spartan', label: 'League Spartan', weights: [400, 600, 700, 900], group: 'Classique' },
  { value: 'Archivo Black', label: 'Archivo Black', weights: [400], group: 'Titres épais' },
  { value: 'Anton', label: 'Anton', weights: [400], group: 'Titres épais' },
  { value: 'Bebas Neue', label: 'Bebas Neue', weights: [400], group: 'Titres épais' },
  { value: 'Oswald', label: 'Oswald', weights: [400, 600], group: 'Titres épais' },
  { value: 'Staatliches', label: 'Staatliches', weights: [400], group: 'Titres épais' },
  { value: 'Russo One', label: 'Russo One', weights: [400], group: 'Titres épais' },
  { value: 'Bowlby One', label: 'Bowlby One', weights: [400], group: 'Titres épais' },
  { value: 'Alfa Slab One', label: 'Alfa Slab One', weights: [400], group: 'Titres épais' },
  { value: 'Righteous', label: 'Righteous', weights: [400], group: 'Titres épais' },
  { value: 'Playfair Display', label: 'Playfair Display', weights: [400, 700, 900], group: 'Élégant' },
  { value: 'Abril Fatface', label: 'Abril Fatface', weights: [400], group: 'Élégant' },
  { value: 'Roboto Slab', label: 'Roboto Slab', weights: [400, 700, 900], group: 'Élégant' },
  { value: 'Georgia', label: 'Georgia', weights: [400, 700], group: 'Élégant' },
  { value: 'Pacifico', label: 'Pacifico', weights: [400], group: 'Écriture' },
  { value: 'Lobster', label: 'Lobster', weights: [400], group: 'Écriture' },
  { value: 'Dancing Script', label: 'Dancing Script', weights: [400, 600, 700], group: 'Écriture' },
  { value: 'Satisfy', label: 'Satisfy', weights: [400], group: 'Écriture' },
  { value: 'Great Vibes', label: 'Great Vibes', weights: [400], group: 'Écriture' },
  { value: 'Caveat', label: 'Caveat', weights: [400, 600, 700], group: 'Écriture' },
  { value: 'Permanent Marker', label: 'Permanent Marker', weights: [400], group: 'Fun' },
  { value: 'Bangers', label: 'Bangers', weights: [400], group: 'Fun' },
  { value: 'Fredoka', label: 'Fredoka', weights: [400, 600, 700], group: 'Fun' },
  { value: 'Chewy', label: 'Chewy', weights: [400], group: 'Fun' },
];

export function fontWeights(family: string): number[] {
  return STUDIO_FONTS.find(f => f.value === family)?.weights ?? [400, 700];
}

export function nearestWeight(family: string, weight: number): number {
  return fontWeights(family).reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));
}

/** Charge une police pour le canvas, puis demande un nouveau rendu. */
export async function loadFont(family: string, weight: number, italic = false): Promise<void> {
  const fonts = globalThis.document?.fonts;
  if (!fonts) return;
  try {
    await fonts.load(`${italic ? 'italic ' : ''}${weight} 32px "${family}"`, 'AaBbÉéÀç 0123');
  } catch { /* la police de secours sera utilisée */ }
  refreshImages();
}
