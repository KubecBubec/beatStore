import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import session from "express-session";
import helmet from "helmet";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { logger } from "./logger.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { checkoutRouter } from "./routes/checkout.js";
import { ordersRouter } from "./routes/orders.js";
import { tracksRouter } from "./routes/tracks.js";
import { paypalWebhookRouter, stripeWebhookRouter } from "./routes/webhooks.js";

const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    // Required so frontend hosted on a different origin can render uploaded images/audio.
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);
app.use(
  cors({
    origin: config.frontendUrl,
    credentials: true
  })
);
app.use((req, _res, next) => {
  logger.info({ method: req.method, url: req.originalUrl }, "HTTP request");
  next();
});
app.use(
  session({
    name: "sid",
    secret: config.auth.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: config.env === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

type SessionUser = { id: string; email: string; name?: string | null };

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj as SessionUser));

if (config.auth.googleClientId && config.auth.googleClientSecret) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: config.auth.googleClientId,
        clientSecret: config.auth.googleClientSecret,
        callbackURL: config.auth.callbackUrl
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.toLowerCase();
          if (!email) {
            return done(new Error("Google profile missing email"));
          }
          const user = await prisma.user.upsert({
            where: { email },
            update: {
              name: profile.displayName,
              googleId: profile.id
            },
            create: {
              email,
              name: profile.displayName,
              googleId: profile.id
            }
          });
          return done(null, {
            id: user.id,
            email: user.email,
            name: user.name
          });
        } catch (err) {
          return done(err as Error);
        }
      }
    )
  );
}

app.use(passport.initialize());
app.use(passport.session());

app.use("/api/webhooks/stripe", express.raw({ type: "application/json" }));
app.use("/api", express.json({ limit: "2mb" }));
app.use("/api", express.urlencoded({ extended: true }));

for (const subdir of ["covers", "previews", "files", "categories"]) {
  fs.mkdirSync(path.join(config.uploads.dir, subdir), { recursive: true });
}

for (const publicSubdir of ["covers", "categories"]) {
  app.use(
    `/uploads/${publicSubdir}`,
    express.static(path.join(config.uploads.dir, publicSubdir), {
      maxAge: "1h"
    })
  );
}

app.use("/api/auth", (req, _res, next) => {
  if (req.user && !req.session.user) {
    req.session.user = req.user as SessionUser;
  }
  next();
}, authRouter);

app.use("/api/tracks", tracksRouter);
app.use("/api/admin", adminRouter);
app.use("/api/checkout", checkoutRouter);
app.use("/api", ordersRouter);
app.use("/api/webhooks", paypalWebhookRouter);
app.use("/api/webhooks", stripeWebhookRouter);

app.get("/health", (_req, res) => {
  res.json({ ok: true, env: config.env });
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, "Unhandled API error");
  res.status(500).json({ error: err.message || "Internal server error" });
});

app.listen(config.port, () => {
  logger.info(`Backend listening on http://localhost:${config.port}`);
});
