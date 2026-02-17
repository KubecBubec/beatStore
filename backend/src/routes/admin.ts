import fs from "node:fs";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { config } from "../config.js";
import { requireAdmin } from "../middleware/auth.js";
import { prisma } from "../db.js";
import { logPaymentEvent } from "../services/order-service.js";
import {
  makeCategoryId,
  readCategories,
  writeCategories,
  type CategoryRecord,
  type CategorySubcategory
} from "../services/category-service.js";

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, file, cb) => {
      if (file.fieldname === "cover") cb(null, path.join(config.uploads.dir, "covers"));
      else if (file.fieldname === "preview") cb(null, path.join(config.uploads.dir, "previews"));
      else if (file.fieldname === "categoryImage" || file.fieldname === "subcategoryImage") {
        cb(null, path.join(config.uploads.dir, "categories"));
      }
      else cb(null, path.join(config.uploads.dir, "files"));
    },
    filename: (_req, file, cb) => {
      const suffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      const ext = path.extname(file.originalname);
      cb(null, `${file.fieldname}-${suffix}${ext}`);
    }
  }),
  limits: { fileSize: 50 * 1024 * 1024 }
});

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const hasOwn = (obj: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(obj, key);

function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function parseMetadataForCreate(body: Record<string, unknown>): Record<string, unknown> {
  const metadata: Record<string, unknown> = {};
  const bpmRaw = String(body.bpm ?? "").trim();
  const bpm = Number(bpmRaw);
  if (bpmRaw && Number.isFinite(bpm) && bpm > 0) {
    metadata.bpm = Math.round(bpm);
  }

  const stringFields = ["key", "genre", "mood", "license", "categoryId", "subcategoryId"] as const;
  for (const field of stringFields) {
    const raw = String(body[field] ?? "").trim();
    if (raw) {
      metadata[field] = raw;
    }
  }

  return metadata;
}

function mergeMetadataForUpdate(
  body: Record<string, unknown>,
  currentMetadata: Record<string, unknown>
): Record<string, unknown> {
  const metadata: Record<string, unknown> = { ...currentMetadata };
  const stringFields = ["key", "genre", "mood", "license", "categoryId", "subcategoryId"] as const;

  if (hasOwn(body, "bpm")) {
    const raw = String(body.bpm ?? "").trim();
    if (!raw) {
      delete metadata.bpm;
    } else {
      const bpm = Number(raw);
      if (!Number.isFinite(bpm) || bpm <= 0) {
        throw new Error("Invalid BPM value");
      }
      metadata.bpm = Math.round(bpm);
    }
  }

  for (const field of stringFields) {
    if (!hasOwn(body, field)) continue;
    const raw = String(body[field] ?? "").trim();
    if (!raw) {
      delete metadata[field];
    } else {
      metadata[field] = raw;
    }
  }

  return metadata;
}

function normalizeText(value: unknown): string {
  return String(value ?? "").trim();
}

function toJsonSafe<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, nestedValue) =>
      typeof nestedValue === "bigint" ? nestedValue.toString() : nestedValue
    )
  ) as T;
}

function findCategory(categories: CategoryRecord[], categoryId: string): CategoryRecord | undefined {
  return categories.find((category) => category.id === categoryId);
}

function resolveUploadAbsolutePath(uploadUrl: string): string {
  const normalized = uploadUrl.replace(/\\/g, "/");
  const relativePath = normalized.startsWith("/uploads/")
    ? normalized.slice("/uploads/".length)
    : normalized.replace(/^\/+/, "");
  const uploadsRoot = path.resolve(config.uploads.dir);
  const absolutePath = path.resolve(uploadsRoot, relativePath);
  if (!absolutePath.startsWith(uploadsRoot)) {
    throw new Error("Invalid upload path");
  }
  return absolutePath;
}

