import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { logPaymentEvent } from "../services/order-service.js";

export const ordersRouter = Router();

function resolveTrackFilePath(fileUrl: string): string {
  const normalized = fileUrl.replace(/\\/g, "/");
  const relativePath = normalized.startsWith("/uploads/")
    ? normalized.slice("/uploads/".length)
    : normalized.replace(/^\/+/, "");
  const uploadsRoot = path.resolve(config.uploads.dir);
  const absolute = path.resolve(uploadsRoot, relativePath);
  if (!absolute.startsWith(uploadsRoot)) {
    throw new Error("Invalid track file path");
  }
  return absolute;
}

ordersRouter.get("/me/orders", requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { buyerEmail: req.session.user!.email },
      include: { items: { include: { track: true } }, downloads: true },
      orderBy: { createdAt: "desc" }
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get("/download/:token", async (req, res, next) => {
  try {
    const record = await prisma.downloadToken.findUnique({
      where: { token: req.params.token },
      include: { order: { include: { items: { include: { track: true } } } } }
    });
    if (!record) {
      res.status(404).json({ error: "Invalid token" });
      return;
    }
    if (record.expiresAt < new Date()) {
      res.status(410).json({ error: "Token expired" });
      return;
    }
    if (record.downloadCount >= record.maxDownloads) {
      res.status(429).json({ error: "Download limit reached" });
      return;
    }

    const track = record.order.items[0]?.track;
    if (!track) {
      res.status(404).json({ error: "Track file not found" });
      return;
    }

    await prisma.downloadToken.update({
      where: { id: record.id },
      data: { downloadCount: { increment: 1 } }
    });

    await logPaymentEvent({
      eventType: "download.used",
      provider: "system",
      orderId: record.order.id,
      trackId: track.id,
      status: "ok",
      payload: { tokenId: record.id }
    });

    const absoluteFile = resolveTrackFilePath(track.fileUrl);
    if (!fs.existsSync(absoluteFile)) {
      res.status(404).json({ error: "Track file not found on server" });
      return;
    }
    res.download(absoluteFile);
  } catch (err) {
    next(err);
  }
});
