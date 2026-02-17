import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL, api } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";
import { AudioPreviewPlayer } from "../../components/AudioPreviewPlayer";
import {
  trackCategories,
  uncategorizedSubcategory,
  resolveTrackTaxonomyWithExplicit,
  type TrackCategory
} from "../../data/categories";

type TrackRecord = {
  id: string;
  slug: string;
  title: string;
  priceEur: string;
  published: boolean;
  coverUrl?: string | null;
  previewUrl?: string | null;
  fileUrl: string;
  stripePaymentLink?: string | null;
  paypalPaymentLink?: string | null;
  metadata?: unknown;
};

type TrackMetadata = {
  bpm?: number;
  key?: string;
  genre?: string;
  mood?: string;
  license?: string;
  categoryId?: string;
  subcategoryId?: string;
};

type EditForm = {
  title: string;
  slug: string;
  priceEur: string;
  bpm: string;
  key: string;
  genre: string;
  mood: string;
  license: string;
  categoryId: string;
  subcategoryId: string;
  stripePaymentLink: string;
  paypalPaymentLink: string;
  published: boolean;
};

type PendingFiles = {
  cover: File | null;
  preview: File | null;
  file: File | null;
};

const emptyForm: EditForm = {
  title: "",
  slug: "",
  priceEur: "",
  bpm: "",
  key: "",
  genre: "",
  mood: "",
  license: "",
  categoryId: "",
  subcategoryId: "",
  stripePaymentLink: "",
  paypalPaymentLink: "",
  published: true
};

const defaultCategoryOptions: TrackCategory[] = [
  ...trackCategories,
  {
    id: "other",
    label: "Iné",
    description: "Nezaradené alebo experimentálne",
    imageUrl: "/images/subcategories/other.svg",
    subcategories: [uncategorizedSubcategory]
  }
];

function readMetadata(value: unknown): TrackMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const metadata = value as Record<string, unknown>;
  return {
    bpm: typeof metadata.bpm === "number" ? metadata.bpm : undefined,
    key: typeof metadata.key === "string" ? metadata.key : undefined,
    genre: typeof metadata.genre === "string" ? metadata.genre : undefined,
    mood: typeof metadata.mood === "string" ? metadata.mood : undefined,
    license: typeof metadata.license === "string" ? metadata.license : undefined,
    categoryId: typeof metadata.categoryId === "string" ? metadata.categoryId : undefined,
    subcategoryId: typeof metadata.subcategoryId === "string" ? metadata.subcategoryId : undefined
  };
}

function toForm(track: TrackRecord): EditForm {
  const metadata = readMetadata(track.metadata);
  return {
    title: track.title,
    slug: track.slug,
    priceEur: track.priceEur,
    bpm: metadata.bpm ? String(metadata.bpm) : "",
    key: metadata.key ?? "",
    genre: metadata.genre ?? "",
    mood: metadata.mood ?? "",
    license: metadata.license ?? "",
    categoryId: metadata.categoryId ?? "",
    subcategoryId: metadata.subcategoryId ?? "",
    stripePaymentLink: track.stripePaymentLink ?? "",
    paypalPaymentLink: track.paypalPaymentLink ?? "",
    published: track.published
  };
}

async function readApiError(res: Response): Promise<string> {
  const raw = await res.text();
  if (!raw) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(raw) as { error?: unknown };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error;
    }
  } catch {
    // ignore non-json
  }
  return raw;
}

