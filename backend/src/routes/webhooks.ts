import { Router } from "express";
import Stripe from "stripe";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { ensureDownloadToken, logPaymentEvent, markOrderPaidIdempotent } from "../services/order-service.js";

const stripe = config.stripe.secretKey ? new Stripe(config.stripe.secretKey) : null;

export const stripeWebhookRouter = Router();
stripeWebhookRouter.post("/stripe", async (req, res) => {
  if (!stripe || !config.stripe.webhookSecret) {
    res.status(500).send("Stripe not configured");
    return;
  }
  const sig = req.headers["stripe-signature"];
  if (!sig || Array.isArray(sig)) {
    res.status(400).send("Missing stripe signature");
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, config.stripe.webhookSecret);
  } catch (err) {
    res.status(400).send(`Webhook signature invalid: ${(err as Error).message}`);
    return;
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      if (orderId) {
        const paid = await markOrderPaidIdempotent(orderId, session.payment_intent as string);
        await ensureDownloadToken(orderId);
        await logPaymentEvent({
          eventType: event.type,
          provider: "stripe",
          orderId,
          status: paid.alreadyPaid ? "already_paid" : "paid",
          payload: { sessionId: session.id }
        });
      }
    }
    res.json({ received: true });
  } catch (err) {
    await logPaymentEvent({
      eventType: event.type,
      provider: "stripe",
      status: "error",
      payload: { message: (err as Error).message }
    });
    res.status(500).json({ error: "Webhook processing failed" });
  }
});

export const paypalWebhookRouter = Router();
paypalWebhookRouter.post("/paypal", async (req, res, next) => {
  try {
    const eventType = req.body.event_type as string | undefined;
    if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
      const orderId =
        req.body.resource?.custom_id ??
        req.body.resource?.supplementary_data?.related_ids?.order_id;
      const captureId = req.body.resource?.id;
      if (orderId && captureId) {
        const order = await prisma.order.findFirst({
          where: { id: orderId, paymentProvider: "paypal" }
        });
        if (order) {
          const paid = await markOrderPaidIdempotent(order.id, captureId);
          await ensureDownloadToken(order.id);
          await logPaymentEvent({
            eventType,
            provider: "paypal",
            orderId: order.id,
            status: paid.alreadyPaid ? "already_paid" : "paid",
            payload: req.body
          });
        }
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
