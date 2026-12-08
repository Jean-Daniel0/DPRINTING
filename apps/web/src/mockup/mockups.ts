// Généré à partir des photos d'aperçu (public/mockups). Photo détourée + zone imprimable (masque) + cadre de la zone dans la photo.
export type MockupView = {
  photo: string;
  /** Masque : la partie du produit où l'impression apparaît (canal alpha). */
  zone: string;
  /** Masque du vêtement entier (manches, col, capuche) : sert à le teindre quand le client choisit une couleur. */
  tint?: string;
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
      "tint": "/mockups/tee-face-tint.png",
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
      "tint": "/mockups/tee-back-tint.png",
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
      "tint": "/mockups/sweat-face-tint.png",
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
      "tint": "/mockups/sweat-back-tint.png",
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
      "tint": "/mockups/hoodie-face-tint.png",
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
      "tint": "/mockups/hoodie-back-tint.png",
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
      "tint": "/mockups/polo-face-tint.png",
      "width": 536,
      "height": 1100,
      "bbox": [
        32,
        313,
        503,
        889
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/polo-back.webp",
      "zone": "/mockups/polo-back-zone.png",
      "tint": "/mockups/polo-back-tint.png",
      "width": 542,
      "height": 1100,
      "bbox": [
        33,
        291,
        510,
        909
      ],
      "warp": "none"
    }
  },
  "polo-femme": {
    "face": {
      "photo": "/mockups/polo-femme-face.webp",
      "zone": "/mockups/polo-femme-face-zone.png",
      "tint": "/mockups/polo-femme-face-tint.png",
      "width": 569,
      "height": 1100,
      "bbox": [
        82,
        326,
        529,
        859
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/polo-femme-back.webp",
      "zone": "/mockups/polo-femme-back-zone.png",
      "tint": "/mockups/polo-femme-back-tint.png",
      "width": 573,
      "height": 1100,
      "bbox": [
        38,
        299,
        527,
        869
      ],
      "warp": "none"
    }
  },
  "chemise": {
    "face": {
      "photo": "/mockups/chemise-face.webp",
      "zone": "/mockups/chemise-face-zone.png",
      "tint": "/mockups/chemise-face-tint.png",
      "width": 579,
      "height": 1100,
      "bbox": [
        50,
        322,
        549,
        858
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/chemise-back.webp",
      "zone": "/mockups/chemise-back-zone.png",
      "tint": "/mockups/chemise-back-tint.png",
      "width": 515,
      "height": 1100,
      "bbox": [
        38,
        292,
        483,
        901
      ],
      "warp": "none"
    }
  },
  "short": {
    "face": {
      "photo": "/mockups/short-face.webp",
      "zone": "/mockups/short-face-zone.png",
      "tint": "/mockups/short-face-tint.png",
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
      "tint": "/mockups/short-back-tint.png",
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
      "tint": "/mockups/body-face-tint.png",
      "width": 768,
      "height": 1376,
      "bbox": [
        231,
        352,
        599,
        1094
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/body-back.webp",
      "zone": "/mockups/body-back-zone.png",
      "tint": "/mockups/body-back-tint.png",
      "width": 768,
      "height": 1376,
      "bbox": [
        266,
        339,
        544,
        1048
      ],
      "warp": "none"
    }
  },
  "bob": {
    "face": {
      "photo": "/mockups/bob-face.webp",
      "zone": "/mockups/bob-face-zone.png",
      "tint": "/mockups/bob-face-tint.png",
      "width": 676,
      "height": 490,
      "bbox": [
        19,
        19,
        657,
        471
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
  },
  "rollup": {
    "face": {
      "photo": "/mockups/rollup-face.webp",
      "zone": "/mockups/rollup-face-zone.png",
      "width": 695,
      "height": 1100,
      "bbox": [
        234,
        280,
        471,
        874
      ],
      "warp": "none"
    }
  },
  "legging": {
    "face": {
      "photo": "/mockups/legging-face.webp",
      "zone": "/mockups/legging-face-zone.png",
      "tint": "/mockups/legging-face-tint.png",
      "width": 695,
      "height": 1100,
      "bbox": [
        101,
        4,
        674,
        955
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/legging-back.webp",
      "zone": "/mockups/legging-back-zone.png",
      "tint": "/mockups/legging-back-tint.png",
      "width": 645,
      "height": 1100,
      "bbox": [
        84,
        5,
        584,
        965
      ],
      "warp": "none"
    }
  },
  "pantalon-evase": {
    "face": {
      "photo": "/mockups/flare-face.webp",
      "zone": "/mockups/flare-face-zone.png",
      "tint": "/mockups/flare-face-tint.png",
      "width": 449,
      "height": 1100,
      "bbox": [
        10,
        11,
        439,
        1089
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/flare-back.webp",
      "zone": "/mockups/flare-back-zone.png",
      "tint": "/mockups/flare-back-tint.png",
      "width": 718,
      "height": 1100,
      "bbox": [
        9,
        8,
        709,
        1091
      ],
      "warp": "none"
    }
  },
  "tshirt-femme": {
    "face": {
      "photo": "/mockups/tee-femme-face.webp",
      "zone": "/mockups/tee-femme-face-zone.png",
      "tint": "/mockups/tee-femme-face-tint.png",
      "width": 571,
      "height": 1100,
      "bbox": [
        7,
        270,
        564,
        837
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/tee-femme-back.webp",
      "zone": "/mockups/tee-femme-back-zone.png",
      "tint": "/mockups/tee-femme-back-tint.png",
      "width": 532,
      "height": 1100,
      "bbox": [
        6,
        245,
        527,
        915
      ],
      "warp": "none"
    }
  },
  "tshirt-homme": {
    "face": {
      "photo": "/mockups/tee-homme-face.webp",
      "zone": "/mockups/tee-homme-face-zone.png",
      "tint": "/mockups/tee-homme-face-tint.png",
      "width": 571,
      "height": 1100,
      "bbox": [
        8,
        240,
        563,
        844
      ],
      "warp": "none"
    },
    "back": {
      "photo": "/mockups/tee-homme-back.webp",
      "zone": "/mockups/tee-homme-back-zone.png",
      "tint": "/mockups/tee-homme-back-tint.png",
      "width": 589,
      "height": 1100,
      "bbox": [
        6,
        227,
        583,
        856
      ],
      "warp": "none"
    }
  },
  "toile": {
    "face": {
      "photo": "/mockups/toile-face.webp",
      "zone": "/mockups/toile-face-zone.png",
      "width": 1137,
      "height": 1100,
      "bbox": [
        312,
        15,
        1119,
        1082
      ],
      "warp": "none"
    }
  },
  "tumbler": {
    "face": {
      "photo": "/mockups/tumbler-face.webp",
      "zone": "/mockups/tumbler-face-zone.png",
      "width": 523,
      "height": 1100,
      "bbox": [
        13,
        273,
        351,
        1087
      ],
      "warp": "cylinder"
    }
  },
  "mug-voyage": {
    "face": {
      "photo": "/mockups/mug-voyage-face.webp",
      "zone": "/mockups/mug-voyage-face-zone.png",
      "width": 876,
      "height": 1100,
      "bbox": [
        291,
        12,
        863,
        922
      ],
      "warp": "cylinder"
    }
  },
  "bouteille": {
    "face": {
      "photo": "/mockups/bouteille-face.webp",
      "zone": "/mockups/bouteille-face-zone.png",
      "width": 293,
      "height": 1100,
      "bbox": [
        8,
        117,
        284,
        1091
      ],
      "warp": "cylinder"
    }
  },
  "thermos": {
    "face": {
      "photo": "/mockups/thermos-face.webp",
      "zone": "/mockups/thermos-face-zone.png",
      "width": 362,
      "height": 1100,
      "bbox": [
        14,
        181,
        348,
        1047
      ],
      "warp": "cylinder"
    }
  },
  "maillot": {
    "face": {
      "photo": "/mockups/maillot-face.webp",
      "zone": "/mockups/maillot-face-zone.png",
      "tint": "/mockups/maillot-face-tint.png",
      "width": 719,
      "height": 1100,
      "bbox": [
        203,
        271,
        546,
        985
      ],
      "warp": "none"
    }
  }
};
