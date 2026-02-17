import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { readCategories } from "../services/category-service.js";

export const tracksRouter = Router();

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

function toPublicTrack<
  T extends {
    id: string;
    slug: string;
    title: string;
    priceEur: unknown;
    currency: string;
    coverUrl: string | null;
    previewUrl: string | null;
    metadata: unknown;
    published: boolean;
    createdAt: Date;
    updatedAt: Date;
  }
>(track: T) {
  return {
    id: track.id,
    slug: track.slug,
    title: track.title,
    priceEur: track.priceEur,
    currency: track.currency,
    coverUrl: track.coverUrl,
    previewUrl: track.previewUrl ? `/api/tracks/${track.id}/preview` : null,
    metadata: track.metadata,
    published: track.published,
    createdAt: track.createdAt,
    updatedAt: track.updatedAt
  };
}

tracksRouter.get("/", async (_req, res, next) => {
  try {
    const tracks = await prisma.track.findMany({
      where: { published: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        slug: true,
        title: true,
        priceEur: true,
        currency: true,
        coverUrl: true,
        previewUrl: true,
        metadata: true,
        published: true,
        createdAt: true,
        updatedAt: true
      }
    });
    res.json({ tracks: tracks.map(toPublicTrack) });
  } catch (err) {
    next(err);
  }
});

tracksRouter.get("/taxonomy", async (_req, res, next) => {
  try {
    const categories = await readCategories();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

tracksRouter.get("/:id/preview", async (req, res, next) => {
  try {
    const trackId = String(req.params.id ?? "");
    const track = await prisma.track.findFirst({
      where: { OR: [{ id: trackId }, { slug: trackId }] },
      select: { id: true, published: true, previewUrl: true }
    });
    if (!track || !track.published) {
      res.status(404).json({ error: "Track not found" });
      return;
    }
    if (!track.previewUrl) {
      res.status(404).json({ error: "Preview not available" });
      return;
    }
    const absolutePath = resolveUploadAbsolutePath(track.previewUrl);
    streamAudioInline(req, res, absolutePath);
  } catch (err) {
    next(err);
  }
});

tracksRouter.get("/:id", async (req, res, next) => {
  try {
    const trackId = String(req.params.id ?? "");
    const track = await prisma.track.findFirst({
      where: { OR: [{ id: trackId }, { slug: trackId }] },
      select: {
        id: true,
        slug: true,
        title: true,
        priceEur: true,
        currency: true,
        coverUrl: true,
        previewUrl: true,
        metadata: true,
        published: true,
        createdAt: true,
        updatedAt: true
      }
    });
    if (!track || (!track.published && !req.session.user)) {
      res.status(404).json({ error: "Track not found" });
      return;
    }
    res.json({ track: toPublicTrack(track) });
  } catch (err) {
    next(err);
  }
});
