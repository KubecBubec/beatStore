import fs from "node:fs";
import path from "node:path";

export type CategorySubcategory = {
  id: string;
  label: string;
  description: string;
  imageUrl: string;
  genreAliases: string[];
};

export type CategoryRecord = {
  id: string;
  label: string;
  description: string;
  imageUrl: string;
  subcategories: CategorySubcategory[];
};

const defaultCategories: CategoryRecord[] = [
  {
    id: "urban",
    label: "Urban",
    description: "Tvrdsi rapovy sound, modern beaty a punch groove.",
    imageUrl: "/images/subcategories/trap.svg",
    subcategories: [
      {
        id: "trap",
        label: "Trap",
        description: "808, hats roll, dark melodie",
        imageUrl: "/images/subcategories/trap.svg",
        genreAliases: ["trap"]
      },
      {
        id: "drill",
        label: "Drill",
        description: "Agresivny rytmus, sliding bassy",
        imageUrl: "/images/subcategories/drill.svg",
        genreAliases: ["drill", "uk drill", "ny drill"]
      },
      {
        id: "boom-bap",
        label: "Boom Bap",
        description: "Klasicky hip-hopovy feeling",
        imageUrl: "/images/subcategories/boom-bap.svg",
        genreAliases: ["boom bap", "boombap", "hip hop", "hip-hop", "rap"]
      }
    ]
  },
  {
    id: "melodic",
    label: "Melodic",
    description: "Spevave a atmosfericke beaty pre vocalne projekty.",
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
        description: "Catchy aranze, radio-ready",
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
    description: "Klubove a elektronicke produkcie s modernym mixom.",
    imageUrl: "/images/subcategories/house.svg",
    subcategories: [
      {
        id: "house",
        label: "House",
        description: "4x4 groove a tanecny drive",
        imageUrl: "/images/subcategories/house.svg",
        genreAliases: ["house", "tech house", "deep house"]
      },
      {
        id: "edm",
        label: "EDM",
        description: "Festivalovy sound a silne dropy",
        imageUrl: "/images/subcategories/edm.svg",
        genreAliases: ["edm", "future bass", "electro", "dance"]
      },
      {
        id: "lofi",
        label: "Lo-Fi",
        description: "Dusty texture a chill atmosfera",
        imageUrl: "/images/subcategories/lofi.svg",
        genreAliases: ["lofi", "lo-fi", "chillhop", "chill"]
      }
    ]
  },
  {
    id: "other",
    label: "Ine",
    description: "Nezaradene alebo experimentalne beaty.",
    imageUrl: "/images/subcategories/other.svg",
    subcategories: [
      {
        id: "other",
        label: "Ine",
        description: "Nezaradene alebo experiment",
        imageUrl: "/images/subcategories/other.svg",
        genreAliases: []
      }
    ]
  }
];

function categoriesFilePath() {
  const explicit = process.env.CATEGORY_STORE_FILE;
  if (explicit && explicit.trim()) {
    return path.resolve(explicit.trim());
  }
  const direct = path.resolve("data", "categories.json");
  const nested = path.resolve("backend", "data", "categories.json");
  if (fs.existsSync(direct) || !fs.existsSync(nested)) {
    return direct;
  }
  return nested;
}

function ensureCategoryShape(data: unknown): CategoryRecord[] {
  if (!Array.isArray(data)) {
    return defaultCategories;
  }
  const sanitized = data
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const source = item as Partial<CategoryRecord>;
      const subcategories = Array.isArray(source.subcategories)
        ? source.subcategories
            .filter((sub) => sub && typeof sub === "object")
            .map((sub) => {
              const s = sub as Partial<CategorySubcategory>;
              return {
                id: String(s.id ?? ""),
                label: String(s.label ?? ""),
                description: String(s.description ?? ""),
                imageUrl: String(s.imageUrl ?? ""),
                genreAliases: Array.isArray(s.genreAliases)
                  ? s.genreAliases.map((alias) => String(alias)).filter(Boolean)
                  : []
              };
            })
            .filter((sub) => sub.id && sub.label)
        : [];

      return {
        id: String(source.id ?? ""),
        label: String(source.label ?? ""),
        description: String(source.description ?? ""),
        imageUrl: String(source.imageUrl ?? ""),
        subcategories
      };
    })
    .filter((category) => category.id && category.label);

  return sanitized.length ? sanitized : defaultCategories;
}

async function ensureCategoriesFileExists(): Promise<string> {
  const filePath = categoriesFilePath();
  const dir = path.dirname(filePath);
  await fs.promises.mkdir(dir, { recursive: true });
  if (!fs.existsSync(filePath)) {
    await fs.promises.writeFile(filePath, JSON.stringify(defaultCategories, null, 2), "utf8");
  }
  return filePath;
}

export async function readCategories(): Promise<CategoryRecord[]> {
  const filePath = await ensureCategoriesFileExists();
  try {
    const raw = await fs.promises.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return ensureCategoryShape(parsed);
  } catch {
    return defaultCategories;
  }
}

export async function writeCategories(categories: CategoryRecord[]): Promise<void> {
  const filePath = await ensureCategoriesFileExists();
  const payload = ensureCategoryShape(categories);
  await fs.promises.writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
}

export function makeCategoryId(text: string): string {
  const normalized = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || `category-${Date.now()}`;
}
