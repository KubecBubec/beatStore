import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { API_URL, ApiError, api } from "../lib/api";
import { resolveMediaUrl } from "../lib/media";
import { demoTracks } from "../data/demo";
import { AudioPreviewPlayer } from "../components/AudioPreviewPlayer";

type Track = {
  id: string;
  slug?: string;
  title: string;
  priceEur: string;
  coverUrl?: string | null;
  previewUrl?: string | null;
  metadata?: { bpm?: number; key?: string; genre?: string; mood?: string };
};

type SolanaCreateQuote = {
  orderId: string;
  invoicePublicKey: string;
  requiredSol: number;
  expiresAt: string;
  priceEur: number;
  network?: string;
};

type SolanaAttempt = {
  orderId: string;
  orderStatus: string;
  quoteStatus: string;
  invoicePublicKey: string;
  requiredSol: number;
  totalEur: number;
  expiresAt: string;
  createdAt: string;
  paidSignature?: string | null;
  sweptSignature?: string | null;
  downloadToken?: string | null;
};

const coverFallback = "/images/cover-default.svg";

function formatTimeLeft(totalSeconds: number): string {
  if (totalSeconds <= 0) return "00:00";
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function attemptStorageKey(trackId: string) {
  return `solana-attempt:${trackId}`;
}

export function SolanaCheckoutPage() {
  const { trackId } = useParams();
  const [track, setTrack] = useState<Track | null>(null);
  const [isDemoTrack, setIsDemoTrack] = useState(false);
  const [attempts, setAttempts] = useState<SolanaAttempt[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [network, setNetwork] = useState<string | null>(null);
  const [downloadToken, setDownloadToken] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(Date.now());
  const [loadingTrack, setLoadingTrack] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const selectedAttempt = useMemo(
    () => attempts.find((attempt) => attempt.orderId === selectedOrderId) ?? null,
    [attempts, selectedOrderId]
  );

  async function loadAttemptsForTrack(trackPrimaryId: string, preferredOrderId?: string) {
    const data = await api<{ attempts: SolanaAttempt[]; network?: string }>(
      `/api/checkout/solana/attempts?trackId=${encodeURIComponent(trackPrimaryId)}`
    );
    setAttempts(data.attempts);
    setNetwork(data.network ?? null);
    const stored = window.localStorage.getItem(attemptStorageKey(trackPrimaryId));
    const preferred = preferredOrderId ?? stored;
    const exists = preferred ? data.attempts.some((attempt) => attempt.orderId === preferred) : false;
    const nextSelected = exists ? preferred : data.attempts[0]?.orderId ?? null;
    setSelectedOrderId(nextSelected);
    if (nextSelected) {
      window.localStorage.setItem(attemptStorageKey(trackPrimaryId), nextSelected);
    } else {
      window.localStorage.removeItem(attemptStorageKey(trackPrimaryId));
    }
    const selected = data.attempts.find((attempt) => attempt.orderId === nextSelected);
    setDownloadToken(selected?.downloadToken ?? null);
  }

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!trackId) {
        setLoadingTrack(false);
        setMessage("Chyba track ID.");
        return;
      }
      setLoadingTrack(true);
      setMessage(null);
      setAttempts([]);
      setSelectedOrderId(null);
      setDownloadToken(null);

      try {
        const data = await api<{ track: Track }>(`/api/tracks/${trackId}`);
        if (cancelled) return;
        setTrack(data.track);
        setIsDemoTrack(false);
        try {
          await loadAttemptsForTrack(data.track.id);
        } catch (error) {
          if (cancelled) return;
          if (error instanceof ApiError && error.status === 401) {
            setMessage("Pre Solana checkout sa musíš najprv prihlásiť cez Google.");
          } else if (error instanceof Error) {
            setMessage(error.message);
          }
        }
      } catch {
        if (cancelled) return;
        const demo = demoTracks.find((item) => item.id === trackId || item.slug === trackId);
        if (!demo) {
          setTrack(null);
          setMessage("Track sa nenašiel.");
          return;
        }
        setTrack({
          id: demo.id,
          slug: demo.slug,
          title: demo.title,
          priceEur: demo.priceEur,
          coverUrl: demo.coverUrl,
          previewUrl: demo.previewUrl,
          metadata: { bpm: demo.bpm, key: demo.key, genre: demo.genre, mood: demo.mood }
        });
        setIsDemoTrack(true);
        setMessage("Zobrazuje sa demo track. Solana platba funguje iba pre reálne publikované tracky.");
      } finally {
        if (!cancelled) {
          setLoadingTrack(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  useEffect(() => {
    if (!track) return;
    if (!selectedOrderId) return;
    window.localStorage.setItem(attemptStorageKey(track.id), selectedOrderId);
  }, [track?.id, selectedOrderId]);

  useEffect(() => {
    if (!selectedAttempt) return;
    const timer = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [selectedAttempt]);

  const previewUrl = useMemo(() => resolveMediaUrl(track?.previewUrl), [track?.previewUrl]);
  const coverUrl = useMemo(() => resolveMediaUrl(track?.coverUrl) ?? coverFallback, [track?.coverUrl]);
  const quoteExpiresAt = selectedAttempt ? new Date(selectedAttempt.expiresAt).getTime() : null;
  const secondsLeft =
    selectedAttempt && quoteExpiresAt ? Math.max(0, Math.floor((quoteExpiresAt - nowTs) / 1000)) : 0;
  const quoteExpired = Boolean(selectedAttempt && secondsLeft <= 0 && selectedAttempt.quoteStatus !== "paid");

  const handleError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        setMessage("Pre Solana checkout sa musíš najprv prihlásiť cez Google.");
        return;
      }
      if (error.status === 410) {
        setMessage("Quote expiroval po maximálnej dobe. Vytvor nový quote.");
        return;
      }
      if (error.status === 409 && typeof error.payload === "object" && error.payload) {
        const payload = error.payload as {
          message?: string;
          balanceSol?: number;
          requiredSol?: number;
          quoteRepriced?: boolean;
          nextExpiresAt?: string;
          networkHint?: string;
          configuredNetwork?: string;
          networkBalancesSol?: Record<string, number | null>;
        };
        if (payload.message === "Insufficient funds") {
          const balancesText = payload.networkBalancesSol
            ? Object.entries(payload.networkBalancesSol)
                .map(([networkName, value]) =>
                  `${networkName}:${value == null ? "n/a" : `${value.toFixed(8)} SOL`}`
                )
                .join(" | ")
            : "";
          const hint = payload.networkHint
            ? ` ${payload.networkHint} (${balancesText}). Aktívna sieť: ${(
                payload.configuredNetwork ?? "unknown"
              ).toUpperCase()}.`
            : "";
          const repricedText =
            payload.quoteRepriced && payload.nextExpiresAt
              ? ` Quote bol prepočítaný na aktuálnu cenu. Nová expirácia: ${new Date(
                  payload.nextExpiresAt
                ).toLocaleString("sk-SK")}.`
              : "";
          setMessage(
            `Na adrese je zatiaľ málo prostriedkov (${(payload.balanceSol ?? 0).toFixed(8)} SOL / ${(
              payload.requiredSol ?? 0
            ).toFixed(8)} SOL).${repricedText}${hint}`
          );
          return;
        }
      }
      setMessage(error.message);
      return;
    }
    setMessage(fallback);
  };

  async function createQuote() {
    if (!track) return;
    if (isDemoTrack) {
      setMessage("Demo track je iba na prehratie ukážky. Platba je dostupná pre reálne tracky.");
      return;
    }
    setIsBusy(true);
    setMessage(null);
    setDownloadToken(null);
    try {
      const data = await api<SolanaCreateQuote>("/api/checkout/solana/create-quote", {
        method: "POST",
        body: JSON.stringify({ trackId: track.id })
      });
      setNetwork(data.network ?? network);
      await loadAttemptsForTrack(track.id, data.orderId);
      setNowTs(Date.now());
      setMessage("Nový quote je pripravený. Pošli SOL na vybranú invoice adresu a potom over platbu.");
    } catch (error) {
      handleError(error, "Solana quote sa nepodarilo vytvoriť.");
    } finally {
      setIsBusy(false);
    }
  }

  async function verifyPayment() {
    if (!track) return;
    if (!selectedAttempt) {
      setMessage("Vyber alebo vytvor Solana quote.");
      return;
    }
    const currentOrderId = selectedAttempt.orderId;
    setIsBusy(true);
    setMessage(null);
    try {
      const data = await api<{
        paid: boolean;
        orderId: string;
        alreadyPaid?: boolean;
        sweepSignature?: string;
        downloadToken?: string;
      }>("/api/checkout/solana/verify", {
        method: "POST",
        body: JSON.stringify({ orderId: currentOrderId })
      });
      if (!data.paid) {
        setMessage("Platba zatiaľ nie je potvrdená.");
        return;
      }
      setDownloadToken(data.downloadToken ?? null);
      await loadAttemptsForTrack(track.id, currentOrderId);
      setMessage(
        data.alreadyPaid
          ? "Táto objednávka už bola zaplatená. Download je pripravený."
          : "Platba potvrdená. Track je odomknutý a download je pripravený."
      );
    } catch (error) {
      if (track && error instanceof ApiError && (error.status === 409 || error.status === 410)) {
        await loadAttemptsForTrack(track.id, currentOrderId);
      }
      handleError(error, "Overenie Solana platby zlyhalo.");
    } finally {
      setIsBusy(false);
    }
  }

  if (loadingTrack) {
    return (
      <section className="page-card">
        <p>Načítavam Solana checkout...</p>
      </section>
    );
  }

  if (!track) {
    return (
      <section className="page-card">
        <h2>Solana checkout</h2>
        <p>{message ?? "Track sa nenašiel."}</p>
        <Link to="/#track-catalog" className="btn ghost">
          Späť na katalóg
        </Link>
      </section>
    );
  }

  return (
    <section className="page-card solana-checkout">
      <h2>Solana checkout</h2>
      <p>
        Samostatný flow pre Solana platbu: vyber alebo vytvor pokus, pošli SOL na invoice adresu a
        potom spusti overenie.
      </p>
      {network && <p className="hint">Aktívna Solana sieť: {network.toUpperCase()}</p>}

      <article className="solana-step is-active">
        <h3>Krok 1: Kontrola tracku</h3>
        <div className="solana-track">
          <img className="track-cover solana-cover" src={coverUrl} alt={`${track.title} cover`} />
          <div className="solana-track-meta">
            <h3>{track.title}</h3>
            <p>Cena: {track.priceEur} EUR</p>
            <p>
              {track.metadata?.genre ?? "Beat"} | {track.metadata?.bpm ?? "-"} BPM |{" "}
              {track.metadata?.key ?? "-"}
            </p>
            {previewUrl ? (
              <AudioPreviewPlayer src={previewUrl} />
            ) : (
              <p>Ukážka nie je dostupná.</p>
            )}
          </div>
        </div>
        <div className="actions">
          <button onClick={createQuote} disabled={isBusy || isDemoTrack}>
            Vytvoriť nový Solana quote
          </button>
          <Link to={`/tracks/${track.slug || track.id}`} className="btn ghost">
            Späť na detail
          </Link>
        </div>
        {isDemoTrack && (
          <p className="hint">
            Demo track je určený na prehratie ukážky. Solana checkout funguje pre reálne
            publikované tracky.
          </p>
        )}
      </article>

      <article className={`solana-step ${attempts.length ? "is-active" : ""}`}>
        <h3>Krok 2: Predošlé pokusy a výber objednávky</h3>
        {!attempts.length && <p className="hint">Zatiaľ nemáš vytvorený žiadny Solana quote pre tento track.</p>}
        {!!attempts.length && (
          <div className="solana-attempt-list">
            {attempts.map((attempt) => (
              <button
                type="button"
                key={attempt.orderId}
                className={`solana-attempt ${selectedAttempt?.orderId === attempt.orderId ? "is-active" : ""}`}
                onClick={() => {
                  setSelectedOrderId(attempt.orderId);
                  setDownloadToken(attempt.downloadToken ?? null);
                }}
              >
                <span>
                  {new Date(attempt.createdAt).toLocaleString("sk-SK")} | {attempt.requiredSol.toFixed(8)} SOL
                </span>
                <span>{attempt.totalEur.toFixed(2)} EUR</span>
                <span className={`status status-${attempt.quoteStatus}`}>{attempt.quoteStatus}</span>
              </button>
            ))}
          </div>
        )}
      </article>

      <article className={`solana-step ${selectedAttempt ? "is-active" : ""}`}>
        <h3>Krok 3: Odoslanie platby a overenie</h3>
        {!selectedAttempt && <p className="hint">Vyber pokus alebo vytvor nový quote.</p>}
        {selectedAttempt && (
          <>
            <p>
              Pošli presne <strong>{selectedAttempt.requiredSol.toFixed(8)} SOL</strong> (cena{" "}
              <strong>{selectedAttempt.totalEur.toFixed(2)} EUR</strong>).
            </p>
            <div className="solana-kv">
              <span>Order ID:</span>
              <code>{selectedAttempt.orderId}</code>
              <span>Invoice adresa:</span>
              <code>{selectedAttempt.invoicePublicKey}</code>
              <span>Expirácia:</span>
              <code>{new Date(selectedAttempt.expiresAt).toLocaleString("sk-SK")}</code>
            </div>
            <p className={quoteExpired ? "status status-expired" : "status status-pending"}>
              {selectedAttempt.quoteStatus === "paid"
                ? "Objednávka už je zaplatená."
                : quoteExpired
                  ? "Quote expiroval. Klikni overenie pre prepočet aktuálnej ceny."
                  : `Zostávajúci čas: ${formatTimeLeft(secondsLeft)}`}
            </p>
            <div className="actions">
              <button
                className="ghost"
                onClick={verifyPayment}
                disabled={isBusy || !selectedAttempt}
              >
                Overiť Solana platbu
              </button>
            </div>
          </>
        )}
        {downloadToken && (
          <a className="btn" href={`${API_URL}/api/download/${downloadToken}`}>
            Stiahnuť zakúpený track
          </a>
        )}
      </article>

      {message && <p>{message}</p>}
    </section>
  );
}
