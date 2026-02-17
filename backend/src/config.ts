import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

function envValue(name: string): string | undefined {
  const v = process.env[name];
  if (!v) return undefined;
  const t = v.trim();
  return t.length ? t : undefined;
}

function parseAdminEmails(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

type SolanaNetwork = "mainnet" | "devnet" | "testnet";

function parseSolanaNetwork(value: string | undefined): SolanaNetwork {
  const normalized = (value ?? "mainnet").toLowerCase().trim();
  if (normalized === "mainnet" || normalized === "devnet" || normalized === "testnet") {
    return normalized;
  }
  return "mainnet";
}

function resolveUploadsDir(input: string | undefined): string {
  if (input) {
    return path.resolve(input);
  }
  const cwdUploads = path.resolve("uploads");
  const nestedUploads = path.resolve("backend", "uploads");
  if (fs.existsSync(cwdUploads) || !fs.existsSync(nestedUploads)) {
    return cwdUploads;
  }
  return nestedUploads;
}

function parsePositiveInt(
  value: string | undefined,
  fallback: number,
  bounds?: { min?: number; max?: number }
): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  const min = bounds?.min ?? 1;
  const max = bounds?.max ?? Number.MAX_SAFE_INTEGER;
  return Math.max(min, Math.min(max, parsed));
}

const solanaNetwork = parseSolanaNetwork(envValue("SOLANA_NETWORK"));
const heliusApiKey = envValue("HELIUS_API_KEY") ?? "";
const explicitSolanaRpcUrl = envValue("SOLANA_CLUSTER_URL");
const heliusNetworkSupported = solanaNetwork === "mainnet" || solanaNetwork === "devnet";
const derivedSolanaRpcUrl =
  solanaNetwork === "devnet"
    ? `https://devnet.helius-rpc.com/?api-key=${heliusApiKey}`
    : `https://mainnet.helius-rpc.com/?api-key=${heliusApiKey}`;
const finalSolanaRpcUrl =
  explicitSolanaRpcUrl ??
  (heliusApiKey && heliusNetworkSupported
    ? derivedSolanaRpcUrl
    : solanaNetwork === "devnet"
      ? "https://api.devnet.solana.com"
      : solanaNetwork === "testnet"
        ? "https://api.testnet.solana.com"
        : "https://api.mainnet-beta.solana.com");
const uploadsDir = resolveUploadsDir(envValue("UPLOAD_DIR"));
const solanaQuoteTtlMinutes = parsePositiveInt(envValue("SOLANA_QUOTE_TTL_MINUTES"), 30, {
  min: 5,
  max: 24 * 60
});
const solanaQuoteMaxAgeHours = parsePositiveInt(envValue("SOLANA_QUOTE_MAX_AGE_HOURS"), 72, {
  min: 1,
  max: 24 * 30
});

export const config = {
  env: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  baseUrl: process.env.BASE_URL ?? "http://localhost:4000",
  db: {
    url: process.env.DATABASE_URL ?? ""
  },
  auth: {
    sessionSecret: process.env.SESSION_SECRET ?? "dev_session_secret",
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL ?? "http://localhost:4000/api/auth/google/callback",
    adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS)
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY ?? "",
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? ""
  },
  paypal: {
    clientId: process.env.PAYPAL_CLIENT_ID ?? "",
    clientSecret: process.env.PAYPAL_CLIENT_SECRET ?? "",
    webhookId: process.env.PAYPAL_WEBHOOK_ID ?? "",
    mode: process.env.PAYPAL_MODE === "live" ? "live" : "sandbox"
  },
  solana: {
    network: solanaNetwork,
    rpcUrl: finalSolanaRpcUrl,
    heliusApiKey,
    senderApiKey: envValue("HELIUS_SENDER_API_KEY") ?? "",
    mainWalletPubkey: process.env.SOLANA_MAIN_WALLET_PUBLIC_KEY ?? "",
    testWalletPubkey: process.env.SOLANA_TESTNET_WALLET_PUBLIC_KEY ?? "",
    quoteTtlMinutes: solanaQuoteTtlMinutes,
    quoteMaxAgeHours: solanaQuoteMaxAgeHours
  },
  crypto: {
    masterKey: process.env.ENCRYPTION_MASTER_KEY ?? ""
  },
  uploads: {
    dir: uploadsDir
  }
};
