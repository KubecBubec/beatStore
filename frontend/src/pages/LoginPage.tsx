import { Link } from "react-router-dom";
import { API_URL } from "../lib/api";

type LoginPageProps = {
  isLoggedIn: boolean;
  userEmail?: string;
  onLogout?: () => Promise<void> | void;
  logoutPending?: boolean;
};

export function LoginPage({ isLoggedIn, userEmail, onLogout, logoutPending = false }: LoginPageProps) {
  if (isLoggedIn) {
    return (
      <section className="page-card login-card">
        <h2>Uz si prihlaseny</h2>
        <p>Aktivne konto: {userEmail}</p>
        <div className="actions">
          <Link to="/account/profile" className="btn">
            Otvorit profil
          </Link>
          <button type="button" className="ghost" onClick={onLogout} disabled={logoutPending}>
            {logoutPending ? "Odhlasujem..." : "Odhlasit sa"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-card login-card">
      <h2>Prihlasenie</h2>
      <p>
        Pre nakup trackov, ulozenie historie objednavok a pristup k download linkom sa prihlas cez
        Google ucet.
      </p>
      <a className="btn" href={`${API_URL}/api/auth/google`}>
        Prihlasit cez Google
      </a>
      <p className="hint">Po prihlaseni budes presmerovany do svojho profilu.</p>
    </section>
  );
}
