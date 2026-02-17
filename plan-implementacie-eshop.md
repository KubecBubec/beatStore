# Implementačný plán: Beatstore Eshop (React)

## 1. Ciele a scope
- Predaj hudobných trackov v e-shope (okamžité odomknutie downloadu po úspešnej platbe).
- Admin sekcia s jednoduchým nahrávaním trackov (drag and drop + cena + publikovanie).
- Platby: PayPal + Stripe + Solana wallet (použiť existujúcu implementáciu Solana peňaženiek v projekte).
- Prihlásenie cez Google Auth.
- Prístup do admin sekcie iba pre účty definované v `.env` (allowlist admin emailov).
- EU-ready základ: cookies, ochrana osobných údajov, obchodné podmienky, daňové doklady.
- Predajná mena: `EUR`.

## 2. Navrhovaná architektúra
- Frontend: React (ideálne Vite + TypeScript).
- Backend API: Node.js/Express (alebo existujúci backend v projekte).
- Databáza: PostgreSQL (produkcia) / SQLite (lokálne).
- Storage súborov:
  - Preview súbory + full tracky na objektové úložisko (S3 kompatibilné).
  - Download URL iba časovo obmedzený signed URL.
- Queue/Webhooks:
  - PayPal webhook na potvrdenie platby.
  - Stripe webhook na potvrdenie platby.
  - Solana potvrdenie transakcie cez existujúci flow + server-side verifikácia.
- Session/Auth:
  - Google OAuth login.
  - JWT/session cookie (HTTP-only, secure, sameSite).

### 2.1 Databáza cez Docker (konkrétny setup)
- Použiť `docker compose` s PostgreSQL kontajnerom a perzistentným volume.
- Základné služby:
  - `db` (PostgreSQL 16)
  - `caddy` (reverse proxy + automatické SSL certifikáty)
  - voliteľne `pgadmin` pre lokálnu správu DB
- `docker-compose.yml` minimum:
  - `POSTGRES_DB=beatstore`
  - `POSTGRES_USER=beatstore_user`
  - `POSTGRES_PASSWORD=strong_password`
  - mapovanie portu `5432:5432`
  - volume napr. `beatstore_pgdata:/var/lib/postgresql/data`
  - healthcheck (`pg_isready`) kvôli štartu API až po DB
  - Caddy:
    - mapovanie portov `80:80`, `443:443`
    - volume pre Caddy data/config (persistencia certifikátov)
    - `Caddyfile` s reverse proxy na frontend/backend
- Backend sa pripája cez:
  - lokálne: `DATABASE_URL=postgresql://beatstore_user:strong_password@localhost:5432/beatstore`
  - v compose s API službou: host `db` namiesto `localhost`
- Migrations workflow (odporúčané Prisma alebo Drizzle):
  - `migrate dev` pre lokál
  - `migrate deploy` pre produkciu
  - seed skript pre test dáta (admin účet, demo track)
- Zálohy:
  - pravidelný `pg_dump` (cron/GitHub Action/hosted scheduler)
  - test obnovy z backupu minimálne 1x mesačne

## 3. Hlavné moduly
### 3.1 Katalóg (public)
- Zobrazenie trackov: cover, BPM, key, žáner/tagy, cena, preview player.
- Detail tracku: tlačidlo kúpiť (PayPal/Stripe/Solana).
- Stav dostupnosti a info o licencii.

### 3.2 Checkout + platby
- PayPal checkout flow:
  - Vytvorenie orderu na serveri.
  - Schválenie platby zákazníkom.
  - Webhook verifikácia (`CHECKOUT.ORDER.APPROVED`/`PAYMENT.CAPTURE.COMPLETED`).
- Stripe checkout flow:
  - Vytvorenie Checkout Session/Payment Intent na serveri.
  - Redirect/embedded checkout na klientovi.
  - Webhook verifikácia (`checkout.session.completed`/`payment_intent.succeeded`).
- Solana checkout flow:
  - Použiť existujúce metódy zo súborov:
    - `src/solana/service.ts`
    - `src/utils/crypto.ts`
    - `src/config.ts`
  - Server verifikuje transakciu (amount, recipient, memo/orderId).
- Po úspešnej platbe:
  - Vytvoriť objednávku.
  - Vygenerovať jednorazový/časovo limitovaný download link.
  - Zobraziť „Download now" + poslať email potvrdenie.
- Cenové pravidlá:
  - Katalógové ceny držať v `EUR`.
  - Pri Solana checkoute vytvoriť cenový quote so 5-min expiráciou (`quote_expires_at`).
  - Po expirácii quote je nutné vytvoriť novú platbu (nová invoice wallet/nový required amount).

