export type TrackSubcategory = {
  id: string;
  label: string;
  description: string;
  imageUrl: string;
  genreAliases: string[];
};

export type TrackCategory = {
  id: string;
  label: string;
  description: string;
  imageUrl: string;
  subcategories: TrackSubcategory[];
};

export const trackCategories: TrackCategory[] = [
  {
    id: "urban",
    label: "Urban",
    description: "Tvrdší rapový sound, moderné beaty a punch groove.",
    imageUrl: "/images/subcategories/trap.svg",
    subcategories: [
      {
        id: "trap",
        label: "Trap",
        description: "808, hats roll, dark melódie",
        imageUrl: "/images/subcategories/trap.svg",
        genreAliases: ["trap"]
      },
      {
        id: "drill",
        label: "Drill",
        description: "Agresívny rytmus, sliding bassy",
        imageUrl: "/images/subcategories/drill.svg",
        genreAliases: ["drill", "uk drill", "ny drill"]
      },
      {
        id: "boom-bap",
        label: "Boom Bap",
        description: "Klasický hip-hopový feeling",
        imageUrl: "/images/subcategories/boom-bap.svg",
        genreAliases: ["boom bap", "boombap", "hip hop", "hip-hop", "rap"]
      }
    ]
  },
  {
    id: "melodic",
    label: "Melodic",
    description: "Spevavé a atmosférické beaty pre vokálne projekty.",
    imageUrl: "/images/subcategories/rnb.svg",
    subcategories: [
      {
        id: "rnb",
        label: "R&B",
        description: "Warm keys, smooth groove",
        imageUrl: "/images/subcategories/rnb.svg",
        genreAliases: ["r&b", "rnb", "soul", "neo soul", "neosoul"]
      },
      {
        id: "pop",
        label: "Pop",
        description: "Catchy aranže, radio-ready",
        imageUrl: "/images/subcategories/pop.svg",
        genreAliases: ["pop", "dance pop", "indie pop"]
      },
      {
        id: "afro",
        label: "Afro",
        description: "Percussive vibe, summer energy",
        imageUrl: "/images/subcategories/afro.svg",
        genreAliases: ["afro", "afrobeats", "afrobeat", "amapiano"]
      }
    ]
  },
  {
    id: "electronic",
    label: "Electronic",
    description: "Klubové a elektronické produkcie s moderným mixom.",
    imageUrl: "/images/subcategories/house.svg",
    subcategories: [
      {
        id: "house",
        label: "House",
        description: "4x4 groove a tanečný drive",
        imageUrl: "/images/subcategories/house.svg",
        genreAliases: ["house", "tech house", "deep house"]
      },
      {
        id: "edm",
        label: "EDM",
        description: "Festivalový sound a silné dropy",
        imageUrl: "/images/subcategories/edm.svg",
        genreAliases: ["edm", "future bass", "electro", "dance"]
      },
      {
        id: "lofi",
        label: "Lo-Fi",
        description: "Dusty texture a chill atmosféra",
        imageUrl: "/images/subcategories/lofi.svg",
        genreAliases: ["lofi", "lo-fi", "chillhop", "chill"]
      }
    ]
  }
];

export const uncategorizedSubcategory: TrackSubcategory = {
  id: "other",
  label: "Iné",
  description: "Nezaradené alebo experiment",
  imageUrl: "/images/subcategories/other.svg",
  genreAliases: []
};

function normalize(value?: string): string {
  return (value ?? "").toLowerCase().trim();
}

export function findCategoryById(
  categoryId?: string,
  categories: TrackCategory[] = trackCategories
): TrackCategory | undefined {
  if (!categoryId) return undefined;
  return categories.find((category) => category.id === categoryId);
}

export function resolveTrackTaxonomy(genre?: string, categories: TrackCategory[] = trackCategories): {
  categoryId: string;
  categoryLabel: string;
  subcategoryId: string;
  subcategoryLabel: string;
} {
  const normalized = normalize(genre);
  for (const category of categories) {
    for (const subcategory of category.subcategories) {
      const found = subcategory.genreAliases.some((alias) => {
        const normalizedAlias = normalize(alias);
        return (
          normalized === normalizedAlias ||
          normalized.includes(normalizedAlias) ||
          normalizedAlias.includes(normalized)
        );
      });
      if (found) {
        return {
          categoryId: category.id,
          categoryLabel: category.label,
          subcategoryId: subcategory.id,
          subcategoryLabel: subcategory.label
        };
      }
    }
  }

  return {
    categoryId: "other",
    categoryLabel: "Iné",
    subcategoryId: uncategorizedSubcategory.id,
    subcategoryLabel: uncategorizedSubcategory.label
  };
}

export function resolveTrackTaxonomyWithExplicit(
  genre?: string,
  explicitCategoryId?: string,
  explicitSubcategoryId?: string,
  categories: TrackCategory[] = trackCategories
): {
  categoryId: string;
  categoryLabel: string;
  subcategoryId: string;
  subcategoryLabel: string;
} {
  if (explicitCategoryId) {
    if (explicitCategoryId === "other") {
      return {
        categoryId: "other",
        categoryLabel: "Iné",
        subcategoryId: explicitSubcategoryId || uncategorizedSubcategory.id,
        subcategoryLabel: uncategorizedSubcategory.label
      };
    }
    const explicitCategory = findCategoryById(explicitCategoryId, categories);
    if (explicitCategory) {
      const explicitSubcategory = explicitCategory.subcategories.find(
        (subcategory) => subcategory.id === explicitSubcategoryId
      );
      if (explicitSubcategory) {
        return {
          categoryId: explicitCategory.id,
          categoryLabel: explicitCategory.label,
          subcategoryId: explicitSubcategory.id,
          subcategoryLabel: explicitSubcategory.label
        };
      }
      return {
        categoryId: explicitCategory.id,
        categoryLabel: explicitCategory.label,
        subcategoryId: explicitCategory.subcategories[0]?.id ?? uncategorizedSubcategory.id,
        subcategoryLabel: explicitCategory.subcategories[0]?.label ?? uncategorizedSubcategory.label
      };
    }
  }

  const normalized = normalize(genre);
  for (const category of categories) {
    for (const subcategory of category.subcategories) {
      const found = subcategory.genreAliases.some((alias) => {
        const normalizedAlias = normalize(alias);
        return (
          normalized === normalizedAlias ||
          normalized.includes(normalizedAlias) ||
          normalizedAlias.includes(normalized)
        );
      });
      if (found) {
        return {
          categoryId: category.id,
          categoryLabel: category.label,
          subcategoryId: subcategory.id,
          subcategoryLabel: subcategory.label
        };
      }
    }
  }

  return {
    categoryId: "other",
    categoryLabel: "Iné",
    subcategoryId: uncategorizedSubcategory.id,
    subcategoryLabel: uncategorizedSubcategory.label
  };
}
