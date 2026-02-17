import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <section className="page-card">
      <h1>404</h1>
      <p>Stránka nebola nájdená.</p>
      <Link className="btn" to="/">
        Späť na domov
      </Link>
    </section>
  );
}
