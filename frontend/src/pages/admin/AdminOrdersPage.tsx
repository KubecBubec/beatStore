import { useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";

type Order = {
  id: string;
  buyerEmail: string;
  status: string;
  paymentProvider: "stripe" | "paypal" | "solana";
  totalEur: string;
  createdAt: string;
  items: Array<{ track: { id: string; title: string } }>;
  solanaQuote?: {
    invoicePublicKey: string;
    requiredLamports: string;
    expiresAt: string;
    paidSignature?: string | null;
    sweptSignature?: string | null;
    status: string;
  } | null;
  downloads: Array<{ token: string; downloadCount: number; maxDownloads: number; expiresAt: string }>;
  paymentEvents: Array<{
    id: string;
    eventType: string;
    provider: string;
    status: string;
    createdAt: string;
  }>;
};

type OrderDetailResponse = {
  order: Order;
  logs: {
    orderEvents: Array<{
      id: string;
      eventType: string;
      provider: string;
      status: string;
      createdAt: string;
      meta?: unknown;
    }>;
    relatedTrackEvents: Array<{
      id: string;
      eventType: string;
      provider: string;
      status: string;
      createdAt: string;
      meta?: unknown;
    }>;
  };
};

function fmtDate(value: string) {
  return new Date(value).toLocaleString("sk-SK");
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [providerFilter, setProviderFilter] = useState<string>("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadOrders() {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      if (statusFilter) query.set("status", statusFilter);
      if (providerFilter) query.set("provider", providerFilter);
      const data = await api<{ orders: Order[] }>(`/api/admin/orders?${query.toString()}`);
      setOrders(data.orders);
      if (selectedOrderId && !data.orders.some((o) => o.id === selectedOrderId)) {
        setSelectedOrderId(null);
        setDetail(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, [statusFilter, providerFilter]);

  useEffect(() => {
    if (!selectedOrderId) return;
    api<OrderDetailResponse>(`/api/admin/orders/${selectedOrderId}/logs`)
      .then((d) => setDetail(d))
      .catch((e) => setError((e as Error).message));
  }, [selectedOrderId]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  return (
    <section>
      <h2>Admin objednávky a logy</h2>
      <div className="admin-filters">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">Všetky statusy</option>
          <option value="pending">Pending</option>
          <option value="paid">Paid</option>
          <option value="expired">Expired</option>
          <option value="failed">Failed</option>
        </select>
        <select value={providerFilter} onChange={(e) => setProviderFilter(e.target.value)}>
          <option value="">Všetci poskytovatelia</option>
          <option value="stripe">Stripe</option>
          <option value="paypal">PayPal</option>
          <option value="solana">Solana</option>
        </select>
        <button onClick={() => void loadOrders()} disabled={loading}>
          {loading ? "Načítavam..." : "Obnoviť"}
        </button>
      </div>

      {error && <p>{error}</p>}

      <div className="admin-layout">
        <div className="admin-orders-list">
          {orders.map((order) => (
            <button
              key={order.id}
              className={`admin-order-item ${selectedOrderId === order.id ? "is-active" : ""}`}
              onClick={() => setSelectedOrderId(order.id)}
              type="button"
            >
              <strong>{order.items[0]?.track.title ?? "Track"}</strong>
              <span>{order.totalEur} EUR</span>
              <span>{order.paymentProvider.toUpperCase()}</span>
              <span className={`status status-${order.status}`}>{order.status}</span>
              <small>{fmtDate(order.createdAt)}</small>
            </button>
          ))}
          {!orders.length && !loading && <p>Žiadne objednávky pre aktuálny filter.</p>}
        </div>

        <div className="admin-order-detail">
          {!selectedOrder && <p>Vyber objednávku zo zoznamu.</p>}
          {selectedOrder && (
            <>
              <h3>Detail objednávky</h3>
              <p>
                <strong>ID:</strong> {selectedOrder.id}
              </p>
              <p>
                <strong>Zákazník:</strong> {selectedOrder.buyerEmail}
              </p>
              <p>
                <strong>Status:</strong> {selectedOrder.status}
              </p>
              <p>
                <strong>Provider:</strong> {selectedOrder.paymentProvider}
              </p>
              <p>
                <strong>Track:</strong> {selectedOrder.items[0]?.track.title}
              </p>

              {selectedOrder.solanaQuote && (
                <div className="log-box">
                  <h4>Solana quote</h4>
                  <p>
                    <strong>Invoice:</strong> {selectedOrder.solanaQuote.invoicePublicKey}
                  </p>
                  <p>
                    <strong>Požadované lamporty:</strong>{" "}
                    {String(selectedOrder.solanaQuote.requiredLamports)}
                  </p>
                  <p>
                    <strong>Stav quote:</strong> {selectedOrder.solanaQuote.status}
                  </p>
                  <p>
                    <strong>Expirácia:</strong> {fmtDate(selectedOrder.solanaQuote.expiresAt)}
                  </p>
                </div>
              )}

              <div className="log-box">
                <h4>Download tokeny</h4>
                {!selectedOrder.downloads.length && <p>Žiadne tokeny.</p>}
                {selectedOrder.downloads.map((d) => (
                  <p key={d.token}>
                    {d.downloadCount}/{d.maxDownloads} | exp: {fmtDate(d.expiresAt)}
                  </p>
                ))}
              </div>

              <div className="log-box">
                <h4>Platobné a systémové eventy (objednávka)</h4>
                {!detail?.logs.orderEvents.length && <p>Zatiaľ bez eventov.</p>}
                {detail?.logs.orderEvents.map((ev) => (
                  <div key={ev.id} className="log-row">
                    <span>{fmtDate(ev.createdAt)}</span>
                    <span>{ev.provider}</span>
                    <span>{ev.eventType}</span>
                    <span className={`status status-${ev.status}`}>{ev.status}</span>
                  </div>
                ))}
              </div>

              <div className="log-box">
                <h4>Súvisiace eventy tracku</h4>
                {!detail?.logs.relatedTrackEvents.length && <p>Žiadne súvisiace eventy.</p>}
                {detail?.logs.relatedTrackEvents.map((ev) => (
                  <div key={ev.id} className="log-row">
                    <span>{fmtDate(ev.createdAt)}</span>
                    <span>{ev.provider}</span>
                    <span>{ev.eventType}</span>
                    <span className={`status status-${ev.status}`}>{ev.status}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