export function AdminTracksPage() {
  const navigate = useNavigate();
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [form, setForm] = useState<EditForm>(emptyForm);
  const [pendingFiles, setPendingFiles] = useState<PendingFiles>({ cover: null, preview: null, file: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [categoryOptions, setCategoryOptions] = useState<TrackCategory[]>(defaultCategoryOptions);

  const selectedTrack = useMemo(
    () => tracks.find((track) => track.id === selectedTrackId) ?? null,
    [tracks, selectedTrackId]
  );
  const selectedTrackPreviewUrl = useMemo(
    () => resolveMediaUrl(selectedTrack?.previewUrl),
    [selectedTrack?.previewUrl]
  );

  const derivedTaxonomy = useMemo(
    () => resolveTrackTaxonomyWithExplicit(form.genre, form.categoryId, form.subcategoryId, categoryOptions),
    [form.genre, form.categoryId, form.subcategoryId, categoryOptions]
  );
  const activeCategoryId = form.categoryId || derivedTaxonomy.categoryId;
  const activeCategory =
    categoryOptions.find((category) => category.id === activeCategoryId) ?? categoryOptions[0];
  const subcategoryOptions = activeCategory?.subcategories ?? [uncategorizedSubcategory];
  const activeSubcategoryId =
    form.subcategoryId || (activeCategoryId === derivedTaxonomy.categoryId ? derivedTaxonomy.subcategoryId : "");

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const track of tracks) {
      const metadata = readMetadata(track.metadata);
      const taxonomy = resolveTrackTaxonomyWithExplicit(
        metadata.genre,
        metadata.categoryId,
        metadata.subcategoryId,
        categoryOptions
      );
      counts.set(taxonomy.categoryLabel, (counts.get(taxonomy.categoryLabel) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [tracks, categoryOptions]);

  async function loadTracks(preferredTrackId?: string) {
    setLoading(true);
    setError(null);
    try {
      const data = await api<{ tracks: TrackRecord[] }>("/api/admin/tracks");
      setTracks(data.tracks);
      const current =
        preferredTrackId && data.tracks.some((track) => track.id === preferredTrackId)
          ? preferredTrackId
          : selectedTrackId && data.tracks.some((track) => track.id === selectedTrackId)
            ? selectedTrackId
            : data.tracks[0]?.id ?? null;
      setSelectedTrackId(current);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nepodarilo sa načítať tracky.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTracks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api<{ categories: TrackCategory[] }>("/api/admin/categories")
      .then((data) => {
        if (Array.isArray(data.categories) && data.categories.length) {
          setCategoryOptions(data.categories);
        }
      })
      .catch(() => {
        setCategoryOptions(defaultCategoryOptions);
      });
  }, []);

  useEffect(() => {
    if (!selectedTrack) {
      setForm(emptyForm);
      return;
    }
    setForm(toForm(selectedTrack));
    setPendingFiles({ cover: null, preview: null, file: null });
  }, [selectedTrack?.id]);

  function setPendingFile(key: keyof PendingFiles, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setPendingFiles((prev) => ({ ...prev, [key]: file }));
  }

  async function saveTrack() {
    if (!selectedTrack) return;
    const title = form.title.trim();
    const slug = form.slug.trim();
    const price = Number(form.priceEur.trim());
    if (!title || !slug || !Number.isFinite(price) || price <= 0) {
      setMessage("Vyplň platný názov, slug a cenu.");
      return;
    }

    const fd = new FormData();
    fd.set("title", title);
    fd.set("slug", slug);
    fd.set("priceEur", String(price));
    fd.set("bpm", form.bpm.trim());
    fd.set("key", form.key.trim());
    fd.set("genre", form.genre.trim());
    fd.set("mood", form.mood.trim());
    fd.set("license", form.license.trim());
    fd.set("categoryId", activeCategoryId || "");
    fd.set("subcategoryId", activeSubcategoryId || "");
    fd.set("stripePaymentLink", form.stripePaymentLink.trim());
    fd.set("paypalPaymentLink", form.paypalPaymentLink.trim());
    fd.set("published", String(form.published));
    if (pendingFiles.cover) fd.set("cover", pendingFiles.cover);
    if (pendingFiles.preview) fd.set("preview", pendingFiles.preview);
    if (pendingFiles.file) fd.set("file", pendingFiles.file);

    setSaving(true);
    setMessage("Ukladám zmeny...");
    const res = await fetch(`${API_URL}/api/admin/tracks/${selectedTrack.id}`, {
      method: "PATCH",
      credentials: "include",
      body: fd
    });
    setSaving(false);

    if (!res.ok) {
      setMessage(await readApiError(res));
      return;
    }

    setMessage("Track bol aktualizovaný.");
    await loadTracks(selectedTrack.id);
  }

  return (
    <section className="page-card">
      <div className="actions">
        <button type="button" className="ghost" onClick={() => navigate(-1)}>
          Krok o stránku späť
        </button>
      </div>
      <h2>Správa trackov</h2>
      <p>
        Uprav parametre tracku, kategóriu/podkategóriu a voliteľne nahraj novú verziu hlavného súboru,
        preview alebo cover.
      </p>

      <div className="pill-row">
        {categoryStats.map(([label, count]) => (
          <span key={label} className="pill">
            {label}: {count}
          </span>
        ))}
      </div>

      {error && <p>{error}</p>}
      <div className="admin-layout">
        <div className="admin-orders-list admin-tracks-list">
          {loading && <p>Načítavam tracky...</p>}
          {!loading && !tracks.length && <p>Zatiaľ nie sú žiadne tracky.</p>}
          {tracks.map((track) => {
            const metadata = readMetadata(track.metadata);
            const taxonomy = resolveTrackTaxonomyWithExplicit(
              metadata.genre,
              metadata.categoryId,
              metadata.subcategoryId,
              categoryOptions
            );
            return (
              <button
                key={track.id}
                type="button"
                className={`admin-order-item admin-track-item ${track.id === selectedTrackId ? "is-active" : ""}`}
                onClick={() => setSelectedTrackId(track.id)}
              >
                <strong>{track.title}</strong>
                <span>{track.priceEur} EUR</span>
                <span>{taxonomy.categoryLabel}</span>
                <span className={`status ${track.published ? "status-paid" : "status-pending"}`}>
                  {track.published ? "published" : "draft"}
                </span>
              </button>
            );
          })}
        </div>

        <div className="admin-order-detail">
          {!selectedTrack && <p>Vyber track zo zoznamu.</p>}
          {selectedTrack && (
            <div className="form">
              <h3>{selectedTrack.title}</h3>
              <input
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Názov"
              />
              <input
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                placeholder="Slug"
              />
              <input
                type="number"
                step="0.01"
                value={form.priceEur}
                onChange={(e) => setForm((prev) => ({ ...prev, priceEur: e.target.value }))}
                placeholder="Cena EUR"
              />
              <input
                value={form.genre}
                onChange={(e) => setForm((prev) => ({ ...prev, genre: e.target.value }))}
                placeholder="Žáner"
              />
              <input
                value={form.mood}
                onChange={(e) => setForm((prev) => ({ ...prev, mood: e.target.value }))}
                placeholder="Nálada"
              />
              <div className="inline-row">
                <input
                  type="number"
                  value={form.bpm}
                  onChange={(e) => setForm((prev) => ({ ...prev, bpm: e.target.value }))}
                  placeholder="BPM"
                />
                <input
                  value={form.key}
                  onChange={(e) => setForm((prev) => ({ ...prev, key: e.target.value }))}
                  placeholder="Key"
                />
              </div>
              <select
                value={activeCategoryId}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    categoryId: e.target.value,
                    subcategoryId: ""
                  }))
                }
              >
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    Kategória: {category.label}
                  </option>
                ))}
              </select>
              <select
                value={activeSubcategoryId}
                onChange={(e) => setForm((prev) => ({ ...prev, subcategoryId: e.target.value }))}
              >
                {subcategoryOptions.map((subcategory) => (
                  <option key={subcategory.id} value={subcategory.id}>
                    Podkategória: {subcategory.label}
                  </option>
                ))}
              </select>
              <input
                value={form.license}
                onChange={(e) => setForm((prev) => ({ ...prev, license: e.target.value }))}
                placeholder="Licencia"
              />
              <input
                value={form.stripePaymentLink}
                onChange={(e) => setForm((prev) => ({ ...prev, stripePaymentLink: e.target.value }))}
                placeholder="Stripe payment link"
              />
              <input
                value={form.paypalPaymentLink}
                onChange={(e) => setForm((prev) => ({ ...prev, paypalPaymentLink: e.target.value }))}
                placeholder="PayPal payment link"
              />
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.published}
                  onChange={(e) => setForm((prev) => ({ ...prev, published: e.target.checked }))}
                />
                Publikovaný
              </label>

              <p className="hint">Aktuálny cover:</p>
              <img
                className="track-cover"
                src={resolveMediaUrl(selectedTrack.coverUrl) ?? "/images/cover-default.svg"}
                alt={`${selectedTrack.title} cover`}
              />

              <p className="hint">Aktuálny preview:</p>
              {selectedTrackPreviewUrl ? (
                <AudioPreviewPlayer src={selectedTrackPreviewUrl} />
              ) : (
                <p className="hint">Preview nie je nastavený.</p>
              )}

              <p className="hint">
                Aktuálny hlavný súbor:{" "}
                <a href={resolveMediaUrl(selectedTrack.fileUrl)} target="_blank" rel="noreferrer">
                  otvoriť
                </a>
              </p>

              <label className="hint">Nový cover (voliteľné)</label>
              <input type="file" accept="image/*" onChange={(e) => setPendingFile("cover", e)} />
              <label className="hint">Nový preview (voliteľné)</label>
              <input type="file" accept="audio/*" onChange={(e) => setPendingFile("preview", e)} />
              <label className="hint">Nová verzia hlavného tracku (voliteľné)</label>
              <input type="file" accept="audio/*" onChange={(e) => setPendingFile("file", e)} />

              <button type="button" onClick={saveTrack} disabled={saving}>
                {saving ? "Ukladám..." : "Uložiť zmeny"}
              </button>
              {message && <p>{message}</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
