import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction
} from "@solana/web3.js";
import axios from "axios";
import { Buffer } from "buffer";
import { config } from "../config.js";
import { decryptSecret, encryptSecret } from "../utils/crypto.js";

export { LAMPORTS_PER_SOL };

type SolanaNetwork = "mainnet" | "devnet" | "testnet";

const fallbackRpcByNetwork: Record<SolanaNetwork, string> = {
  mainnet: "https://api.mainnet-beta.solana.com",
  devnet: "https://api.devnet.solana.com",
  testnet: "https://api.testnet.solana.com"
};

const connectionByNetwork: Record<SolanaNetwork, Connection> = {
  mainnet: new Connection(
    config.solana.network === "mainnet" ? config.solana.rpcUrl : fallbackRpcByNetwork.mainnet,
    "confirmed"
  ),
  devnet: new Connection(
    config.solana.network === "devnet" ? config.solana.rpcUrl : fallbackRpcByNetwork.devnet,
    "confirmed"
  ),
  testnet: new Connection(
    config.solana.network === "testnet" ? config.solana.rpcUrl : fallbackRpcByNetwork.testnet,
    "confirmed"
  )
};

function getActiveNetwork(): SolanaNetwork {
  return config.solana.network as SolanaNetwork;
}

function getActiveConnection(): Connection {
  return connectionByNetwork[getActiveNetwork()];
}

export interface InvoiceWallet {
  publicKey: string;
  encryptedSecretKey: string;
}

const TIP_ACCOUNTS = [
  "4ACfpUFoaSD9bfPdeu6DBt89gB6ENTeHBXCAi87NhDEE",
  "D2L6yPZ2FmmmTKPgzaMKdhu6EWZcTpLy1Vhx8uvZe7NZ",
  "9bnz4RShgq1hAnLnZbP8kbgBg1kEmcJBYQq3gQbmnSta"
];

const MIN_TIP_LAMPORTS = 200_000;

export function createInvoiceWallet(): InvoiceWallet {
  const kp = Keypair.generate();
  return {
    publicKey: kp.publicKey.toBase58(),
    encryptedSecretKey: encryptSecret(kp.secretKey)
  };
}

export async function getBalanceLamports(address: string): Promise<number> {
  const pubkey = new PublicKey(address);
  return getActiveConnection().getBalance(pubkey);
}

export async function getBalanceLamportsAcrossNetworks(
  address: string
): Promise<Record<SolanaNetwork, number | null>> {
  const pubkey = new PublicKey(address);
  const entries = await Promise.all(
    (Object.keys(connectionByNetwork) as SolanaNetwork[]).map(async (network) => {
      try {
        const balance = await connectionByNetwork[network].getBalance(pubkey);
        return [network, balance] as const;
      } catch {
        return [network, null] as const;
      }
    })
  );
  return Object.fromEntries(entries) as Record<SolanaNetwork, number | null>;
}

export async function sweepToMainWallet(
  encryptedSecretKey: string,
  amountLamports: number,
  destinationAddress?: string
): Promise<string> {
  const fallbackDestination =
    config.solana.network === "testnet"
      ? config.solana.testWalletPubkey || config.solana.mainWalletPubkey
      : config.solana.mainWalletPubkey;
  const destPubkey = destinationAddress || fallbackDestination;
  if (!destPubkey) {
    throw new Error("Destination wallet public key not configured");
  }

  const secretBytes = decryptSecret(encryptedSecretKey);
  const fromKeypair = Keypair.fromSecretKey(secretBytes);
  const dest = new PublicKey(destPubkey);
  const isMainnet = config.solana.network === "mainnet";
  const senderEndpoint = isMainnet ? "https://sender.helius-rpc.com/fast" : config.solana.rpcUrl;

  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const tipAmount = isMainnet ? MIN_TIP_LAMPORTS : 0;
      const estimatedTxFee = 30_000;
      const rentReserve = 1_000_000;
      const transferAmount = Math.max(amountLamports - tipAmount - estimatedTxFee - rentReserve, 0);

      if (transferAmount <= 0) {
        throw new Error("Insufficient balance for transfer after deductions");
      }

      const instructions = [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 100_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 200_000 }),
        SystemProgram.transfer({
          fromPubkey: fromKeypair.publicKey,
          toPubkey: dest,
          lamports: transferAmount
        })
      ];

      if (isMainnet && tipAmount > 0) {
        const tipAccount = new PublicKey(TIP_ACCOUNTS[Math.floor(Math.random() * TIP_ACCOUNTS.length)]);
        instructions.push(
          SystemProgram.transfer({
            fromPubkey: fromKeypair.publicKey,
            toPubkey: tipAccount,
            lamports: tipAmount
          })
        );
      }

      const {
        value: { blockhash }
      } = await getActiveConnection().getLatestBlockhashAndContext("confirmed");

      const tx = new VersionedTransaction(
        new TransactionMessage({
          instructions,
          payerKey: fromKeypair.publicKey,
          recentBlockhash: blockhash
        }).compileToV0Message()
      );

      tx.sign([fromKeypair]);
      const serialized = Buffer.from(tx.serialize()).toString("base64");

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (config.solana.senderApiKey) {
        headers.Authorization = `Bearer ${config.solana.senderApiKey}`;
      }

      const requestBody = {
        jsonrpc: "2.0",
        id: `${Date.now()}`,
        method: "sendTransaction",
        params: [
          serialized,
          {
            encoding: "base64",
            skipPreflight: true,
            maxRetries: 0
          }
        ]
      };

      const res = await fetch(senderEndpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody)
      });

      if (!res.ok) {
        throw new Error(`RPC HTTP error ${res.status}`);
      }

      const json = await res.json();
      if (json.error) {
        const msg = json.error.message || JSON.stringify(json.error);
        if (msg.includes("Blockhash") && attempt < 3) {
          lastError = new Error(msg);
          await new Promise((r) => setTimeout(r, attempt * 1_000));
          continue;
        }
        throw new Error(msg);
      }

      const signature = json.result as string;
      if (!signature) {
        throw new Error("No signature from RPC");
      }

      try {
        const confirmation = (await Promise.race([
          getActiveConnection().confirmTransaction(signature, "confirmed"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Confirmation timeout")), 30_000))
        ])) as { value: { err: unknown } };

        if (confirmation?.value?.err) {
          throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
        }
      } catch (err) {
        const status = await getActiveConnection().getSignatureStatus(signature);
        if (status.value?.err) {
          throw new Error(`Transaction failed: ${JSON.stringify(status.value.err)}`);
        }
      }

      return signature;
    } catch (err) {
      lastError = err as Error;
      if (attempt < 3 && (lastError.message.includes("Blockhash") || lastError.message.includes("blockhash"))) {
        await new Promise((r) => setTimeout(r, attempt * 1_000));
        continue;
      }
      if (attempt === 3) {
        throw lastError;
      }
    }
  }
  throw lastError || new Error("Sweep failed");
}

export function eurToLamports(priceEur: number, solPriceEur: number): number {
  const solAmount = (priceEur / solPriceEur) * 1.015;
  return Math.ceil(solAmount * LAMPORTS_PER_SOL);
}

export async function getSolPriceEur(): Promise<number> {
  const res = await axios.get("https://api.coingecko.com/api/v3/simple/price", {
    params: { ids: "solana", vs_currencies: "eur" }
  });
  const price = res.data?.solana?.eur;
  if (!price || typeof price !== "number") {
    throw new Error("Unable to fetch SOL price in EUR");
  }
  return price;
}
