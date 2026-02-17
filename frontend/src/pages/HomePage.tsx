import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../lib/api";
import { resolveMediaUrl } from "../lib/media";
import { producerHighlights, valuePills } from "../data/demo";
import { AudioPreviewPlayer } from "../components/AudioPreviewPlayer";
import {
  trackCategories,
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
  description?: string | null;
  metadata?: {
    bpm?: number;
    key?: string;
    genre?: string;
    mood?: string;
    categoryId?: string;
    subcategoryId?: string;
  } | null;
};

const coverFallback = "/images/cover-default.svg";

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
  const [loadingTracks, setLoadingTracks] = useState(true);
  const [tracksError, setTracksError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<{ tracks: Track[] }>("/api/tracks")
      .then((data) => {
        if (cancelled) return;
        setTracks(data.tracks);
        setTracksError(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError) {
          setTracksError(error.message);
        } else {
          setTracksError("Nepodarilo sa načítať featured tracky.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingTracks(false);
        }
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

  const featuredTracks = useMemo(() => tracks.slice(0, 4), [tracks]);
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
    if (populated.length) {
      return populated.slice(0, 6);
    }
    return categoriesWithCounts.slice(0, 6);
  }, [tracks, taxonomyCategories]);

  return (
    <section className="home-wrap">
      <div className="hero hero-grid">
        <div className="hero-copy">
          <p className="tag">BEATSTORE ESHOP</p>
          <h1>Originálne beaty pre rap, drill a modern pop projekty.</h1>
          <p>
            Predávaj a nakupuj tracky s okamžitým odomknutím downloadu. Každý beat má prehrateľnú
            ukážku, jasnú licenciu a pripravený checkout.
          </p>
          <div className="actions">
            <Link to="/tracks" className="btn">
              Vypočuť katalóg
            </Link>
            <Link to="/account/profile" className="btn ghost">
              Môj profil
            </Link>
          </div>
        </div>
        <div className="hero-media">
          <img src="/images/hero-studio.svg" alt="Beat producer studio setup" className="hero-image" />
        </div>
      </div>

      <div className="pill-row">
        {valuePills.map((pill) => (
          <span key={pill} className="pill">
            {pill}
          </span>
        ))}
      </div>

      <div className="section-head">
        <h2>Kategórie</h2>
        <Link to="/tracks">Otvoriť katalóg</Link>
      </div>
      <div className="home-category-strip">
        {categoryHighlights.map((category) => (
          <Link
            key={category.id}
            to={`/tracks?category=${encodeURIComponent(category.id)}`}
            className="home-category-card"
          >
            <img src={resolveTaxonomyImage(category.imageUrl)} alt={`${category.label} kategória`} />
            <div className="home-category-overlay">
              <strong>{category.label}</strong>
              <small>{formatTrackCountLabel(category.count)}</small>
            </div>
          </Link>
        ))}
      </div>

      <div className="section-head">
        <h2>Odporúčané tracky</h2>
        <Link to="/tracks">Zobraziť všetky tracky</Link>
      </div>
      <div className="grid home-featured-grid">
        {loadingTracks && (
          <article className="card">
            <p>Načítavam reálne tracky...</p>
          </article>
        )}
        {!loadingTracks && tracksError && (
          <article className="card">
            <p>{tracksError}</p>
          </article>
        )}
        {!loadingTracks && !tracksError && !featuredTracks.length && (
          <article className="card">
            <h3>Zatiaľ nie sú publikované tracky</h3>
            <p>Publikuj track v admine a automaticky sa zobrazí aj na domovskej stránke.</p>
          </article>
        )}
        {!loadingTracks &&
          !tracksError &&
          featuredTracks.map((track) => {
            const coverUrl = resolveMediaUrl(track.coverUrl) ?? coverFallback;
            const previewUrl = resolveMediaUrl(track.previewUrl);
            return (
              <article key={track.id} className="card track-card">
                <img className="track-cover" src={coverUrl} alt={`${track.title} cover`} />
                <h3>{track.title}</h3>
                <p>{track.metadata?.genre ?? "Beat"}</p>
                <p>{track.priceEur} EUR</p>
                <small>
                  {track.metadata?.bpm ?? "-"} BPM | {track.metadata?.key ?? "-"} |{" "}
                  {track.metadata?.mood ?? "Universal"}
                </small>
                {track.description ? <p>{track.description}</p> : null}
                {previewUrl ? (
                  <AudioPreviewPlayer src={previewUrl} />
                ) : (
                  <p className="hint">Ukážka nie je dostupná.</p>
                )}
                <Link to={`/tracks/${track.slug || track.id}`}>Otvoriť detail</Link>
              </article>
            );
          })}
      </div>

      <div className="section-head">
        <h2>Prečo tento beatstore</h2>
      </div>
      <div className="why-grid">
        {producerHighlights.map((item) => (
          <article key={item.id} className="card why-card">
            <div className="why-head">
              <span className="why-icon" aria-hidden="true">
                {item.icon}
              </span>
              <h3>{item.title}</h3>
            </div>
            <p>{item.body}</p>
          </article>
        ))}
      </div>

      <div className="cta-banner">
        <div>
          <h3>Chceš custom beat na mieru?</h3>
          <p>
            Pošli referenciu, BPM, tonalitu a vibe. Spätne dostaneš demo ukážku a kalkuláciu ceny.
          </p>
        </div>
        <Link to="/contact" className="btn">
          Kontaktovať producenta
        </Link>
      </div>
    </section>
  );
}