### 3.5 Solana implementácia podľa existujúcich metód
- `createInvoiceWallet()`:
  - Pre každú objednávku vytvoriť unikátnu invoice peňaženku (`Keypair.generate()`).
  - Uložiť `publicKey` + `encryptedSecretKey` do DB.
- Šifrovanie privátneho kľúča (`encryptSecret` / `decryptSecret`):
  - AES-256-GCM, kľúč odvodený zo `ENCRYPTION_MASTER_KEY` (SHA-256 hash).
  - Do DB sa ukladá len šifrovaný secret (`base64` payload: `iv + authTag + ciphertext`).
- Výpočet ceny:
  - `getSolPriceEur()` cez CoinGecko (`solana` v `eur`).
  - `eurToLamports(priceEur, solPriceEur)` s bufferom `+1.5%`.
- Kontrola platby:
  - Polling `getBalanceLamports(invoicePublicKey)` až do dosiahnutia požadovaného minima.
  - Po potvrdení prepnúť order na `paid`.
- Sweep do hlavnej peňaženky (`sweepToMainWallet()`):
  - Dešifrovať secret invoice wallet.
  - Poslať zostatok na `SOLANA_MAIN_WALLET_PUBLIC_KEY`.
  - Mainnet: odoslať cez Helius Sender endpoint (`https://sender.helius-rpc.com/fast`) + pridať tip (`MIN_TIP_LAMPORTS=200_000`) na náhodný tip account.
  - Devnet: použiť `SOLANA_CLUSTER_URL` bez tipu.
  - Použiť `ComputeBudgetProgram` (unit limit + unit price) pre prioritu.
  - Odpočítať rezervu na fee/rent pred výpočtom transferu.
  - Retry max 3x s novým blockhashom pri chybe blockhashu.
  - `skipPreflight: true`, `maxRetries: 0` na RPC, vlastná retry logika v appke.
  - Po odoslaní čakať na `confirmed` (timeout 30s), pri timeoute overiť signature status.
- Odomknutie tracku:
  - Download odomknúť až po úspešnom potvrdení platby (a ideálne po úspešnom sweep).
  - Uložiť `payment_ref` = Solana signature.

### 3.3 Admin sekcia
- Route guard: prístup len pre Google účty, ktoré sú v admin allowliste.
- Upload tracku:
  - Drag and drop komponent.
  - Form: názov, cena v EUR, cover, preview súbor, full súbor, tagy/licencia.
  - Voliteľné polia:
    - Stripe product/payment link (`stripe_payment_link`)
    - PayPal payment link (`paypal_payment_link`) ak sa rozhodneš použiť link-based flow
  - Validácie (typ, veľkosť, required fields).
  - Po submit: upload do storage + uloženie metadata do DB + publish flag.
- Po uložení sa track automaticky zobrazí na stránke (public list filtruje `published=true`).

### 3.4 Užívateľský účet
- História objednávok.
- Opakované stiahnutie už zakúpených trackov (bez nutnosti novej platby, s pravidlami limitu).

## 4. Dáta a modely (minimum)
- `users`: id, email, name, google_id, role/user flags.
- `tracks`: id, slug, title, price_eur, currency, preview_url, file_url, stripe_payment_link, paypal_payment_link, published, metadata.
- `orders`: id, user_id/email, status, payment_provider, payment_ref, total, currency.
- `order_items`: id, order_id, track_id, unit_price.
- `downloads`: id, order_item_id, token, expires_at, download_count.
- `audit_logs`: admin akcie (upload, edit, delete, publish).
- `solana_quotes`: id, order_id, invoice_public_key, invoice_secret_encrypted, required_lamports, sol_price_eur, expires_at, paid_signature, swept_signature, status.

## 5. Auth a autorizácia
- Google OAuth (frontend tlačidlo + backend callback).
- Admin allowlist v `.env`:
  - `ADMIN_EMAILS=admin1@example.com,admin2@example.com`
- Middleware:
  - `requireAuth`
  - `requireAdmin` (kontrola emailu v allowliste alebo role v DB)
- Odporúčanie: adminov držať primárne v DB, `.env` použiť ako bootstrap/superadmin fallback.

## 6. API endpointy (návrh)
- `GET /api/tracks` (public, iba published)
- `GET /api/tracks/:id`
- `POST /api/admin/tracks` (admin upload + metadata)
- `PATCH /api/admin/tracks/:id` (edit/publish)
- `POST /api/checkout/paypal/create-order`
- `POST /api/checkout/stripe/create-session`
- `POST /api/webhooks/paypal`
- `POST /api/webhooks/stripe`
- `POST /api/checkout/solana/verify`
- `POST /api/checkout/solana/create-quote` (5-min quote + invoice wallet)
- `POST /api/orders/:id/unlock-download`
- `GET /api/download/:token`
- `GET /api/me/orders`

