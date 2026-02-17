import { Order, PaymentProvider, Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { hashPayload, randomToken } from "../utils/crypto.js";

export async function logPaymentEvent(params: {
  eventType: string;
  provider: string;
  orderId?: string;
  trackId?: string;
  status: string;
  payload?: unknown;
}): Promise<void> {
  await prisma.paymentEvent.create({
    data: {
      eventType: params.eventType,
      provider: params.provider,
      orderId: params.orderId,
      trackId: params.trackId,
      status: params.status,
      payloadHash: params.payload ? hashPayload(params.payload) : undefined,
      meta: params.payload as Prisma.InputJsonValue | undefined
    }
  });
}

export async function createPendingOrder(input: {
  buyerEmail: string;
  trackId: string;
  priceEur: Prisma.Decimal | string;
  provider: PaymentProvider;
}): Promise<Order> {
  return prisma.order.create({
    data: {
      buyerEmail: input.buyerEmail,
      paymentProvider: input.provider,
      totalEur: input.priceEur,
      currency: "EUR",
      items: {
        create: [{ trackId: input.trackId, unitPrice: input.priceEur }]
      }
    }
  });
}

export async function markOrderPaidIdempotent(
  orderId: string,
  paymentRef: string
): Promise<{ alreadyPaid: boolean; order: Order }> {
  const existing = await prisma.order.findUnique({ where: { id: orderId } });
  if (!existing) {
    throw new Error("Order not found");
  }
  if (existing.status === "paid") {
    return { alreadyPaid: true, order: existing };
  }
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { status: "paid", paymentRef }
  });
  return { alreadyPaid: false, order };
}

export async function ensureDownloadToken(orderId: string): Promise<string> {
  const existing = await prisma.downloadToken.findFirst({ where: { orderId } });
  if (existing) {
    return existing.token;
  }
  const token = randomToken(32);
  await prisma.downloadToken.create({
    data: {
      orderId,
      token,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      maxDownloads: 3
    }
  });
  return token;
}
