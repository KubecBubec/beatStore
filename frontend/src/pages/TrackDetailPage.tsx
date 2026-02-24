import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, api } from "../lib/api";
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
  metadata?: { bpm?: number; key?: string; genre?: string; license?: string; mood?: string };
};

const coverFallback = "/images/cover-default.svg";

export function TrackDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [track, setTrack] = useState<Track | null>(null);
  const [isDemoTrack, setIsDemoTrack] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  useEffect(() => {
    if (!id) return;
    api<{ track: Track }>(`/api/tracks/${id}`)
      .then((data) => {
        setTrack(data.track);
        setIsDemoTrack(false);
        setMessage(null);
      })
      .catch(() => {
        const demo = demoTracks.find((item) => item.id === id || item.slug === id);
        if (demo) {
          setTrack({
            id: demo.id,
            slug: demo.slug,
            title: demo.title,
            priceEur: demo.priceEur,
            coverUrl: demo.coverUrl,
            previewUrl: demo.previewUrl,
            metadata: {
              bpm: demo.bpm,
              key: demo.key,
              genre: demo.genre,
              mood: demo.mood,
              license: "Základná licencia"
            }
          });
          setIsDemoTrack(true);
          setMessage("Zobrazuje sa demo track. Môžeš otestovať prehratie ukážky.");
          return;
        }
        setMessage("Track sa nenašiel.");
      });
  }, [id]);

  const previewUrl = useMemo(() => resolveMediaUrl(track?.previewUrl), [track?.previewUrl]);
  const coverUrl = useMemo(() => resolveMediaUrl(track?.coverUrl) ?? coverFallback, [track?.coverUrl]);

  const handleCheckoutError = (error: unknown, fallback: string) => {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        setMessage("Pre nákup tracku sa najprv prihlás cez Google.");
        return;
      }
      setMessage(error.message);
      return;
    }
    setMessage(fallback);
  };

  async function buyStripe() {
    if (!track) return;
    setIsCheckingOut(true);
    setMessage(null);
    try {
      if (isDemoTrack) {
        setMessage("Demo track je iba ukážka. Stripe checkout funguje pre publikované tracky.");
        return;
      }
      const data = await api<{ url?: string; sessionId?: string }>("/api/checkout/stripe/create-session", {
        method: "POST",
        body: JSON.stringify({ trackId: track.id })
      });
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setMessage("Stripe session bola vytvorená, ale chýba redirect URL.");
    } catch (error) {
      handleCheckoutError(error, "Stripe checkout sa nepodarilo spustiť.");
    } finally {
      setIsCheckingOut(false);
    }
  }

  async function buyPaypal() {
    if (!track) return;
    setIsCheckingOut(true);
    setMessage(null);
    try {
      if (isDemoTrack) {
        setMessage("Demo track je iba ukážka. PayPal checkout funguje pre publikované tracky.");
        return;
      }
      const data = await api<{ url?: string; paypalOrder?: { links?: Array<{ rel: string; href: string }> } }>(
        "/api/checkout/paypal/create-order",
        { method: "POST", body: JSON.stringify({ trackId: track.id }) }
      );
      const approve = data.paypalOrder?.links?.find((link) => link.rel === "approve");
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      if (approve?.href) {
        window.location.href = approve.href;
        return;
      }
      setMessage("PayPal order bol vytvorený, ale chýba approval link.");
    } catch (error) {
      handleCheckoutError(error, "PayPal checkout sa nepodarilo spustiť.");
    } finally {
      setIsCheckingOut(false);
    }
  }

  if (!track) {
    return (
      <section className="page-card">
        <p>{message ?? "Načítavam detail tracku..."}</p>
      </section>
    );
  }

  return (
    <section className="page-card">
      <div className="actions">
        <button type="button" className="ghost" onClick={() => navigate(-1)}>
          Spat
        </button>
      </div>
      <img className="track-cover detail-cover" src={coverUrl} alt={`${track.title} cover`} />
      <h2>{track.title}</h2>
      <p>Cena: {track.priceEur} EUR</p>
      <p>
        {track.metadata?.genre ?? "Demo"} | {track.metadata?.bpm ?? "-"} BPM | {track.metadata?.key ?? "-"}
      </p>
      <p>Nálada: {track.metadata?.mood ?? "Universal"}</p>
      <p>Licencia: {track.metadata?.license ?? "Základná licencia"}</p>
      {previewUrl ? (
        <AudioPreviewPlayer src={previewUrl} />
      ) : (
        <p>Ukážka nie je dostupná.</p>
      )}
      <div className="actions">
        <button onClick={buyStripe} disabled={isCheckingOut}>
          Kúpiť cez Stripe
        </button>
        <button onClick={buyPaypal} disabled={isCheckingOut}>
          Kúpiť cez PayPal
        </button>
        {!isDemoTrack ? (
          <Link className="btn ghost" to={`/checkout/solana/${track.slug || track.id}`}>
            Pokračovať cez Solana
          </Link>
        ) : (
          <button className="ghost" disabled>
            Solana checkout pre demo nie je dostupný
          </button>
        )}
      </div>
      {message && <p>{message}</p>}
    </section>
  );
}
