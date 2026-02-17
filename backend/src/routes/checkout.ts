import { PaymentProvider, Prisma } from "@prisma/client";
import { Router } from "express";
import Stripe from "stripe";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import {
  LAMPORTS_PER_SOL,
  createInvoiceWallet,
  eurToLamports,
  getBalanceLamportsAcrossNetworks,
  getBalanceLamports,
  getSolPriceEur,
  sweepToMainWallet
} from "../solana/service.js";
import {
  createPendingOrder,
  ensureDownloadToken,
  logPaymentEvent,
  markOrderPaidIdempotent
} from "../services/order-service.js";

const stripe = config.stripe.secretKey ? new Stripe(config.stripe.secretKey) : null;
const paypalBase =
  config.paypal.mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const quoteMaxAgeMs = config.solana.quoteMaxAgeHours * 60 * 60 * 1000;

function createQuoteExpiry(base = Date.now()) {
  return new Date(base + config.solana.quoteTtlMinutes * 60 * 1000);
}

function lamportsToSol(lamports: number): number {
  return lamports / LAMPORTS_PER_SOL;
}

async function getTrackById(trackId: string) {
  const track = await prisma.track.findUnique({ where: { id: trackId } });
  if (!track || !track.published) {
    throw new Error("Track not found");
  }
  return track;
}

async function createOrderForTrack({
  trackId,
  buyerEmail,
  provider
}: {
  trackId: string;
  buyerEmail: string;
  provider: PaymentProvider;
}) {
  const track = await getTrackById(trackId);
  return createPendingOrder({
    buyerEmail,
    trackId,
    priceEur: track.priceEur,
    provider
  });
}

