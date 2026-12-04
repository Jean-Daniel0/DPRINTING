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
  },
  "sweat": {
    "face": {
      "photo": "/mockups/sweat-face.webp",
      "zone": "/mockups/sweat-face-zone.png",
      "width": 613,
      "height": 1100,
      "bbox": [
        31,
        280,
        582,
        884
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/sweat-back.webp",
      "zone": "/mockups/sweat-back-zone.png",
      "width": 600,
      "height": 1100,
      "bbox": [
        32,
        276,
        568,
        923
      ],
      "warp": "none"
    }
  },
  "hoodie": {
    "face": {
      "photo": "/mockups/hoodie-face.webp",
      "zone": "/mockups/hoodie-face-zone.png",
      "width": 583,
      "height": 1100,
      "bbox": [
        32,
        230,
        551,
        866
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/hoodie-back.webp",
      "zone": "/mockups/hoodie-back-zone.png",
      "width": 592,
      "height": 1100,
      "bbox": [
        32,
        235,
        560,
        919
      ],
      "warp": "none"
    }
  },
  "polo": {
    "face": {
      "photo": "/mockups/polo-face.webp",
      "zone": "/mockups/polo-face-zone.png",
      "width": 648,
      "height": 800,
      "bbox": [
        22,
        165,
        625,
        778
      ],
      "warp": "none"
    }
  },
  "short": {
    "face": {
      "photo": "/mockups/short-face.webp",
      "zone": "/mockups/short-face-zone.png",
      "width": 490,
      "height": 1100,
      "bbox": [
        86,
        641,
        418,
        980
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/short-back.webp",
      "zone": "/mockups/short-back-zone.png",
      "width": 494,
      "height": 1100,
      "bbox": [
        84,
        635,
        408,
        975
      ],
      "warp": "none"
    }
  },
  "body": {
    "face": {
      "photo": "/mockups/body-face.webp",
      "zone": "/mockups/body-face-zone.png",
      "width": 600,
      "height": 1100,
      "bbox": [
        211,
        308,
        478,
        866
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/body-back.webp",
      "zone": "/mockups/body-back-zone.png",
      "width": 528,
      "height": 1100,
      "bbox": [
        107,
        514,
        333,
        851
      ],
      "warp": "none"
    }
  },
  "bob": {
    "face": {
      "photo": "/mockups/bob-face.webp",
      "zone": "/mockups/bob-face-zone.png",
      "width": 391,
      "height": 378,
      "bbox": [
        11,
        11,
        380,
        367
      ],
      "warp": "none"
    }
  },
  "casquette": {
    "face": {
      "photo": "/mockups/casquette-face.webp",
      "zone": "/mockups/casquette-face-zone.png",
      "width": 597,
      "height": 631,
      "bbox": [
        17,
        17,
        580,
        614
      ],
      "warp": "none"
    }
  },
  "gourde": {
    "face": {
      "photo": "/mockups/gourde-face.webp",
      "zone": "/mockups/gourde-face-zone.png",
      "width": 349,
      "height": 956,
      "bbox": [
        27,
        239,
        290,
        934
      ],
      "warp": "cylinder"
    }
  },
  "mug": {
    "face": {
      "photo": "/mockups/mug-face.webp",
      "zone": "/mockups/mug-face-zone.png",
      "width": 333,
      "height": 343,
      "bbox": [
        9,
        31,
        241,
        334
      ],
      "warp": "cylinder"
    }
  },
  "sac": {
    "face": {
      "photo": "/mockups/sac-face.webp",
      "zone": "/mockups/sac-face-zone.png",
      "width": 464,
      "height": 644,
      "bbox": [
        18,
        139,
        446,
        626
      ],
      "warp": "none"
    }
  }
};
