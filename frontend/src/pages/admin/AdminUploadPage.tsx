import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL, api } from "../../lib/api";
import {
  trackCategories,
  uncategorizedSubcategory,
  resolveTrackTaxonomy,
  type TrackCategory
} from "../../data/categories";

type FileKey = "cover" | "preview" | "file";

type UploadFiles = {
  cover: File | null;
  preview: File | null;
  file: File | null;
};

const MAX_MB = 50;
const MAX_BYTES = MAX_MB * 1024 * 1024;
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function createSlug(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminUploadPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<UploadFiles>({ cover: null, preview: null, file: null });
  const [dragOver, setDragOver] = useState<Record<FileKey, boolean>>({
    cover: false,
    preview: false,
    file: false
  });
  const [form, setForm] = useState({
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
  });

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const previewInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [categoryOptions, setCategoryOptions] = useState<TrackCategory[]>(defaultCategoryOptions);

  const totalBytes = useMemo(
    () => (files.cover?.size ?? 0) + (files.preview?.size ?? 0) + (files.file?.size ?? 0),
    [files]
  );
  const derivedTaxonomy = useMemo(() => resolveTrackTaxonomy(form.genre, categoryOptions), [form.genre, categoryOptions]);
  const activeCategoryId = form.categoryId || derivedTaxonomy.categoryId;
  const activeCategory =
    categoryOptions.find((category) => category.id === activeCategoryId) ?? categoryOptions[0];
  const activeSubcategoryOptions = activeCategory?.subcategories ?? [uncategorizedSubcategory];
  const activeSubcategoryId =
    form.subcategoryId || (activeCategoryId === derivedTaxonomy.categoryId ? derivedTaxonomy.subcategoryId : "");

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

  function setFile(key: FileKey, file: File | null) {
    if (!file) {
      setFiles((prev) => ({ ...prev, [key]: null }));
      return;
    }
    if (file.size > MAX_BYTES) {
      setMessage(`Súbor ${file.name} je väčší ako ${MAX_MB} MB.`);
      return;
    }
    const isImage = key === "cover" && file.type.startsWith("image/");
    const isAudio = (key === "preview" || key === "file") && file.type.startsWith("audio/");
    if (!isImage && !isAudio) {
      setMessage(`Nesprávny typ súboru pre pole ${key}.`);
      return;
    }
    setMessage("");
    setFiles((prev) => ({ ...prev, [key]: file }));
  }

  function handleInputChange(key: FileKey, e: ChangeEvent<HTMLInputElement>) {
    setFile(key, e.target.files?.[0] ?? null);
  }

  function handleDrop(key: FileKey, e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver((prev) => ({ ...prev, [key]: false }));
    setFile(key, e.dataTransfer.files?.[0] ?? null);
  }

  function onDragOver(key: FileKey, e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver((prev) => ({ ...prev, [key]: true }));
  }

  function onDragLeave(key: FileKey) {
    setDragOver((prev) => ({ ...prev, [key]: false }));
  }

  async function onSubmit() {
    const title = form.title.trim();
    const slug = form.slug.trim();
    const priceRaw = form.priceEur.trim();
    const price = Number(priceRaw);
    const mainFile = files.file ?? fileInputRef.current?.files?.[0] ?? null;

    const missing: string[] = [];
    if (!title) missing.push("title");
    if (!slug) missing.push("slug");
    if (!priceRaw || !Number.isFinite(price) || price <= 0) missing.push("cenu");
    if (!mainFile) missing.push("hlavný audio súbor");

    if (missing.length) {
      setMessage(`Chýba povinné pole: ${missing.join(", ")}.`);
      return;
    }
    if (!mainFile) {
      setMessage("Chýba povinné pole: hlavný audio súbor.");
      return;
    }

    const fd = new FormData();
    fd.set("title", title);
    fd.set("slug", slug);
    fd.set("priceEur", String(price));
    fd.set("bpm", form.bpm);
    fd.set("key", form.key);
    fd.set("genre", form.genre);
    fd.set("mood", form.mood);
    fd.set("license", form.license);
    fd.set("categoryId", form.categoryId || activeCategoryId || "");
    fd.set("subcategoryId", form.subcategoryId || activeSubcategoryId || "");
    fd.set("stripePaymentLink", form.stripePaymentLink);
    fd.set("paypalPaymentLink", form.paypalPaymentLink);
    fd.set("published", String(form.published));
    if (files.cover) fd.set("cover", files.cover);
    if (files.preview) fd.set("preview", files.preview);
    fd.set("file", mainFile);

    setUploading(true);
    setMessage("Nahrávam track...");
    const res = await fetch(`${API_URL}/api/admin/tracks`, {
      method: "POST",
      credentials: "include",
      body: fd
    });
    setUploading(false);

    if (!res.ok) {
      setMessage(await res.text());
      return;
    }
    setMessage("Track bol uložený.");
    setForm({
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
    });
    setFiles({ cover: null, preview: null, file: null });
    if (coverInputRef.current) coverInputRef.current.value = "";
    if (previewInputRef.current) previewInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <section>
      <div className="actions">
        <button type="button" className="ghost" onClick={() => navigate(-1)}>
          Krok o stránku späť
        </button>
      </div>
      <h2>Pridať track</h2>
      <div className="form">
        <input
          name="title"
          placeholder="Názov"
          required
          value={form.title}
          onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
        />
        <div className="inline-row">
          <input
            name="slug"
            placeholder="Slug"
            required
            value={form.slug}
            onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
          />
          <button type="button" onClick={() => setForm((p) => ({ ...p, slug: createSlug(p.title) }))}>
            Auto slug
          </button>
        </div>
        <input
          name="priceEur"
          type="number"
          step="0.01"
          placeholder="Cena EUR"
          required
          value={form.priceEur}
          onChange={(e) => setForm((p) => ({ ...p, priceEur: e.target.value }))}
        />
        <input
          name="bpm"
          type="number"
          placeholder="BPM"
          value={form.bpm}
          onChange={(e) => setForm((p) => ({ ...p, bpm: e.target.value }))}
        />
        <input
          name="key"
          placeholder="Key"
          value={form.key}
          onChange={(e) => setForm((p) => ({ ...p, key: e.target.value }))}
        />
        <input
          name="genre"
          placeholder="Žáner"
          value={form.genre}
          onChange={(e) => setForm((p) => ({ ...p, genre: e.target.value }))}
        />
        <input
          name="mood"
          placeholder="Nálada (mood)"
          value={form.mood}
          onChange={(e) => setForm((p) => ({ ...p, mood: e.target.value }))}
        />
        <select
          name="categoryId"
          value={activeCategoryId}
          onChange={(e) =>
            setForm((p) => ({
              ...p,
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
          name="subcategoryId"
          value={activeSubcategoryId}
          onChange={(e) => setForm((p) => ({ ...p, subcategoryId: e.target.value }))}
        >
          {activeSubcategoryOptions.map((subcategory) => (
            <option key={subcategory.id} value={subcategory.id}>
              Podkategória: {subcategory.label}
            </option>
          ))}
        </select>
        <input
          name="license"
          placeholder="Licencia"
          value={form.license}
          onChange={(e) => setForm((p) => ({ ...p, license: e.target.value }))}
        />
        <input
          name="stripePaymentLink"
          placeholder="Stripe payment link (voliteľné)"
          value={form.stripePaymentLink}
          onChange={(e) => setForm((p) => ({ ...p, stripePaymentLink: e.target.value }))}
        />
        <input
          name="paypalPaymentLink"
          placeholder="PayPal payment link (voliteľné)"
          value={form.paypalPaymentLink}
          onChange={(e) => setForm((p) => ({ ...p, paypalPaymentLink: e.target.value }))}
        />

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm((p) => ({ ...p, published: e.target.checked }))}
          />
          Publikovať hneď
        </label>

        <div
          className={`dropzone ${dragOver.cover ? "is-dragover" : ""}`}
          onDrop={(e) => handleDrop("cover", e)}
          onDragOver={(e) => onDragOver("cover", e)}
          onDragLeave={() => onDragLeave("cover")}
          onClick={() => coverInputRef.current?.click()}
        >
          <strong>Cover image (voliteľné)</strong>
          <p>Drag and drop alebo klikni pre výber súboru</p>
          <small>{files.cover ? `${files.cover.name} | ${formatBytes(files.cover.size)}` : "Bez súboru"}</small>
          <input
            ref={coverInputRef}
            name="cover"
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => handleInputChange("cover", e)}
          />
        </div>

        <div
          className={`dropzone ${dragOver.preview ? "is-dragover" : ""}`}
          onDrop={(e) => handleDrop("preview", e)}
          onDragOver={(e) => onDragOver("preview", e)}
          onDragLeave={() => onDragLeave("preview")}
          onClick={() => previewInputRef.current?.click()}
        >
          <strong>Preview audio (voliteľné)</strong>
          <p>Drag and drop alebo klikni pre výber súboru</p>
          <small>
            {files.preview ? `${files.preview.name} | ${formatBytes(files.preview.size)}` : "Bez súboru"}
          </small>
          <input
            ref={previewInputRef}
            name="preview"
            type="file"
            accept="audio/*"
            hidden
            onChange={(e) => handleInputChange("preview", e)}
          />
        </div>

        <div
          className={`dropzone required ${dragOver.file ? "is-dragover" : ""}`}
          onDrop={(e) => handleDrop("file", e)}
          onDragOver={(e) => onDragOver("file", e)}
          onDragLeave={() => onDragLeave("file")}
          onClick={() => fileInputRef.current?.click()}
        >
          <strong>Hlavný track súbor (povinný)</strong>
          <p>Drag and drop alebo klikni pre výber súboru</p>
          <small>{files.file ? `${files.file.name} | ${formatBytes(files.file.size)}` : "Bez súboru"}</small>
          <input
            ref={fileInputRef}
            name="file"
            type="file"
            accept="audio/*"
            hidden
            required
            onChange={(e) => handleInputChange("file", e)}
          />
        </div>

        <p className="hint">Veľkosť jedného súboru max {MAX_MB} MB. Aktuálne nahrané: {formatBytes(totalBytes)}</p>
        <button type="button" onClick={onSubmit} disabled={uploading}>
          {uploading ? "Upload prebieha..." : "Uložiť"}
        </button>
      </div>
      {message && <p>{message}</p>}
    </section>
  );
}
