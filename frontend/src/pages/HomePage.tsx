import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Gauge, BadgeCheck, ShieldCheck, Crown } from "lucide-react";
import { api } from "../lib/api";
import { resolveMediaUrl } from "../lib/media";
import { producerHighlights, valuePills } from "../data/demo";
import { TrackCatalog } from "../components/TrackCatalog";
import {
  trackCategories,
  type TrackCategory,
  resolveTrackTaxonomyWithExplicit
} from "../data/categories";

type Track = {
  id: string;
  metadata?: {
    genre?: string;
    categoryId?: string;
    subcategoryId?: string;
  } | null;
};

const whyIconById: Record<string, LucideIcon> = {
  quality: Gauge,
  license: BadgeCheck,
  delivery: ShieldCheck,
  exclusive: Crown
};

function resolveTaxonomyImage(url: string): string {
  if (url.startsWith("/uploads/")) {
    return resolveMediaUrl(url) ?? url;
  }
  return url;
}

function formatTrackCountLabel(count: number): string {
  return count === 1 ? "1 track" : `${count} trackov`;
}

export function HomePage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [taxonomyCategories, setTaxonomyCategories] = useState<TrackCategory[]>(trackCategories);

  useEffect(() => {
    let cancelled = false;
    api<{ tracks: Track[] }>("/api/tracks")
      .then((data) => {
        if (!cancelled) setTracks(data.tracks);
      })
      .catch(() => {
        if (!cancelled) setTracks([]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    api<{ categories: TrackCategory[] }>("/api/tracks/taxonomy")
      .then((data) => {
        if (Array.isArray(data.categories) && data.categories.length) {
          setTaxonomyCategories(data.categories);
        }
      })
      .catch(() => {
        // keep static fallback taxonomy
      });
  }, []);

  const categoryHighlights = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of tracks) {
      const taxonomy = resolveTrackTaxonomyWithExplicit(
        track.metadata?.genre,
        track.metadata?.categoryId,
        track.metadata?.subcategoryId,
        taxonomyCategories
      );
      counts.set(taxonomy.categoryId, (counts.get(taxonomy.categoryId) ?? 0) + 1);
    }

    const categoriesWithCounts = taxonomyCategories
      .map((category) => ({
        ...category,
        count: counts.get(category.id) ?? 0
      }))
      .sort((a, b) => {
        const countDiff = b.count - a.count;
        if (countDiff !== 0) return countDiff;
        return a.label.localeCompare(b.label);
      });

    const populated = categoriesWithCounts.filter((category) => category.count > 0);
    if (populated.length) return populated.slice(0, 6);
    return categoriesWithCounts.slice(0, 6);
  }, [tracks, taxonomyCategories]);

  return (
    <section className="home-wrap">
      <div className="section-head" data-reveal>
        <div className="section-head-copy">
          <span className="section-kicker">Explore</span>
          <h2>Kategorie</h2>
        </div>
      </div>
      <div className="home-category-strip" data-reveal>
        {categoryHighlights.map((category) => (
          <Link
            key={category.id}
            to={`/?category=${encodeURIComponent(category.id)}#track-catalog`}
            className="home-category-card"
          >
            <img src={resolveTaxonomyImage(category.imageUrl)} alt={`${category.label} kategoria`} />
            <div className="home-category-overlay">
              <strong>{category.label}</strong>
              <small>{formatTrackCountLabel(category.count)}</small>
            </div>
          </Link>
        ))}
      </div>

      <TrackCatalog id="track-catalog" />

      <div className="pill-row" data-reveal>
        {valuePills.map((pill) => (
          <span key={pill} className="pill">
            {pill}
          </span>
        ))}
      </div>

      <div className="section-head" data-reveal>
        <div className="section-head-copy">
          <span className="section-kicker">Why us</span>
          <h2>Preco tento beatstore</h2>
        </div>
      </div>
      <div className="why-grid">
        {producerHighlights.map((item) => {
          const Icon = whyIconById[item.id] ?? ShieldCheck;
          return (
            <article key={item.id} className="card why-card" data-reveal>
              <div className="why-head">
                <span className="why-icon" aria-hidden="true">
                  <Icon size={18} strokeWidth={2.1} />
                </span>
                <h3>{item.title}</h3>
              </div>
              <p>{item.body}</p>
            </article>
          );
        })}
      </div>

      <div className="cta-banner" data-reveal>
        <div>
          <h3>Chces custom beat na mieru?</h3>
          <p>Posli referenciu, BPM, tonalitu a vibe. Spatne dostanes demo ukazku a kalkulaciu ceny.</p>
        </div>
        <Link to="/contact" className="btn">
          Kontaktovat producenta
        </Link>
      </div>
    </section>
  );
}
