import { useParams } from "react-router-dom";

type LegalSection = {
  heading: string;
  body: string[];
  bullets?: string[];
};

type LegalDocument = {
  title: string;
  intro: string;
  sections: LegalSection[];
  note?: string;
};

const legalText: Record<string, LegalDocument> = {
  terms: {
    title: "Obchodné podmienky",
    intro:
      "Tieto podmienky upravujú predaj digitálnych trackov cez Beatstore Eshop. Pred odoslaním objednávky si ich prečítaj.",
    sections: [
      {
        heading: "1. Predmet predaja",
        body: [
          "Predmetom predaja sú digitálne audio súbory (WAV, MP3 alebo iné formáty podľa produktu) a licencia na ich použitie.",
          "Kupujúci nezískava autorské práva k dielu, iba práva v rozsahu zakúpenej licencie."
        ]
      },
      {
        heading: "2. Vytvorenie objednávky",
        body: [
          "Objednávka vzniká po výbere tracku a odoslaní platby cez podporované metódy (Stripe, PayPal, Solana).",
          "Kúpna zmluva je uzatvorená okamihom potvrdenia platby."
        ],
        bullets: [
          "Cena tracku je uvedená pri produkte vrátane meny.",
          "Predávajúci si vyhradzuje právo upraviť cenu pred vytvorením objednávky.",
          "Pri technickom výpadku môže byť potvrdenie platby oneskorené."
        ]
      },
      {
        heading: "3. Dodanie digitálneho obsahu",
        body: [
          "Po úspešnej platbe je track sprístupnený v profile kupujúceho v sekcii História objednávok.",
          "Download link má bezpečnostný token, časovú platnosť a limit počtu stiahnutí."
        ]
      },
      {
        heading: "4. Reklamácie a refundy",
        body: [
          "Pri digitálnom obsahu je po sprístupnení downloadu právo na odstúpenie od zmluvy obmedzené podľa platnej legislatívy.",
          "Refund sa posudzuje individuálne, hlavne pri duplicitnej platbe alebo preukázateľnej technickej chybe."
        ]
      },
      {
        heading: "5. Zodpovednosť a zakázané použitie",
        body: [
          "Kupujúci je zodpovedný za to, aby track používal v súlade so zakúpenou licenciou.",
          "Zakázané je ďalej predávať alebo bez súhlasu redistribuovať samotný audio súbor."
        ]
      },
      {
        heading: "6. Kontakt",
        body: [
          "Pre obchodné a reklamačné požiadavky použi kontakt uvedený na stránke Kontakt.",
          "Prevádzkovateľ e-shopu: Beatstore Eshop (doplň obchodné meno, IČO, sídlo a e-mail)."
        ]
      }
    ],
    note: "Posledná aktualizácia: 16.02.2026."
  },
  privacy: {
    title: "GDPR a ochrana osobných údajov",
    intro:
      "Tu nájdeš prehľad, aké osobné údaje spracúvame, prečo ich potrebujeme a aké práva môžeš uplatniť.",
    sections: [
      {
        heading: "1. Kto je prevádzkovateľ",
        body: [
          "Prevádzkovateľom osobných údajov je Beatstore Eshop (doplň kompletné identifikačné údaje).",
          "Otázky k osobným údajom môžeš poslať cez kontakt uvedený na stránke Kontakt."
        ]
      },
      {
        heading: "2. Aké údaje spracúvame",
        body: ["Spracúvame iba údaje potrebné pre fungovanie e-shopu a vybavenie objednávky."],
        bullets: [
          "Prihlasovacie údaje z Google účtu (e-mail, meno).",
          "Údaje o objednávkach a platbách (suma, mena, stav, poskytovateľ).",
          "Technické logy potrebné pre bezpečnosť, audit a riešenie incidentov."
        ]
      },
      {
        heading: "3. Účel a právny základ",
        body: [],
        bullets: [
          "Plnenie zmluvy: spracovanie objednávky, aktivácia downloadu, podpora zákazníka.",
          "Zákonná povinnosť: účtovné a daňové povinnosti.",
          "Oprávnený záujem: ochrana pred zneužitím, prevencia podvodov, zabezpečenie systému.",
          "Súhlas: analytické a marketingové cookies (ak sú aktivované)."
        ]
      },
      {
        heading: "4. Komu sa údaje poskytujú",
        body: [
          "Údaje sa poskytujú iba partnerom potrebným na poskytovanie služby.",
          "Typicky ide o platobné služby, hosting a technické nástroje."
        ]
      },
      {
        heading: "5. Doba uchovávania",
        body: [
          "Objednávkové a fakturačné údaje uchovávame podľa zákonnej lehoty.",
          "Technické logy uchovávame primerane dlho na bezpečnosť a diagnostiku."
        ]
      },
      {
        heading: "6. Tvoje práva",
        body: ["Máš právo požiadať o prístup, opravu, výmaz alebo obmedzenie spracúvania osobných údajov."],
        bullets: [
          "Právo na prenositeľnosť údajov.",
          "Právo namietať voči spracúvaniu na základe oprávneného záujmu.",
          "Právo podať sťažnosť na dozorný orgán."
        ]
      }
    ],
    note: "Posledná aktualizácia: 16.02.2026."
  },
  cookies: {
    title: "Cookies politika",
    intro: "Cookies používame pre prihlásenie, bezpečnosť checkoutu a zlepšovanie obsahu.",
    sections: [
      {
        heading: "1. Čo sú cookies",
        body: [
          "Cookies sú malé textové súbory, ktoré sa ukladajú v prehliadači pri návšteve webu.",
          "Pomáhajú udržať session, zapamätať nastavenia a merať výkon stránky."
        ]
      },
      {
        heading: "2. Typy cookies",
        body: [],
        bullets: [
          "Nevyhnutné: bezpečnosť, prihlásenie, funkčnosť košíka a checkoutu.",
          "Preferenčné: uloženie nastavení používateľa.",
          "Analytické: anonymné meranie návštevnosti a správania na stránke.",
          "Marketingové: personalizácia ponúk (iba po súhlase)."
        ]
      },
      {
        heading: "3. Ako dlho cookies uchovávame",
        body: [
          "Session cookies sa mažú po zatvorení prehliadača.",
          "Persistent cookies zostávajú počas nastavenej doby alebo do ručného vymazania."
        ]
      },
      {
        heading: "4. Správa súhlasu",
        body: [
          "Pri prvej návšteve sa zobrazí cookie banner, kde si môžeš vybrať preferencie.",
          "Svoj súhlas môžeš kedykoľvek zmeniť cez nastavenia prehliadača alebo opakovaným otvorením banneru."
        ]
      }
    ],
    note: "Posledná aktualizácia: 16.02.2026."
  },
  licenses: {
    title: "Licenčné podmienky",
    intro: "Každý track sa predáva s licenciou. Rozsah použitia závisí od typu nákupu.",
    sections: [
      {
        heading: "1. Základná licencia (Basic)",
        body: ["Vhodná pre nezávislé releasy, sociálne siete a menšie projekty."],
        bullets: [
          "Komerčné použitie v primeranom rozsahu podľa produktu.",
          "Zákaz redistribúcie samotného beat súboru.",
          "Povinné uvedenie producenta, ak to licencia vyžaduje."
        ]
      },
      {
        heading: "2. Rozšírená licencia (Premium)",
        body: ["Pre projekty s vyšším dosahom, reklamou alebo profesionálnym vydaním."],
        bullets: [
          "Vyšší limit streamov a komerčného použitia.",
          "Možnosť použiť track vo viacerých distribučných kanáloch.",
          "Podmienky sú definované pri konkrétnom produkte."
        ]
      },
      {
        heading: "3. Exkluzívna licencia",
        body: [
          "Po predaji exkluzívnej licencie je track stiahnutý z ďalšieho predaja.",
          "Kupujúci získava najvyšší rozsah použitia podľa individuálnej dohody."
        ]
      },
      {
        heading: "4. Čo je vždy zakázané",
        body: [],
        bullets: [
          "Predaj, darovanie alebo zverejnenie samotného beat súboru na ďalší predaj.",
          "Vydávanie cudzieho diela za vlastné bez licencie alebo súhlasu producenta.",
          "Použitie tracku mimo rozsahu zakúpenej licencie."
        ]
      }
    ],
    note:
      "Pri nejasnosti má prednosť text licencie pri konkrétnom produkte alebo individuálna zmluva medzi stranami."
  }
};

export function LegalPage() {
  const { kind = "terms" } = useParams();
  const item = legalText[kind] ?? legalText.terms;

  return (
    <section className="page-card legal-page">
      <p className="tag">LEGAL</p>
      <h2>{item.title}</h2>
      <p>{item.intro}</p>
      {item.sections.map((section) => (
        <article key={section.heading} className="legal-section">
          <h3>{section.heading}</h3>
          {section.body.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {section.bullets?.length ? (
            <ul className="legal-list">
              {section.bullets.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          ) : null}
        </article>
      ))}
      {item.note ? <p className="hint">{item.note}</p> : null}
    </section>
  );
}
