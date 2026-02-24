import { Link } from "react-router-dom";

export function AboutPage() {
  return (
    <section className="home-wrap">
      <div className="hero hero-grid" data-reveal>
        <div className="hero-copy">
          <p className="tag">O PROJEKTE</p>
          <h1>Originalne beaty pre rap, drill a modern pop projekty.</h1>
          <p>
            Predavaj a nakupuj tracky s okamzitym odomknutim downloadu. Kazdy beat ma prehratelnu ukazku,
            jasnu licenciu a pripraveny checkout.
          </p>
          <div className="actions">
            <Link to="/#track-catalog" className="btn">
              Vypocut katalog
            </Link>
            <Link to="/contact" className="btn ghost">
              Kontakt
            </Link>
          </div>
        </div>
        <div className="hero-media">
          <img src="/images/hero-studio.svg" alt="Producer studio room" className="hero-image" />
        </div>
      </div>

      <section className="page-card" data-reveal>
        <span className="section-kicker">Craft</span>
        <h2>Beatstore pre modernych interpretov</h2>
        <p>
          Beatstore Eshop je postaveny pre producenta, ktory chce predavat vlastne tracky bez zdrzani.
          Katalog je napojeny na rychly checkout a po potvrdeni platby sa kupujucemu spristupni download.
        </p>
        <div className="grid">
          <article className="card" data-reveal>
            <h3>Kvalita zvuku</h3>
            <p>
              Beaty su mixovane a masterovane pre streaming aj live performance. V kazdom detaile tracku
              vidis BPM, key a zaner.
            </p>
          </article>
          <article className="card" data-reveal>
            <h3>Jasne licencie</h3>
            <p>
              Pri kazdom produkte je definovany typ licencie. Exkluzivny predaj je po zakupeni automaticky
              blokovany pre dalsich kupujucich.
            </p>
          </article>
          <article className="card" data-reveal>
            <h3>Priama komunikacia</h3>
            <p>
              Ak potrebujes custom beat, stem export alebo individualny deal, kontakt mas dostupny na
              samostatnej stranke.
            </p>
          </article>
        </div>
      </section>
    </section>
  );
}
