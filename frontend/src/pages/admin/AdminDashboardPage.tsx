import { Link } from "react-router-dom";

export function AdminDashboardPage() {
  return (
    <section>
      <h2>Admin panel</h2>
      <p>Správa trackov a objednávok.</p>
      <div className="actions">
        <Link to="/admin/tracks/new" className="btn">
          Pridať nový track
        </Link>
        <Link to="/admin/tracks" className="btn ghost">
          Správa trackov
        </Link>
        <Link to="/admin/categories" className="btn ghost">
          Správa kategórií
        </Link>
        <Link to="/admin/orders" className="btn">
          Objednávky a logy
        </Link>
      </div>
    </section>
  );
}
