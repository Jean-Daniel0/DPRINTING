// Produit de référence « généraliste » pour les tests : toutes les méthodes, matières et couleurs, zones 300 × 400 mm.
import { TSHIRT as REAL, type ProductDef } from '../src/index';

export const TSHIRT: ProductDef = {
  ...REAL,
  materials: ['cotton', 'polyester', 'blend'],
  defaultMaterial: 'cotton',
  methods: ['dtf', 'dtg', 'sublimation', 'screen', 'vinyl', 'embroidery'],
  zones: [
    { id: 'front', label: 'Devant', widthMm: 300, heightMm: 400, panel: 'front', offsetTopMm: 70 },
    { id: 'back', label: 'Dos', widthMm: 300, heightMm: 400, panel: 'back', offsetTopMm: 60 },
  ],
  colors: [
    { id: 'white', name: 'Blanc', hex: '#f5f5f2' }, { id: 'black', name: 'Noir', hex: '#16181d' }, { id: 'navy', name: 'Bleu marine', hex: '#1b2a4a' },
    { id: 'royal', name: 'Bleu roi', hex: '#1f4fb4' }, { id: 'red', name: 'Rouge', hex: '#c62828' }, { id: 'green', name: 'Vert', hex: '#1e7a4a' },
    { id: 'yellow', name: 'Jaune', hex: '#f2c230' }, { id: 'orange', name: 'Orange', hex: '#e8731c' }, { id: 'pink', name: 'Rose', hex: '#e58fb3' },
    { id: 'grey', name: 'Gris chiné', hex: '#9aa0a6' }, { id: 'sand', name: 'Sable', hex: '#d8c7a3' }, { id: 'purple', name: 'Violet', hex: '#6a3fa0' },
  ],
};
