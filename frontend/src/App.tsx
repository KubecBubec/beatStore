import { NavLink, Route, Routes } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { HomePage } from "./pages/HomePage";
import { TracksPage } from "./pages/TracksPage";
import { TrackDetailPage } from "./pages/TrackDetailPage";
import { CheckoutResultPage } from "./pages/CheckoutResultPage";
import { SolanaCheckoutPage } from "./pages/SolanaCheckoutPage";
import { OrdersPage } from "./pages/OrdersPage";
import { LoginPage } from "./pages/LoginPage";
import { AboutPage } from "./pages/AboutPage";
import { FaqPage } from "./pages/FaqPage";
import { ContactPage } from "./pages/ContactPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminUploadPage } from "./pages/admin/AdminUploadPage";
import { AdminOrdersPage } from "./pages/admin/AdminOrdersPage";
import { AdminTracksPage } from "./pages/admin/AdminTracksPage";
import { AdminCategoriesPage } from "./pages/admin/AdminCategoriesPage";
import { LegalPage } from "./pages/legal/LegalPage";
import { CookieBanner } from "./components/CookieBanner";
import { api } from "./lib/api";

type Me = { user: { email: string; name?: string | null } | null; isAdmin: boolean };

const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);

export function App() {
  const [me, setMe] = useState<Me>({ user: null, isAdmin: false });
  const [loadingSession, setLoadingSession] = useState(true);
  const [logoutPending, setLogoutPending] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api<Me>("/api/auth/me");
      setMe(data);
    } catch {
      setMe({ user: null, isAdmin: false });
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const handleLogout = useCallback(async () => {
    setLogoutPending(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      setMe({ user: null, isAdmin: false });
    } finally {
      setLogoutPending(false);
    }
  }, []);

  return (
    <div>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">BS</span>
          <span>Beatstore Eshop</span>
        </NavLink>
        <nav className="main-nav">
          <NavLink to="/" end className={navClass}>
            Domov
          </NavLink>
          <NavLink to="/tracks" className={navClass}>
            Tracks
          </NavLink>
          <NavLink to="/about" className={navClass}>
            O projekte
          </NavLink>
          <NavLink to="/faq" className={navClass}>
            FAQ
          </NavLink>
          <NavLink to="/contact" className={navClass}>
            Kontakt
          </NavLink>
          <NavLink to="/account/profile" className={navClass}>
            Profil
          </NavLink>
          {me.isAdmin && (
            <NavLink to="/admin" className={navClass}>
              Admin
            </NavLink>
          )}
        </nav>
        <div className="auth-actions">
          {loadingSession && <span className="hint">Kontrolujem reláciu...</span>}
          {!loadingSession && !me.user && (
            <NavLink to="/auth/login" className="btn">
              Prihlásenie
            </NavLink>
          )}
          {!loadingSession && me.user && (
            <>
              <span className="user-badge">{me.user.email}</span>
              <button className="ghost small-btn" onClick={handleLogout} disabled={logoutPending}>
                {logoutPending ? "Odhlasujem..." : "Odhlásiť sa"}
              </button>
            </>
          )}
        </div>
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tracks" element={<TracksPage />} />
          <Route path="/tracks/:id" element={<TrackDetailPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/checkout/success" element={<CheckoutResultPage ok />} />
          <Route path="/checkout/cancel" element={<CheckoutResultPage ok={false} />} />
          <Route path="/checkout/solana/:trackId" element={<SolanaCheckoutPage />} />
          <Route path="/account/profile" element={<OrdersPage />} />
          <Route path="/account/orders" element={<OrdersPage />} />
          <Route
            path="/auth/login"
            element={
              <LoginPage
                isLoggedIn={Boolean(me.user)}
                userEmail={me.user?.email}
                onLogout={handleLogout}
                logoutPending={logoutPending}
              />
            }
          />
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/tracks/new" element={<AdminUploadPage />} />
          <Route path="/admin/tracks" element={<AdminTracksPage />} />
          <Route path="/admin/categories" element={<AdminCategoriesPage />} />
          <Route path="/admin/orders" element={<AdminOrdersPage />} />
          <Route path="/legal/:kind" element={<LegalPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="footer">
        <NavLink to="/legal/terms" className={navClass}>
          Obchodné podmienky
        </NavLink>
        <NavLink to="/legal/privacy" className={navClass}>
          GDPR
        </NavLink>
        <NavLink to="/legal/cookies" className={navClass}>
          Cookies
        </NavLink>
        <NavLink to="/legal/licenses" className={navClass}>
          Licencie
        </NavLink>
        <a href="https://kubojancik.site" target="_blank" rel="noreferrer">
          Tvorca: kubojancik.site
        </a>
      </footer>
      <CookieBanner />
    </div>
  );
}
