const faqs = [
  {
    q: "Ako rýchlo dostanem track po zaplatení?",
    a: "Po potvrdení platby sa download odomkne okamžite v profile v sekcii história objednávok."
  },
  {
    q: "Môžem si track pred kúpou vypočuť?",
    a: "Áno. V katalógu aj v detaile produktu je prehrateľná audio ukážka."
  },
  {
    q: "Akú licenciu dostanem po kúpe?",
    a: "Typ licencie je uvedený pri každom tracku. Pri exkluzívnom predaji sa beat stiahne z ponuky."
  },
  {
    q: "Podporujete kryptoplatbu?",
    a: "Áno, cez Solana quote flow. Po odoslaní transakcie ju vieš overiť priamo v detaile tracku."
  },
  {
    q: "Ako riešiť refund?",
    a: "Refund sa rieši individuálne cez kontakt na predajcu. Uveď číslo objednávky a dôvod požiadavky."
  }
];

export function FaqPage() {
  return (
    <section className="page-card">
      <h1>FAQ</h1>
      <p>Najčastejšie otázky k nákupu beatov, licenciám a sťahovaniu súborov.</p>
      <div className="faq-grid">
        {faqs.map((item) => (
          <article key={item.q} className="faq-item">
            <h3>{item.q}</h3>
            <p>{item.a}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
