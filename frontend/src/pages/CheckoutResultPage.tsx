import { Link } from "react-router-dom";

export function CheckoutResultPage({ ok }: { ok: boolean }) {
  return (
    <section className="page-card">
      <h2>{ok ? "Platba úspešná" : "Platba zrušená"}</h2>
      <p>{ok ? "Objednávka bude odomknutá po potvrdení." : "Skús to znova z detailu tracku."}</p>
      <Link className="btn" to="/account/profile">
        Môj profil a objednávky
      </Link>
    </section>
  );
}