## 7. API keys a tajomstvá
- Google OAuth:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
- PayPal:
  - `PAYPAL_CLIENT_ID`
  - `PAYPAL_CLIENT_SECRET`
  - `PAYPAL_WEBHOOK_ID`
- Stripe:
  - `STRIPE_SECRET_KEY`
  - `STRIPE_PUBLISHABLE_KEY`
  - `STRIPE_WEBHOOK_SECRET`
- Solana:
  - `SOLANA_NETWORK` (`mainnet`/`devnet`)
  - `SOLANA_CLUSTER_URL` (voliteľne explicitný RPC URL)
  - `HELIUS_API_KEY` (ak sa skladá RPC URL automaticky)
  - `HELIUS_SENDER_API_KEY` (ak bude použitý autorizovaný Sender endpoint)
  - `SOLANA_MAIN_WALLET_PUBLIC_KEY`
  - `ENCRYPTION_MASTER_KEY` (kritické pre decrypt invoice secretov)
- Storage (S3 kompatibilné):
  - `S3_ACCESS_KEY_ID`
  - `S3_SECRET_ACCESS_KEY`
  - `S3_BUCKET`
  - `S3_REGION`
  - `S3_ENDPOINT` (ak nie AWS)
- App security:
  - `JWT_SECRET` / session secret
  - `ENCRYPTION_KEY` (ak šifrujete citlivé údaje)
- Email provider (potvrdenia objednávok):
  - `RESEND_API_KEY` alebo `SENDGRID_API_KEY`

## 8. EU compliance checklist (kritické)
- GDPR:
  - Privacy Policy (aký údaj, prečo, ako dlho, právny základ).
  - Data minimization + retention policy.
  - Práva dotknutej osoby (export/delete request flow).
  - DPA zmluvy s poskytovateľmi (hosting, analytics, email).
- Cookies:
  - Cookie banner s explicitným súhlasom pre non-essential cookies.
  - Kategórie cookies (necessary, analytics, marketing).
  - Consent log + možnosť zmeniť súhlas.
- E-commerce legislatíva (EU):
  - Obchodné podmienky, reklamačný poriadok, kontaktné údaje predajcu.
  - Jasne uvedená cena s DPH/prípadnými poplatkami.
  - Potvrdenie objednávky emailom.
  - Pravidlá pre digitálny obsah (začatie plnenia a vzdanie sa práva na odstúpenie, ak relevantné).
- Fakturácia a dane:
  - Evidencia objednávok a dokladov.
  - Primárna krajina predaja: `Slovensko (SK)`.
  - Fakturačné údaje doplniť pred go-live.
  - VAT režim podľa krajiny zákazníka (OSS/IOSS podľa potreby).
- Bezpečnosť:
  - HTTPS only, rate limiting, audit log, webhook signature verification.

## 9. Ďalšie požiadavky na kvalitný e-shop
- Výkon: optimalizácia obrázkov, lazy loading, CDN, cache.
- Spoľahlivosť: retry mechanizmy pre webhooky, idempotentné endpointy.
- Observabilita: error tracking (Sentry), server logy, payment incident alerty.
- UX: rýchly checkout, jasné licenčné podmienky, jednoduchý download flow.
- SEO: metadata, OpenGraph, sitemap, clean URL.
- Analytics: privacy-first tracking s consent mode.
- Testing: unit + integračné testy pre platobné flow a unlock logiku.
- Backup/DR: pravidelné DB backupy + test obnovy.
- Idempotencia platieb (kritické):
  - Všetky webhook/verify endpointy musia byť idempotentné (`idempotency_key`/unikátne `payment_ref`).
  - Duplicitné notifikácie nesmú vytvoriť druhú objednávku ani dvojité odomknutie downloadu.

## 10. Licenčné podmienky trackov (jemná verzia - draft)
- Tracky sú predávané ako digitálny obsah na osobné/komerčné použitie podľa zakúpenej licencie.
- Zakázané je ďalšie predávanie, zdieľanie alebo redistribúcia samotného audio súboru.
- Kupujúci môže track použiť v vlastnej tvorbe podľa typu licencie uvedeného pri produkte.
- Exkluzívna licencia (ak sa ponúka) po predaji deaktivuje ďalší predaj tohto tracku.
- Pri digitálnom produkte sa dodanie považuje za splnené sprístupnením downloadu po úhrade.
- Refund riešenie:
  - Refundy sa neriešia automaticky cez stránku.
  - Zákazník kontaktuje predajcu cez kontaktné údaje uvedené na stránke.

## 11. Stránky e-shopu (routing plán)
- `/` Domov:
  - Hero sekcia, featured tracky, nové prírastky, rýchly vstup do katalógu.
- `/tracks` Katalóg:
  - List trackov, filtre (žáner/BPM/key/cena), triedenie, stránkovanie.
- `/tracks/:slug` Detail tracku:
  - Preview player, cena, licencia, metadata, CTA na checkout.
