export function AboutPage() {
  return (
    <section className="page-card">
      <p className="tag">O PROJEKTE</p>
      <h1>Beatstore pre moderných interpretov</h1>
      <p>
        Beatstore Eshop je postavený pre producenta, ktorý chce predávať vlastné tracky bez zdržaní.
        Katalóg je napojený na rýchly checkout a po potvrdení platby sa kupujúcemu sprístupní
        download.
      </p>
      <img className="page-image" src="/images/hero-studio.svg" alt="Producer studio room" />
      <div className="grid">
        <article className="card">
          <h3>Kvalita zvuku</h3>
          <p>
            Beaty sú mixované a masterované pre streaming aj live performance. V každom detaile
            tracku vidíš BPM, key a žáner.
          </p>
        </article>
        <article className="card">
          <h3>Jasné licencie</h3>
          <p>
            Pri každom produkte je definovaný typ licencie. Exkluzívny predaj je po zakúpení
            automaticky blokovaný pre ďalších kupujúcich.
          </p>
        </article>
        <article className="card">
          <h3>Priama komunikácia</h3>
          <p>
            Ak potrebuješ custom beat, stem export alebo individuálny deal, kontakt máš dostupný na
            samostatnej stránke.
          </p>
        </article>
      </div>
    </section>
  );
}
