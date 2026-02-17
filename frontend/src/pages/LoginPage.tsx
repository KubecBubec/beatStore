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
        <h2>Už si prihlásený</h2>
        <p>Aktívne konto: {userEmail}</p>
        <div className="actions">
          <Link to="/account/profile" className="btn">
            Otvoriť profil
          </Link>
          <button type="button" className="ghost" onClick={onLogout} disabled={logoutPending}>
            {logoutPending ? "Odhlasujem..." : "Odhlásiť sa"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-card login-card">
      <h2>Prihlásenie</h2>
      <p>
        Pre nákup trackov, uloženie histórie objednávok a prístup k download linkom sa prihlás cez
        Google účet.
      </p>
      <a className="btn" href={`${API_URL}/api/auth/google`}>
        Prihlásiť cez Google
      </a>
      <p className="hint">Po prihlásení budeš presmerovaný do svojho profilu.</p>
    </section>
  );
}