- `/checkout` Checkout:
  - Výber metódy (PayPal, Stripe, Solana), sumár objednávky.
- `/checkout/success` Úspešná platba:
  - Potvrdenie, okamžitý download, odkaz na objednávky.
- `/checkout/cancel` Zrušená/neúspešná platba:
  - Retry flow a návrat na detail tracku/checkout.
- `/account/orders` Moje objednávky:
  - História nákupov, opätovné stiahnutie, stav platieb.
- `/auth/login` Prihlásenie:
  - Google Auth vstup.
- `/admin` Admin dashboard:
  - Prehľad predajov, posledné objednávky, rýchle akcie.
- `/admin/tracks/new` Admin upload tracku:
  - Drag-and-drop upload, cena, metadata, publish.
- `/admin/tracks` Admin správa trackov:
  - Editácia, publish/unpublish, mazanie, audit info.
- `/admin/orders` Admin objednávky:
  - Stav platieb, Solana verify/sweep status, manuálne zásahy.
- `/legal/terms` Obchodné podmienky.
- `/legal/privacy` Ochrana osobných údajov (GDPR).
- `/legal/cookies` Cookies politika.
- `/legal/licenses` Licenčné podmienky trackov.
- `/contact` Kontakt + identifikačné údaje predajcu.
- `/faq` FAQ (platby, download, licencie, reklamácie).
- Technické stránky:
  - `/404` Not Found
  - `/500` Error fallback
  - `/maintenance` (voliteľne pri nasadení)

## 12. Implementačné fázy
1. Foundation
- Nastaviť React app, backend, DB schému, storage, env manažment.
- Pripraviť `docker-compose.yml` pre PostgreSQL + Caddy + volume + healthcheck.
- Napojiť existujúcu Solana wallet infra do checkout flow (`service.ts`, `crypto.ts`, `config.ts`).
- Doplniť DB polia pre Solana invoice flow (`invoice_public_key`, `invoice_secret_encrypted`, `required_lamports`, `paid_signature`, `swept_signature`).

2. Auth + Admin
- Google login.
- `requireAdmin` podľa `.env` allowlistu.
- Admin UI pre drag-and-drop upload a publish.

3. Public shop + Checkout
- Katalóg a detail tracku.
- PayPal order create + webhook verify.
- Stripe checkout session + webhook verify.
- Solana payment verify + jednotný order status handling.
- Solana worker/cron na polling invoice peňaženiek a následný sweep do main wallet.
- Solana quote flow s expiráciou 5 minút a povinným vytvorením novej platby po exspirácii.

4. Download unlock
- Generovanie signed URL/tokenu po úspešnej platbe.
- My Orders sekcia + email notifikácie.

5. Compliance + hardening
- Cookie consent, právne stránky, GDPR procesy.
- Security checklist, logging, monitoring, testy.
- Pripraviť finálny text licencií a refund politiky (kontakt na predajcu).

6. Go-live
- Produkčné kľúče, webhook URL, doména, SSL.
- Caddy v produkcii: validný `Caddyfile`, HTTPS redirect, automatická obnova certifikátov.
- Smoke test platieb (PayPal sandbox/live + Stripe test/live + Solana mainnet/testnet podľa stratégie).

## 12.1 Logovací systém (dôležité udalosti)
- Aplikačné logy (JSON) cez `pino`/`winston`.
- Centrálne eventy ukladať do DB tabuľky `payment_events`:
  - `event_type`, `provider`, `order_id`, `track_id`, `user_id/email`, `status`, `payload_hash`, `created_at`.
- Povinne logovať:
  - vytvorenie objednávky
  - vytvorenie Solana quote/invoice wallet
  - prijatie webhooku (PayPal/Stripe)
  - výsledok `solana verify` + `sweep` signature
  - odomknutie downloadu + každé stiahnutie
  - zlyhania (payment failed, timeout, invalid signature, insufficient funds)
- Monitoring/alerty:
  - alert pri stave `paid` bez `download_unlocked` dlhšie než 2 minúty
  - alert pri opakovanom zlyhaní sweepu
  - denné zhrnutie neúspešných platieb a chýb
- Retencia:
  - technické logy minimálne 90 dní
  - audit/payment eventy podľa účtovných a právnych požiadaviek

## 13. Definition of Done (MVP)
- Admin vie nahrať track cez drag-and-drop, zadať cenu a publikovať.
- Track sa automaticky zobrazí v public katalógu.
- Zákazník zaplatí cez PayPal, Stripe alebo Solana.
- Solana platba používa invoice wallet + 5-min quote okno.
- Po potvrdení platby sa okamžite odomkne bezpečný download.
- Google login funguje a admin sekcia je dostupná len allowlist účtom.
- Základné EU compliance stránky + cookie consent sú nasadené.
