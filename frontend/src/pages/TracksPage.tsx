import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../lib/api";
import { resolveMediaUrl } from "../lib/media";
import { demoTracks } from "../data/demo";
import { AudioPreviewPlayer } from "../components/AudioPreviewPlayer";
import {
  trackCategories,
  uncategorizedSubcategory,
  type TrackCategory,
  resolveTrackTaxonomyWithExplicit
} from "../data/categories";

type Track = {
  id: string;
  slug?: string;
  title: string;
  priceEur: string;
  coverUrl?: string | null;
  previewUrl?: string | null;
  description?: string;
  metadata?: {
    bpm?: number;
    key?: string;
    genre?: string;
    mood?: string;
    categoryId?: string;
    subcategoryId?: string;
  };
};

type DecoratedTrack = Track & {
  categoryId: string;
  categoryLabel: string;
  subcategoryId: string;
  subcategoryLabel: string;
};

type SortOption = "relevance" | "title-asc" | "price-asc" | "price-desc";

const coverFallback = "/images/cover-default.svg";

function parsePriceEur(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseSortOption(value: string | null): SortOption {
  if (value === "title-asc" || value === "price-asc" || value === "price-desc") {
    return value;
  }
  return "relevance";
}

export function TracksPage() {
  const [searchParams] = useSearchParams();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [taxonomyCategories, setTaxonomyCategories] = useState<TrackCategory[]>(trackCategories);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>(() => (searchParams.get("q") ?? "").trim());
  const [selectedCategory, setSelectedCategory] = useState<string>(
    () => (searchParams.get("category") ?? "all").trim() || "all"
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(
    () => (searchParams.get("subcategory") ?? "all").trim() || "all"
  );
  const [sortBy, setSortBy] = useState<SortOption>(() => parseSortOption(searchParams.get("sort")));

  useEffect(() => {
    api<{ tracks: Track[] }>("/api/tracks")
      .then((data) => setTracks(data.tracks))
      .catch((e) => {
        if (e instanceof ApiError) {
          setError(e.message);
          return;
        }
        setError("Nepodarilo sa načítať tracky.");
      });
  }, []);

  useEffect(() => {
    api<{ categories: TrackCategory[] }>("/api/tracks/taxonomy")
      .then((data) => {
        if (Array.isArray(data.categories) && data.categories.length) {
          setTaxonomyCategories(data.categories);
        }
      })
      .catch(() => {
        // fallback to static taxonomy
      });
  }, []);

  const fallbackTracks: Track[] = useMemo(
    () =>
      demoTracks.map((t) => ({
        id: t.id,
        slug: t.slug,
        title: t.title,
        priceEur: t.priceEur,
        coverUrl: t.coverUrl,
        previewUrl: t.previewUrl,
        description: t.description,
        metadata: { bpm: t.bpm, key: t.key, genre: t.genre, mood: t.mood }
      })),
    []
  );

  const dataSource = tracks.length ? tracks : fallbackTracks;

  const decoratedTracks = useMemo<DecoratedTrack[]>(
    () =>
      dataSource.map((track) => {
        const taxonomy = resolveTrackTaxonomyWithExplicit(
          track.metadata?.genre,
          track.metadata?.categoryId,
          track.metadata?.subcategoryId,
          taxonomyCategories
        );
        return {
          ...track,
          categoryId: taxonomy.categoryId,
          categoryLabel: taxonomy.categoryLabel,
          subcategoryId: taxonomy.subcategoryId,
          subcategoryLabel: taxonomy.subcategoryLabel
        };
      }),
    [dataSource, taxonomyCategories]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of decoratedTracks) {
      counts.set(track.categoryId, (counts.get(track.categoryId) ?? 0) + 1);
    }
    return counts;
  }, [decoratedTracks]);

  const subcategoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of decoratedTracks) {
      counts.set(track.subcategoryId, (counts.get(track.subcategoryId) ?? 0) + 1);
    }
    return counts;
  }, [decoratedTracks]);

  const categoryBlocks = useMemo<TrackCategory[]>(() => {
    const blocks = [...taxonomyCategories];
    const hasOther = blocks.some((category) => category.id === "other");
    if (categoryCounts.get("other") && !hasOther) {
      blocks.push({
        id: "other",
        label: "Iné",
        description: "Nezaradené alebo experimentálne beaty.",
        imageUrl: "/images/subcategories/other.svg",
        subcategories: [uncategorizedSubcategory]
      });
    }
    return blocks;
  }, [categoryCounts, taxonomyCategories]);

  const subcategoryOptions = useMemo(() => {
    const optionMap = new Map<string, { id: string; label: string; count: number }>();
    const sourceCategories =
      selectedCategory === "all"
        ? categoryBlocks
        : categoryBlocks.filter((category) => category.id === selectedCategory);

    for (const category of sourceCategories) {
      for (const subcategory of category.subcategories) {
        optionMap.set(subcategory.id, {
          id: subcategory.id,
          label: subcategory.label,
          count: subcategoryCounts.get(subcategory.id) ?? 0
        });
      }
    }

    if ((subcategoryCounts.get("other") ?? 0) > 0) {
      optionMap.set("other", {
        id: "other",
        label: uncategorizedSubcategory.label,
        count: subcategoryCounts.get("other") ?? 0
      });
    }

    return Array.from(optionMap.values())
      .filter((item) => item.count > 0 || item.id === selectedSubcategory)
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [categoryBlocks, selectedCategory, selectedSubcategory, subcategoryCounts]);

  useEffect(() => {
    if (selectedCategory === "all") return;
    if (!categoryBlocks.some((category) => category.id === selectedCategory)) {
      setSelectedCategory("all");
      setSelectedSubcategory("all");
    }
  }, [selectedCategory, categoryBlocks]);

  useEffect(() => {
    if (selectedSubcategory === "all") return;
    if (!subcategoryOptions.some((option) => option.id === selectedSubcategory)) {
      setSelectedSubcategory("all");
    }
  }, [selectedSubcategory, subcategoryOptions]);

  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return decoratedTracks.filter((track) => {
      if (selectedCategory !== "all" && track.categoryId !== selectedCategory) {
        return false;
      }
      if (selectedSubcategory !== "all" && track.subcategoryId !== selectedSubcategory) {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [
        track.title,
        track.metadata?.genre ?? "",
        track.categoryLabel,
        track.subcategoryLabel,
        track.metadata?.mood ?? ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [decoratedTracks, search, selectedCategory, selectedSubcategory]);

  const filteredAndSorted = useMemo(() => {
    const query = search.toLowerCase().trim();
    const list = [...filtered];
    if (sortBy === "title-asc") {
      list.sort((a, b) => a.title.localeCompare(b.title));
      return list;
    }
    if (sortBy === "price-asc") {
      list.sort((a, b) => parsePriceEur(a.priceEur) - parsePriceEur(b.priceEur));
      return list;
    }
    if (sortBy === "price-desc") {
      list.sort((a, b) => parsePriceEur(b.priceEur) - parsePriceEur(a.priceEur));
      return list;
    }
    if (!query) {
      return list;
    }
    const score = (track: DecoratedTrack): number => {
      const title = track.title.toLowerCase();
      const titleMatch = title.indexOf(query);
      if (titleMatch === 0) return 0;
      if (titleMatch > 0) return 20 + titleMatch;
      const genre = (track.metadata?.genre ?? "").toLowerCase();
      const genreMatch = genre.indexOf(query);
      if (genreMatch >= 0) return 120 + genreMatch;
      const mood = (track.metadata?.mood ?? "").toLowerCase();
      const moodMatch = mood.indexOf(query);
      if (moodMatch >= 0) return 220 + moodMatch;
      const taxonomy = `${track.categoryLabel} ${track.subcategoryLabel}`.toLowerCase();
      const taxonomyMatch = taxonomy.indexOf(query);
      if (taxonomyMatch >= 0) return 320 + taxonomyMatch;
      return 999;
    };
    list.sort((a, b) => {
      const scoreDiff = score(a) - score(b);
      if (scoreDiff !== 0) return scoreDiff;
      return a.title.localeCompare(b.title);
    });
    return list;
  }, [filtered, search, sortBy]);

  function handleCategoryPick(categoryId: string) {
    setSelectedCategory(categoryId);
    setSelectedSubcategory("all");
  }

  function resetFilters() {
    setSearch("");
    setSelectedCategory("all");
    setSelectedSubcategory("all");
    setSortBy("relevance");
  }

  return (
    <section className="page-card">
      <h2>Katalóg trackov</h2>
      <p>
        Rýchly výber: napíš názov, nastav kategóriu a hneď vidíš čisté výsledky v zozname.
      </p>
      <div className="catalog-toolbar">
        <input
          placeholder="Hľadať podľa názvu, žánru alebo moodu..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={selectedCategory} onChange={(e) => handleCategoryPick(e.target.value)}>
          <option value="all">Kategória: všetky ({decoratedTracks.length})</option>
          {categoryBlocks
            .filter((category) => (categoryCounts.get(category.id) ?? 0) > 0 || category.id === selectedCategory)
            .map((category) => (
              <option key={category.id} value={category.id}>
                Kategória: {category.label} ({categoryCounts.get(category.id) ?? 0})
              </option>
            ))}
        </select>
        <select value={selectedSubcategory} onChange={(e) => setSelectedSubcategory(e.target.value)}>
          <option value="all">Podkategória: všetky</option>
          {subcategoryOptions.map((option) => (
            <option key={option.id} value={option.id}>
              Podkategória: {option.label} ({option.count})
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)}>
          <option value="relevance">Zoradenie: relevantnosť</option>
          <option value="title-asc">Zoradenie: názov A-Z</option>
          <option value="price-asc">Zoradenie: cena od najnižšej</option>
          <option value="price-desc">Zoradenie: cena od najvyššej</option>
        </select>
        <button type="button" className="ghost" onClick={resetFilters}>
          Reset filtrov
        </button>
      </div>

      <div className="category-tabs catalog-quick-tabs">
        <button
          type="button"
          className={`category-chip ${selectedCategory === "all" ? "is-active" : ""}`}
          onClick={() => handleCategoryPick("all")}
        >
          Všetky
        </button>
        {categoryBlocks
          .filter((category) => (categoryCounts.get(category.id) ?? 0) > 0)
          .map((category) => (
            <button
              key={category.id}
              type="button"
              className={`category-chip ${selectedCategory === category.id ? "is-active" : ""}`}
              onClick={() => handleCategoryPick(category.id)}
            >
              {category.label}
            </button>
          ))}
      </div>

      {error && <p>{error}</p>}

      <p className="hint">
        Výsledky: {filteredAndSorted.length} z {decoratedTracks.length} | Kategória:{" "}
        {selectedCategory === "all"
          ? "Všetky"
          : categoryBlocks.find((category) => category.id === selectedCategory)?.label ?? "Všetky"}{" "}
        | Podkategória:{" "}
        {selectedSubcategory === "all"
          ? "Všetky"
          : subcategoryOptions.find((option) => option.id === selectedSubcategory)?.label ?? "Všetky"}
      </p>

      <div className="track-list track-quick-list">
        {!filteredAndSorted.length && (
          <article className="card">
            <h3>Nič sa nenašlo</h3>
            <p>Skús iný názov tracku, kategóriu alebo podkategóriu.</p>
          </article>
        )}
        {filteredAndSorted.map((track) => {
          const coverUrl = resolveMediaUrl(track.coverUrl) ?? coverFallback;
          const previewUrl = resolveMediaUrl(track.previewUrl);
          return (
            <article key={track.id} className="card track-list-item track-quick-item">
              <img className="track-cover track-list-cover track-quick-cover" src={coverUrl} alt={`${track.title} cover`} />
              <div className="track-list-main track-quick-main">
                <div className="track-list-head">
                  <h3>{track.title}</h3>
                  <p className="track-price">{parsePriceEur(track.priceEur).toFixed(2)} EUR</p>
                </div>
                <p className="track-meta">
                  {track.metadata?.genre ?? "Demo"} | {track.metadata?.bpm ?? "-"} BPM | {track.metadata?.key ?? "-"}{" "}
                  | {track.metadata?.mood ?? "Universal"}
                </p>
                <div className="track-badge-row">
                  <span className="track-badge">{track.categoryLabel}</span>
                  <span className="track-badge">{track.subcategoryLabel}</span>
                </div>
                {previewUrl ? <AudioPreviewPlayer src={previewUrl} /> : <p className="hint">Ukážka nie je dostupná.</p>}
                <div className="actions">
                  <Link className="btn small-btn" to={`/tracks/${track.slug || track.id}`}>
                    Detail a kúpiť
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
