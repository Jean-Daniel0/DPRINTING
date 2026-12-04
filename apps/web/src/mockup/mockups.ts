// Généré à partir des photos d'aperçu (public/mockups). Photo détourée + zone imprimable (masque) + cadre de la zone dans la photo.
export type MockupView = {
  photo: string;
  /** Masque : la partie du produit où l'impression apparaît (canal alpha). */
  zone: string;
  width: number;
  height: number;
  /** Cadre [x0, y0, x1, y1] de la zone imprimable dans la photo : le design y est étiré. */
  bbox: [number, number, number, number];
  warp: 'none' | 'cylinder';
};

export const MOCKUPS: Record<string, Partial<Record<'face' | 'back', MockupView>>> = {
  "sweat": {
    "face": {
      "photo": "/mockups/sweat-face.webp",
      "zone": "/mockups/sweat-face-zone.png",
      "width": 337,
      "height": 380,
      "bbox": [
        11,
        10,
        326,
        367
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/sweat-back.webp",
      "zone": "/mockups/sweat-back-zone.png",
      "width": 343,
      "height": 381,
      "bbox": [
        10,
        10,
        333,
        370
      ],
      "warp": "none"
    }
  },
  "hoodie": {
    "face": {
      "photo": "/mockups/hoodie-face.webp",
      "zone": "/mockups/hoodie-face-zone.png",
      "width": 657,
      "height": 821,
      "bbox": [
        24,
        154,
        632,
        797
      ],
      "warp": "none"
    }
  },
  "bob": {
    "face": {
      "photo": "/mockups/bucket-face.webp",
      "zone": "/mockups/bucket-face-zone.png",
      "width": 392,
      "height": 380,
      "bbox": [
        11,
        11,
        381,
        369
      ],
      "warp": "none"
    }
  },
  "casquette": {
    "face": {
      "photo": "/mockups/cap-face.webp",
      "zone": "/mockups/cap-face-zone.png",
      "width": 600,
      "height": 633,
      "bbox": [
        17,
        17,
        583,
        616
      ],
      "warp": "none"
    }
  },
  "gourde": {
    "face": {
      "photo": "/mockups/bottle-face.webp",
      "zone": "/mockups/bottle-face-zone.png",
      "width": 352,
      "height": 957,
      "bbox": [
        28,
        240,
        292,
        933
      ],
      "warp": "cylinder"
    }
  },
  "tshirt": {
    "face": {
      "photo": "/mockups/tee-face.webp",
      "zone": "/mockups/tee-face-zone.png",
      "width": 729,
      "height": 1100,
      "bbox": [
        41,
        237,
        686,
        995
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/tee-back.webp",
      "zone": "/mockups/tee-back-zone.png",
      "width": 759,
      "height": 1100,
      "bbox": [
        46,
        206,
        713,
        988
      ],
      "warp": "none"
    }
  }
};