async function getPaypalAccessToken(): Promise<string> {
  const auth = Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString(
    "base64"
  );
  const response = await fetch(`${paypalBase}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });
  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("Unable to obtain PayPal access token");
  }
  return data.access_token;
}

export const checkoutRouter = Router();

checkoutRouter.get("/solana/attempts", requireAuth, async (req, res, next) => {
  try {
    const trackId = String(req.query.trackId ?? "").trim();
    const whereTrackFilter = trackId ? { items: { some: { trackId } } } : {};

    const attempts = await prisma.order.findMany({
      where: {
        buyerEmail: req.session.user!.email,
        paymentProvider: "solana",
        ...whereTrackFilter
      },
      include: {
        solanaQuote: true,
        items: { include: { track: true } },
        downloads: true
      },
      orderBy: { createdAt: "desc" },
      take: 50
    });

    const payload = attempts
      .filter((order) => order.solanaQuote)
      .map((order) => {
        const quote = order.solanaQuote!;
        const requiredSol = Number(quote.requiredLamports) / LAMPORTS_PER_SOL;
        return {
          orderId: order.id,
          trackId: order.items[0]?.trackId,
          trackTitle: order.items[0]?.track.title,
          orderStatus: order.status,
          quoteStatus: quote.status,
          invoicePublicKey: quote.invoicePublicKey,
          requiredSol,
          totalEur: Number(order.totalEur),
          expiresAt: quote.expiresAt,
          createdAt: order.createdAt,
          paidSignature: quote.paidSignature,
          sweptSignature: quote.sweptSignature,
          downloadToken: order.downloads[0]?.token ?? null
        };
      });

    res.json({ attempts: payload, network: config.solana.network });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post("/stripe/create-session", requireAuth, async (req, res, next) => {
  try {
    if (!stripe) {
      res.status(500).json({ error: "Stripe not configured" });
      return;
    }
    const track = await getTrackById(req.body.trackId);
    if (track.stripePaymentLink) {
      res.json({ url: track.stripePaymentLink });
      return;
    }
    const order = await createOrderForTrack({
      trackId: track.id,
      buyerEmail: req.session.user!.email,
      provider: "stripe"
    });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: `${config.frontendUrl}/checkout/success?orderId=${order.id}`,
      cancel_url: `${config.frontendUrl}/checkout/cancel?orderId=${order.id}`,
      metadata: { orderId: order.id, trackId: track.id },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: Math.round(Number(track.priceEur) * 100),
            product_data: { name: track.title }
          }
        }
      ]
    });

    await logPaymentEvent({
      eventType: "checkout.stripe.session.created",
      provider: "stripe",
      orderId: order.id,
      trackId: track.id,
      status: "pending",
      payload: { sessionId: session.id }
    });

    res.json({ sessionId: session.id, url: session.url, orderId: order.id });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post("/paypal/create-order", requireAuth, async (req, res, next) => {
  try {
    const track = await getTrackById(req.body.trackId);
    if (track.paypalPaymentLink) {
      res.json({ url: track.paypalPaymentLink });
      return;
    }
    const order = await createOrderForTrack({
      trackId: track.id,
      buyerEmail: req.session.user!.email,
      provider: "paypal"
    });
    const accessToken = await getPaypalAccessToken();
    const response = await fetch(`${paypalBase}/v2/checkout/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "PayPal-Request-Id": uuidv4()
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: order.id,
            custom_id: order.id,
            amount: { currency_code: "EUR", value: Number(track.priceEur).toFixed(2) }
          }
        ],
        application_context: {
          return_url: `${config.frontendUrl}/checkout/success?orderId=${order.id}`,
          cancel_url: `${config.frontendUrl}/checkout/cancel?orderId=${order.id}`
        }
      })
    });
    const data = await response.json();
    await logPaymentEvent({
      eventType: "checkout.paypal.order.created",
      provider: "paypal",
      orderId: order.id,
      trackId: track.id,
      status: "pending",
      payload: data
    });
    res.json({ paypalOrder: data, orderId: order.id });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post("/solana/create-quote", requireAuth, async (req, res, next) => {
  try {
    const track = await getTrackById(req.body.trackId);
    const order = await createOrderForTrack({
      trackId: track.id,
      buyerEmail: req.session.user!.email,
      provider: "solana"
    });

    const solPriceEur = await getSolPriceEur();
    const requiredLamports = eurToLamports(Number(track.priceEur), solPriceEur);
    const invoice = createInvoiceWallet();
    const expiresAt = createQuoteExpiry();

    await prisma.solanaQuote.create({
      data: {
        orderId: order.id,
        invoicePublicKey: invoice.publicKey,
        invoiceSecretEncrypted: invoice.encryptedSecretKey,
        requiredLamports: BigInt(requiredLamports),
        solPriceEur: new Prisma.Decimal(solPriceEur),
        expiresAt
      }
    });

    await logPaymentEvent({
      eventType: "checkout.solana.quote.created",
      provider: "solana",
      orderId: order.id,
      trackId: track.id,
      status: "pending",
      payload: { requiredLamports, solPriceEur, expiresAt, invoicePublicKey: invoice.publicKey }
    });

    res.json({
      orderId: order.id,
      invoicePublicKey: invoice.publicKey,
      requiredSol: lamportsToSol(requiredLamports),
      expiresAt,
      priceEur: Number(track.priceEur),
      network: config.solana.network
    });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post("/solana/verify", requireAuth, async (req, res, next) => {
  try {
    const orderId = String(req.body.orderId || "");
    if (!orderId) {
      res.status(400).json({ error: "orderId is required" });
      return;
    }
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { solanaQuote: true } });
    if (!order || order.paymentProvider !== "solana" || !order.solanaQuote) {
      res.status(404).json({ error: "Solana order not found" });
      return;
    }
    if (order.buyerEmail !== req.session.user?.email) {
      res.status(404).json({ error: "Solana order not found" });
      return;
    }
    const quote = order.solanaQuote;
    if (order.status === "paid" || quote.status === "paid") {
      const downloadToken = await ensureDownloadToken(order.id);
      res.json({
        paid: true,
        alreadyPaid: true,
        orderId: order.id,
        sweepSignature: quote.sweptSignature ?? quote.paidSignature ?? order.paymentRef ?? undefined,
        downloadToken
      });
      return;
    }

    const balance = await getBalanceLamports(quote.invoicePublicKey);
    let requiredLamports = Number(quote.requiredLamports);
    let requiredSol = lamportsToSol(requiredLamports);
    let balanceSol = lamportsToSol(balance);
    let quoteWasRepriced = false;
    let nextExpiresAt: Date | null = null;

    if (quote.expiresAt < new Date()) {
      const quoteAgeMs = Date.now() - quote.createdAt.getTime();
      if (quoteAgeMs > quoteMaxAgeMs) {
        await prisma.order.update({ where: { id: order.id }, data: { status: "expired" } });
        await prisma.solanaQuote.update({
          where: { orderId: order.id },
          data: { status: "expired" }
        });
        res.status(410).json({ error: "Quote expired permanently. Start a new payment." });
        return;
      }

      const refreshedSolPriceEur = await getSolPriceEur();
      requiredLamports = eurToLamports(Number(order.totalEur), refreshedSolPriceEur);
      requiredSol = lamportsToSol(requiredLamports);
      const refreshedExpiresAt = createQuoteExpiry();

      await prisma.solanaQuote.update({
        where: { orderId: order.id },
        data: {
          status: "repriced",
          requiredLamports: BigInt(requiredLamports),
          solPriceEur: new Prisma.Decimal(refreshedSolPriceEur),
          expiresAt: refreshedExpiresAt
        }
      });
      quoteWasRepriced = true;
      nextExpiresAt = refreshedExpiresAt;

      await logPaymentEvent({
        eventType: "checkout.solana.quote.repriced",
        provider: "solana",
        orderId: order.id,
        status: "repriced",
        payload: {
          previousRequiredLamports: quote.requiredLamports.toString(),
          requiredLamports,
          refreshedSolPriceEur,
          expiresAt: refreshedExpiresAt
        }
      });
    }

    if (balance < requiredLamports) {
      const networkBalancesLamports = await getBalanceLamportsAcrossNetworks(quote.invoicePublicKey);
      const networkBalancesSol = Object.fromEntries(
        Object.entries(networkBalancesLamports).map(([network, value]) => [
          network,
          value == null ? null : lamportsToSol(value)
        ])
      );

      await logPaymentEvent({
        eventType: "checkout.solana.verify",
        provider: "solana",
        orderId: order.id,
        status: "insufficient_funds",
        payload: {
          balance,
          requiredLamports,
          configuredNetwork: config.solana.network,
          networkBalancesLamports
        }
      });
      res.status(409).json({
        paid: false,
        message: "Insufficient funds",
        balanceSol,
        requiredSol,
        quoteRepriced: quoteWasRepriced,
        nextExpiresAt,
        configuredNetwork: config.solana.network,
        networkBalancesSol,
        networkHint:
          networkBalancesLamports.mainnet || networkBalancesLamports.devnet || networkBalancesLamports.testnet
            ? "Funds may be on a different Solana network. Check networkBalancesSol."
            : undefined
      });
      return;
    }

    const sweepSignature = await sweepToMainWallet(quote.invoiceSecretEncrypted, balance);
    const paidResult = await markOrderPaidIdempotent(order.id, sweepSignature);
    await prisma.solanaQuote.update({
      where: { orderId: order.id },
      data: { status: "paid", paidSignature: sweepSignature, sweptSignature: sweepSignature }
    });
    const downloadToken = await ensureDownloadToken(order.id);

    await logPaymentEvent({
      eventType: "checkout.solana.verify",
      provider: "solana",
      orderId: order.id,
      status: paidResult.alreadyPaid ? "already_paid" : "paid",
      payload: { balance, sweepSignature }
    });

    res.json({ paid: true, orderId: order.id, sweepSignature, downloadToken });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post("/orders/:id/unlock-download", requireAuth, async (req, res, next) => {
  try {
    const orderId = String(req.params.id ?? "");
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.buyerEmail !== req.session.user?.email) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    if (order.status !== "paid") {
      res.status(409).json({ error: "Order is not paid" });
      return;
    }
    const token = await ensureDownloadToken(order.id);
    res.json({ downloadToken: token });
  } catch (err) {
    next(err);
  }
});
