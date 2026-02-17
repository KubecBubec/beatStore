import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL, api } from "../../lib/api";
import { resolveMediaUrl } from "../../lib/media";
import type { TrackCategory } from "../../data/categories";

type AddCategoryForm = {
  label: string;
  description: string;
  imageUrl: string;
  imageFile: File | null;
};

type EditCategoryForm = {
  label: string;
  description: string;
  imageUrl: string;
  imageFile: File | null;
};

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

function resolveCategoryImage(url: string): string {
  if (url.startsWith("/uploads/")) {
    return resolveMediaUrl(url) ?? url;
  }
  return url;
}

export function AdminCategoriesPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<TrackCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [deleteTargetCategoryId, setDeleteTargetCategoryId] = useState<string>("");
  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [addForm, setAddForm] = useState<AddCategoryForm>({
    label: "",
    description: "",
    imageUrl: "",
    imageFile: null
  });
  const [editForm, setEditForm] = useState<EditCategoryForm>({
    label: "",
    description: "",
    imageUrl: "",
    imageFile: null
  });

  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId]
  );

  async function loadCategories(preferredCategoryId?: string) {
    setLoading(true);
    try {
      const data = await api<{ categories: TrackCategory[] }>("/api/admin/categories");
      setCategories(data.categories);
      const nextSelected =
        preferredCategoryId && data.categories.some((category) => category.id === preferredCategoryId)
          ? preferredCategoryId
          : selectedCategoryId && data.categories.some((category) => category.id === selectedCategoryId)
            ? selectedCategoryId
            : data.categories[0]?.id ?? null;
      setSelectedCategoryId(nextSelected);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Nepodarilo sa načítať kategórie.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedCategory) {
      setEditForm({ label: "", description: "", imageUrl: "", imageFile: null });
      return;
    }
    setEditForm({
      label: selectedCategory.label,
      description: selectedCategory.description,
      imageUrl: selectedCategory.imageUrl,
      imageFile: null
    });
    const possibleDeleteTarget =
      categories.find((category) => category.id !== selectedCategory.id && category.id !== "other")?.id ?? "";
    setDeleteTargetCategoryId(possibleDeleteTarget);
  }, [selectedCategory?.id, categories]);

  async function addCategory() {
    const label = addForm.label.trim();
    if (!label) {
      setMessage("Názov kategórie je povinný.");
      return;
    }

    setSaving(true);
    const fd = new FormData();
    fd.set("label", label);
    fd.set("description", addForm.description.trim());
    fd.set("imageUrl", addForm.imageUrl.trim());
    if (addForm.imageFile) fd.set("categoryImage", addForm.imageFile);

    const res = await fetch(`${API_URL}/api/admin/categories`, {
      method: "POST",
      credentials: "include",
      body: fd
    });
    setSaving(false);
    if (!res.ok) {
      setMessage(await readApiError(res));
      return;
    }
    const body = (await res.json()) as { categoryId?: string };
    setAddForm({ label: "", description: "", imageUrl: "", imageFile: null });
    setMessage("Kategória bola pridaná.");
    await loadCategories(body.categoryId);
  }

  async function saveCategory() {
    if (!selectedCategory) return;
    const label = editForm.label.trim();
    if (!label) {
      setMessage("Názov kategórie je povinný.");
      return;
    }

    setSaving(true);
    const fd = new FormData();
    fd.set("label", label);
    fd.set("description", editForm.description.trim());
    fd.set("imageUrl", editForm.imageUrl.trim());
    if (editForm.imageFile) fd.set("categoryImage", editForm.imageFile);

    const res = await fetch(`${API_URL}/api/admin/categories/${selectedCategory.id}`, {
      method: "PATCH",
      credentials: "include",
      body: fd
    });
    setSaving(false);
    if (!res.ok) {
      setMessage(await readApiError(res));
      return;
    }
    setMessage("Kategória bola aktualizovaná.");
    await loadCategories(selectedCategory.id);
  }

  async function removeCategory() {
    if (!selectedCategory) return;
    if (selectedCategory.id === "other") {
      setMessage("Kategória 'other' sa nedá odstrániť.");
      return;
    }
    const hasSubcategories = selectedCategory.subcategories.length > 0;
    if (hasSubcategories && !deleteTargetCategoryId) {
      setMessage("Vyber cieľovú kategóriu pre presun podkategórií.");
      return;
    }

    setSaving(true);
    const res = await fetch(`${API_URL}/api/admin/categories/${selectedCategory.id}`, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetCategoryId: deleteTargetCategoryId || undefined })
    });
    setSaving(false);
    if (!res.ok) {
      setMessage(await readApiError(res));
      return;
    }
    setMessage("Kategória bola odstránená.");
    await loadCategories();
  }

  async function moveSubcategory(sourceCategoryId: string, subcategoryId: string) {
    const targetCategoryId = moveTargets[subcategoryId];
    if (!targetCategoryId || targetCategoryId === sourceCategoryId) {
      setMessage("Vyber inú cieľovú kategóriu.");
      return;
    }

    setSaving(true);
    const res = await fetch(
      `${API_URL}/api/admin/categories/${sourceCategoryId}/subcategories/${subcategoryId}/move`,
      {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetCategoryId })
      }
    );
    setSaving(false);
    if (!res.ok) {
      setMessage(await readApiError(res));
      return;
    }
    setMessage("Podkategória bola presunutá.");
    await loadCategories(sourceCategoryId);
  }

  return (
    <section className="page-card">
      <div className="actions">
        <button type="button" className="ghost" onClick={() => navigate(-1)}>
          Krok o stránku späť
        </button>
      </div>
      <h2>Správa kategórií</h2>
      <p>
        Môžeš pridať alebo odstrániť kategóriu, upraviť popis a obrázok kategórie a presúvať
        podkategórie medzi kategóriami.
      </p>
      {message && <p>{message}</p>}

      <article className="page-card">
        <h3>Pridať kategóriu</h3>
        <div className="form">
          <input
            value={addForm.label}
            onChange={(e) => setAddForm((prev) => ({ ...prev, label: e.target.value }))}
            placeholder="Názov kategórie"
          />
          <input
            value={addForm.description}
            onChange={(e) => setAddForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Popis kategórie"
          />
          <input
            value={addForm.imageUrl}
            onChange={(e) => setAddForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
            placeholder="URL obrázku (voliteľné)"
          />
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setAddForm((prev) => ({ ...prev, imageFile: e.target.files?.[0] ?? null }))}
          />
          <button type="button" onClick={addCategory} disabled={saving}>
            {saving ? "Ukladám..." : "Pridať kategóriu"}
          </button>
        </div>
      </article>

      <div className="admin-layout">
        <div className="admin-orders-list">
          {loading && <p>Načítavam kategórie...</p>}
          {!loading &&
            categories.map((category) => (
              <button
                key={category.id}
                className={`admin-order-item ${selectedCategoryId === category.id ? "is-active" : ""}`}
                type="button"
                onClick={() => setSelectedCategoryId(category.id)}
              >
                <img
                  className="category-thumb"
                  src={resolveCategoryImage(category.imageUrl || "/images/cover-default.svg")}
                  alt={`${category.label} obrázok`}
                />
                <strong>{category.label}</strong>
                <span>{category.id}</span>
                <span>{category.subcategories.length} podkategórií</span>
              </button>
            ))}
        </div>

        <div className="admin-order-detail">
          {!selectedCategory && <p>Vyber kategóriu zo zoznamu.</p>}
          {selectedCategory && (
            <div className="form">
              <h3>Upraviť kategóriu: {selectedCategory.label}</h3>
              <img
                className="category-preview-full"
                src={resolveCategoryImage(editForm.imageUrl || "/images/cover-default.svg")}
                alt={`${selectedCategory.label} náhľad`}
              />
              <input
                value={editForm.label}
                onChange={(e) => setEditForm((prev) => ({ ...prev, label: e.target.value }))}
                placeholder="Názov"
              />
              <input
                value={editForm.description}
                onChange={(e) => setEditForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Popis"
              />
              <input
                value={editForm.imageUrl}
                onChange={(e) => setEditForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                placeholder="URL obrázku"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setEditForm((prev) => ({ ...prev, imageFile: e.target.files?.[0] ?? null }))}
              />

              <button type="button" onClick={saveCategory} disabled={saving}>
                {saving ? "Ukladám..." : "Uložiť kategóriu"}
              </button>

              <h4>Presun podkategórií</h4>
              {!selectedCategory.subcategories.length && <p>V tejto kategórii nie sú podkategórie.</p>}
              {selectedCategory.subcategories.map((subcategory) => (
                <div key={subcategory.id} className="inline-row">
                  <span className="pill">{subcategory.label}</span>
                  <select
                    value={moveTargets[subcategory.id] ?? ""}
                    onChange={(e) =>
                      setMoveTargets((prev) => ({
                        ...prev,
                        [subcategory.id]: e.target.value
                      }))
                    }
                  >
                    <option value="">Vyber cieľovú kategóriu</option>
                    {categories
                      .filter((category) => category.id !== selectedCategory.id)
                      .map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.label}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => void moveSubcategory(selectedCategory.id, subcategory.id)}
                    disabled={saving}
                  >
                    Presunúť
                  </button>
                </div>
              ))}

              <h4>Odstrániť kategóriu</h4>
              <p className="hint">
                Pri odstránení sa podkategórie presunú do zvolenej cieľovej kategórie.
              </p>
              <select
                value={deleteTargetCategoryId}
                onChange={(e) => setDeleteTargetCategoryId(e.target.value)}
              >
                <option value="">Vyber cieľovú kategóriu</option>
                {categories
                  .filter((category) => category.id !== selectedCategory.id)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
              </select>
              <button type="button" className="ghost" onClick={removeCategory} disabled={saving}>
                Odstrániť kategóriu
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
