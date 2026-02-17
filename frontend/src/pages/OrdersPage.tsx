import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { API_URL, ApiError, api } from "../lib/api";

type SessionUser = {
  email: string;
  name?: string | null;
};

type Order = {
  id: string;
  status: string;
  paymentProvider: string;
  totalEur: string;
  currency: string;
  createdAt: string;
  downloads: Array<{ token: string; downloadCount: number; maxDownloads: number; expiresAt: string }>;
  items: Array<{ track: { title: string } }>;
};

export function OrdersPage() {
  const [profile, setProfile] = useState<SessionUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const me = await api<{ user: SessionUser | null }>("/api/auth/me");
        if (cancelled) return;
        setProfile(me.user);

        if (!me.user) {
          setOrders([]);
          return;
        }

        const data = await api<{ orders: Order[] }>("/api/me/orders");
        if (cancelled) return;
        setOrders(data.orders);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) {
          setProfile(null);
          setOrders([]);
          return;
        }
        setError(e instanceof Error ? e.message : "Nepodarilo sa načítať profil.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => {
    const paidOrders = orders.filter((order) => order.status === "paid");
    const totalSpent = paidOrders.reduce((sum, order) => sum + Number(order.totalEur || 0), 0);
    const latestOrder = orders[0];
    return { paidCount: paidOrders.length, totalSpent, latestOrder };
  }, [orders]);

  if (loading) {
    return (
      <section className="page-card">
        <p>Načítavam profil...</p>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="page-card login-card">
        <h2>Profil nie je dostupný</h2>
        <p>Pre zobrazenie histórie objednávok sa musíš prihlásiť.</p>
        <Link to="/auth/login" className="btn">
          Prejsť na login
        </Link>
      </section>
    );
  }

  return (
    <section className="account-wrap">
      <article className="page-card">
        <h2>Môj profil</h2>
        <div className="account-grid">
          <div className="account-summary">
            <p>Email: {profile.email}</p>
            <p>Meno: {profile.name || "Nepreukázané v Google profile"}</p>
            <p>Úspešné objednávky: {summary.paidCount}</p>
            <p>Celkom minutých: {summary.totalSpent.toFixed(2)} EUR</p>
          </div>
          <div className="account-summary">
            <p>Posledná objednávka:</p>
            <p>
              {summary.latestOrder
                ? new Date(summary.latestOrder.createdAt).toLocaleString("sk-SK")
                : "Zatiaľ bez objednávky"}
            </p>
            <p>
              Stavy objednávok: paid znamená, že download je odomknutý. Pri pending čaká systém
              na potvrdenie platby.
            </p>
          </div>
        </div>
      </article>

      <article className="page-card">
        <h2>História objednávok</h2>
        {error && <p>{error}</p>}
        {!orders.length && <p>Zatiaľ nemáš žiadne objednávky.</p>}
        <div className="order-history">
          {orders.map((order) => {
            const download = order.downloads[0];
            return (
              <article key={order.id} className="card order-card">
                <h3>{order.items.map((item) => item.track.title).join(", ") || "Track"}</h3>
                <p>Objednávka: {order.id}</p>
                <p>
                  Stav: <span className={`status status-${order.status}`}>{order.status}</span>
                </p>
                <p>Platba: {order.paymentProvider}</p>
                <p>
                  Cena: {order.totalEur} {order.currency}
                </p>
                <p>Dátum: {new Date(order.createdAt).toLocaleString("sk-SK")}</p>
                {download && (
                  <>
                    <p>
                      Downloady: {download.downloadCount}/{download.maxDownloads}
                    </p>
                    <p>Token exp: {new Date(download.expiresAt).toLocaleString("sk-SK")}</p>
                    <a className="btn ghost" href={`${API_URL}/api/download/${download.token}`}>
                      Stiahnuť track
                    </a>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </article>
    </section>
  );
}
