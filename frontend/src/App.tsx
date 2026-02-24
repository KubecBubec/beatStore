import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import { FileText, Shield, Cookie, BadgeCheck, ExternalLink } from "lucide-react";
import { HomePage } from "./pages/HomePage";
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
  const location = useLocation();
  const [me, setMe] = useState<Me>({ user: null, isAdmin: false });
  const [loadingSession, setLoadingSession] = useState(true);
  const [logoutPending, setLogoutPending] = useState(false);
  const [topbarScrolled, setTopbarScrolled] = useState(false);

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

  useEffect(() => {
    const onScroll = () => {
      setTopbarScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const revealTargets = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (!revealTargets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -8% 0px" }
    );

    for (const target of revealTargets) {
      target.classList.remove("is-visible");
      observer.observe(target);
    }

    return () => observer.disconnect();
  }, [location.pathname, location.search]);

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
      <header className={`topbar ${topbarScrolled ? "is-scrolled" : ""}`}>
        <NavLink to="/" className="brand">
          <span className="brand-mark">BS</span>
          <span>Beatstore Eshop</span>
        </NavLink>
        <nav className="main-nav">
          <NavLink to="/" end className={navClass}>
            Domov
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
          {loadingSession && <span className="hint">Kontrolujem relaciu...</span>}
          {!loadingSession && !me.user && (
            <NavLink to="/auth/login" className="btn">
              Prihlasenie
            </NavLink>
          )}
          {!loadingSession && me.user && (
            <>
              <span className="user-badge">{me.user.email}</span>
              <button className="ghost small-btn" onClick={handleLogout} disabled={logoutPending}>
                {logoutPending ? "Odhlasujem..." : "Odhlasit sa"}
              </button>
            </>
          )}
        </div>
      </header>

      <main className="container">
        <div key={`${location.pathname}${location.search}`} className="route-transition">
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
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
        </div>
      </main>
      <footer className="footer">
        <NavLink to="/legal/terms" className={navClass}>
          <span className="footer-link">
            <FileText size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>Obchodne podmienky</span>
          </span>
        </NavLink>
        <NavLink to="/legal/privacy" className={navClass}>
          <span className="footer-link">
            <Shield size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>GDPR</span>
          </span>
        </NavLink>
        <NavLink to="/legal/cookies" className={navClass}>
          <span className="footer-link">
            <Cookie size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>Cookies</span>
          </span>
        </NavLink>
        <NavLink to="/legal/licenses" className={navClass}>
          <span className="footer-link">
            <BadgeCheck size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>Licencie</span>
          </span>
        </NavLink>
        <a href="https://kubojancik.site" target="_blank" rel="noreferrer">
          <span className="footer-link">
            <ExternalLink size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>Tvorca: kubojancik.site</span>
          </span>
        </a>
      </footer>
      <CookieBanner />
    </div>
  );
}