function streamAudioInline(req: Request, res: Response, absolutePath: string) {
  if (!fs.existsSync(absolutePath)) {
    res.status(404).json({ error: "Preview file not found" });
    return;
  }
  const stat = fs.statSync(absolutePath);
  const totalSize = stat.size;
  const rangeHeader = req.headers.range;

  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", "inline");
  res.type(path.extname(absolutePath));

  if (!rangeHeader) {
    res.status(200);
    res.setHeader("Content-Length", totalSize);
    fs.createReadStream(absolutePath).pipe(res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
  if (!match) {
    res.status(416).setHeader("Content-Range", `bytes */${totalSize}`);
    res.end();
    return;
  }

  const startRaw = match[1];
  const endRaw = match[2];
  let start = startRaw ? Number.parseInt(startRaw, 10) : Number.NaN;
  let end = endRaw ? Number.parseInt(endRaw, 10) : Number.NaN;

  if (Number.isNaN(start)) {
    const suffixLength = end;
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      res.status(416).setHeader("Content-Range", `bytes */${totalSize}`);
      res.end();
      return;
    }
    start = Math.max(totalSize - suffixLength, 0);
    end = totalSize - 1;
  } else {
    if (!Number.isFinite(end) || end >= totalSize) {
      end = totalSize - 1;
    }
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
    res.status(416).setHeader("Content-Range", `bytes */${totalSize}`);
    res.end();
    return;
  }

  const chunkSize = end - start + 1;
  res.status(206);
  res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
  res.setHeader("Content-Length", chunkSize);
  fs.createReadStream(absolutePath, { start, end }).pipe(res);
}

adminRouter.get("/categories", async (_req, res, next) => {
  try {
    const categories = await readCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/categories", upload.single("categoryImage"), async (req, res, next) => {
  try {
    const label = normalizeText(req.body.label);
    const description = normalizeText(req.body.description);
    if (!label) {
      res.status(400).json({ error: "Category label is required" });
      return;
    }

    const categories = await readCategories();
    const requestedId = normalizeText(req.body.id);
    const id = requestedId || makeCategoryId(label);
    if (categories.some((category) => category.id === id)) {
      res.status(409).json({ error: "Category ID already exists" });
      return;
    }

    const imageFile = req.file;
    const imageUrl =
      imageFile?.filename
        ? `/uploads/categories/${imageFile.filename}`
        : normalizeText(req.body.imageUrl) || "/images/subcategories/other.svg";

    categories.push({
      id,
      label,
      description,
      imageUrl,
      subcategories: []
    });
    await writeCategories(categories);
    res.status(201).json({ categoryId: id, categories });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch("/categories/:id", upload.single("categoryImage"), async (req, res, next) => {
  try {
    const categoryId = String(req.params.id ?? "").trim();
    const categories = await readCategories();
    const category = findCategory(categories, categoryId);
    if (!category) {
      res.status(404).json({ error: "Category not found" });
      return;
    }

    const label = normalizeText(req.body.label);
    const description = normalizeText(req.body.description);
    const imageUrl = normalizeText(req.body.imageUrl);
    if (label) {
      category.label = label;
    }
    if (hasOwn(req.body as Record<string, unknown>, "description")) {
      category.description = description;
    }
    if (req.file?.filename) {
      category.imageUrl = `/uploads/categories/${req.file.filename}`;
    } else if (hasOwn(req.body as Record<string, unknown>, "imageUrl")) {
      category.imageUrl = imageUrl || category.imageUrl;
    }

    await writeCategories(categories);
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete("/categories/:id", async (req, res, next) => {
  try {
    const categoryId = String(req.params.id ?? "").trim();
    const targetCategoryId = normalizeText(req.body.targetCategoryId);
    const categories = await readCategories();
    const sourceIndex = categories.findIndex((category) => category.id === categoryId);
    if (sourceIndex < 0) {
      res.status(404).json({ error: "Category not found" });
      return;
    }
    if (categoryId === "other") {
      res.status(409).json({ error: "Default 'other' category cannot be removed" });
      return;
    }

    const source = categories[sourceIndex];
    if (source.subcategories.length) {
      if (!targetCategoryId) {
        res.status(400).json({ error: "targetCategoryId is required to move subcategories" });
        return;
      }
      if (targetCategoryId === categoryId) {
        res.status(400).json({ error: "targetCategoryId must be different" });
        return;
      }
      const target = findCategory(categories, targetCategoryId);
      if (!target) {
        res.status(404).json({ error: "Target category not found" });
        return;
      }
      target.subcategories.push(...source.subcategories);
    }

    categories.splice(sourceIndex, 1);
    await writeCategories(categories);
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  "/categories/:categoryId/subcategories/:subcategoryId/move",
  async (req, res, next) => {
    try {
      const categoryId = String(req.params.categoryId ?? "").trim();
      const subcategoryId = String(req.params.subcategoryId ?? "").trim();
      const targetCategoryId = normalizeText(req.body.targetCategoryId);
      if (!targetCategoryId) {
        res.status(400).json({ error: "targetCategoryId is required" });
        return;
      }
      if (targetCategoryId === categoryId) {
        res.status(400).json({ error: "Source and target category must be different" });
        return;
      }

      const categories = await readCategories();
      const sourceCategory = findCategory(categories, categoryId);
      const targetCategory = findCategory(categories, targetCategoryId);
      if (!sourceCategory || !targetCategory) {
        res.status(404).json({ error: "Category not found" });
        return;
      }

      const sourceIndex = sourceCategory.subcategories.findIndex((sub) => sub.id === subcategoryId);
      if (sourceIndex < 0) {
        res.status(404).json({ error: "Subcategory not found" });
        return;
      }

      const subcategory: CategorySubcategory = sourceCategory.subcategories[sourceIndex];
      sourceCategory.subcategories.splice(sourceIndex, 1);
      targetCategory.subcategories.push(subcategory);

      await writeCategories(categories);
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get("/tracks", async (_req, res, next) => {
  try {
    const tracks = await prisma.track.findMany({
      orderBy: { createdAt: "desc" }
    });
    const payload = tracks.map((track) => ({
      ...track,
      previewUrl: track.previewUrl ? `/api/admin/tracks/${track.id}/preview` : null,
      fileUrl: `/api/admin/tracks/${track.id}/file`
    }));
    res.json({ tracks: payload });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/tracks/:id/preview", async (req, res, next) => {
  try {
    const trackId = String(req.params.id ?? "");
    const track = await prisma.track.findUnique({
      where: { id: trackId },
      select: { previewUrl: true }
    });
    if (!track?.previewUrl) {
      res.status(404).json({ error: "Preview not found" });
      return;
    }
    const absolutePath = resolveUploadAbsolutePath(track.previewUrl);
    streamAudioInline(req, res, absolutePath);
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/tracks/:id/file", async (req, res, next) => {
  try {
    const trackId = String(req.params.id ?? "");
    const track = await prisma.track.findUnique({
      where: { id: trackId },
      select: { title: true, slug: true, fileUrl: true }
    });
    if (!track) {
      res.status(404).json({ error: "Track not found" });
      return;
    }
    const absolutePath = resolveUploadAbsolutePath(track.fileUrl);
    if (!fs.existsSync(absolutePath)) {
      res.status(404).json({ error: "Track file not found" });
      return;
    }
    const extension = path.extname(absolutePath);
    const baseName = (track.slug || track.title || "track").replace(/[^a-z0-9-_]+/gi, "-");
    res.download(absolutePath, `${baseName}${extension || ".wav"}`);
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  "/tracks",
  upload.fields([
    { name: "cover", maxCount: 1 },
    { name: "preview", maxCount: 1 },
    { name: "file", maxCount: 1 }
  ]),
  async (req, res, next) => {
    try {
      const title = String(req.body.title ?? "").trim();
      const slug = String(req.body.slug ?? "").trim();
      const priceEur = Number(req.body.priceEur ?? "0");

      if (!title || !slug || !Number.isFinite(priceEur) || priceEur <= 0) {
        res.status(400).json({ error: "title, slug, priceEur are required" });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]>;
      const cover = files?.cover?.[0];
      const preview = files?.preview?.[0];
      const fullFile = files?.file?.[0];
      if (!fullFile) {
        res.status(400).json({ error: "Main track file is required" });
        return;
      }

      const metadata = parseMetadataForCreate(req.body as Record<string, unknown>);
      const created = await prisma.track.create({
        data: {
          title,
          slug,
          priceEur: priceEur.toFixed(2),
          currency: "EUR",
          coverUrl: cover ? `/uploads/covers/${cover.filename}` : null,
          previewUrl: preview ? `/uploads/previews/${preview.filename}` : null,
          fileUrl: `/uploads/files/${fullFile.filename}`,
          stripePaymentLink: req.body.stripePaymentLink || null,
          paypalPaymentLink: req.body.paypalPaymentLink || null,
          published: String(req.body.published ?? "true") === "true",
          metadata: Object.keys(metadata).length ? (metadata as Prisma.InputJsonValue) : undefined
        }
      });

      await logPaymentEvent({
        eventType: "admin.track.create",
        provider: "system",
        trackId: created.id,
        status: "ok",
        payload: { admin: req.session.user?.email, trackId: created.id }
      });

      res.status(201).json({ track: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  "/tracks/:id",
  upload.fields([
    { name: "cover", maxCount: 1 },
    { name: "preview", maxCount: 1 },
    { name: "file", maxCount: 1 }
  ]),
  async (req, res, next) => {
    try {
      const trackId = String(req.params.id ?? "");
      const existing = await prisma.track.findUnique({ where: { id: trackId } });
      if (!existing) {
        res.status(404).json({ error: "Track not found" });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const files = req.files as Record<string, Express.Multer.File[]>;
      const cover = files?.cover?.[0];
      const preview = files?.preview?.[0];
      const fullFile = files?.file?.[0];

      const updateData: Prisma.TrackUpdateInput = {};
      if (hasOwn(body, "title")) {
        const title = String(body.title ?? "").trim();
        if (!title) {
          res.status(400).json({ error: "title cannot be empty" });
          return;
        }
        updateData.title = title;
      }

      if (hasOwn(body, "slug")) {
        const slug = String(body.slug ?? "").trim();
        if (!slug) {
          res.status(400).json({ error: "slug cannot be empty" });
          return;
        }
        updateData.slug = slug;
      }

      if (hasOwn(body, "priceEur")) {
        const price = Number(String(body.priceEur ?? "").trim());
        if (!Number.isFinite(price) || price <= 0) {
          res.status(400).json({ error: "priceEur must be a positive number" });
          return;
        }
        updateData.priceEur = price.toFixed(2);
      }

      if (hasOwn(body, "published")) {
        updateData.published = String(body.published) === "true";
      }

      if (hasOwn(body, "stripePaymentLink")) {
        const stripePaymentLink = String(body.stripePaymentLink ?? "").trim();
        updateData.stripePaymentLink = stripePaymentLink || null;
      }

      if (hasOwn(body, "paypalPaymentLink")) {
        const paypalPaymentLink = String(body.paypalPaymentLink ?? "").trim();
        updateData.paypalPaymentLink = paypalPaymentLink || null;
      }

      if (cover) updateData.coverUrl = `/uploads/covers/${cover.filename}`;
      if (preview) updateData.previewUrl = `/uploads/previews/${preview.filename}`;
      if (fullFile) updateData.fileUrl = `/uploads/files/${fullFile.filename}`;

      const currentMetadata = asObject(existing.metadata);
      const nextMetadata = mergeMetadataForUpdate(body, currentMetadata);
      updateData.metadata = Object.keys(nextMetadata).length
        ? (nextMetadata as Prisma.InputJsonValue)
        : Prisma.JsonNull;

      const updated = await prisma.track.update({
        where: { id: trackId },
        data: updateData
      });

      await logPaymentEvent({
        eventType: "admin.track.update",
        provider: "system",
        trackId: updated.id,
        status: "ok",
        payload: { admin: req.session.user?.email, trackId: updated.id, fields: Object.keys(updateData) }
      });

      res.json({ track: updated });
    } catch (err) {
      if (err instanceof Error && err.message === "Invalid BPM value") {
        res.status(400).json({ error: err.message });
        return;
      }
      next(err);
    }
  }
);

adminRouter.get("/orders", async (req, res, next) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const provider = typeof req.query.provider === "string" ? req.query.provider : undefined;

    const orders = await prisma.order.findMany({
      where: {
        status: status as
          | "pending"
          | "paid"
          | "expired"
          | "failed"
          | undefined,
        paymentProvider: provider as "paypal" | "stripe" | "solana" | undefined
      },
      include: {
        items: { include: { track: true } },
        solanaQuote: true,
        downloads: true,
        paymentEvents: {
          orderBy: { createdAt: "desc" },
          take: 25
        }
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });
    res.json({ orders: toJsonSafe(orders) });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/orders/:id/logs", async (req, res, next) => {
  try {
    const orderId = String(req.params.id ?? "");
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { track: true } },
        solanaQuote: true,
        downloads: true,
        paymentEvents: { orderBy: { createdAt: "desc" }, take: 200 }
      }
    });

    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    const trackId = order.items[0]?.trackId;
    const relatedTrackEvents = trackId
      ? await prisma.paymentEvent.findMany({
          where: { trackId, orderId: null },
          orderBy: { createdAt: "desc" },
          take: 100
        })
      : [];

    res.json(
      toJsonSafe({ order, logs: { orderEvents: order.paymentEvents, relatedTrackEvents } })
    );
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/logs/payment-events", async (req, res, next) => {
  try {
    const provider = typeof req.query.provider === "string" ? req.query.provider : undefined;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const events = await prisma.paymentEvent.findMany({
      where: {
        provider: provider || undefined,
        status: status || undefined
      },
      orderBy: { createdAt: "desc" },
      take: 500
    });
    res.json({ events: toJsonSafe(events) });
  } catch (err) {
    next(err);
  }
});
