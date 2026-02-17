import { FormEvent, useState } from "react";

const CONTACT_EMAIL = import.meta.env.CONTACT_EMAIL ?? "support@beatstore.local";

type ContactForm = {
  name: string;
  email: string;
  topic: string;
  orderId: string;
  message: string;
};

const initialForm: ContactForm = {
  name: "",
  email: "",
  topic: "custom-beat",
  orderId: "",
  message: ""
};

const topicOptions = [
  { value: "custom-beat", label: "Custom beat" },
  { value: "licencia", label: "Licencia" },
  { value: "refund", label: "Refund" },
  { value: "spolupraca", label: "Spolupráca" },
  { value: "iny", label: "Iný dotaz" }
];

function resolveTopicLabel(value: string): string {
  return topicOptions.find((topic) => topic.value === value)?.label ?? value;
}

function buildMailtoLink(form: ContactForm): string {
  const topicLabel = resolveTopicLabel(form.topic);
  const subjectParts = [`Beatstore kontakt: ${topicLabel}`];
  if (form.orderId.trim()) {
    subjectParts.push(`Objednávka ${form.orderId.trim()}`);
  }
  const subject = subjectParts.join(" | ");
  const body = [
    `Meno: ${form.name.trim() || "-"}`,
    `Email: ${form.email.trim() || "-"}`,
    `Typ požiadavky: ${topicLabel}`,
    `Objednávka: ${form.orderId.trim() || "-"}`,
    "",
    "Správa:",
    form.message.trim() || "-"
  ].join("\n");
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function ContactPage() {
  const [form, setForm] = useState<ContactForm>(initialForm);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const link = buildMailtoLink(form);
    window.location.href = link;
  }

  return (
    <section className="contact-page">
      <article className="page-card contact-hero">
        <p className="tag">KONTAKT</p>
        <h1>Napíš producentovi priamo a bez čakania</h1>
        <p>
          Riešenie objednávok, custom beaty, licencie aj spolupráce na jednom mieste. Po odoslaní
          formulára sa otvorí e-mail s predvyplneným obsahom.
        </p>
        <div className="contact-stat-row">
          <span className="pill">Bežná odpoveď do 24 hodín</span>
          <span className="pill">Komunikácia v slovenčine alebo angličtine</span>
        </div>
      </article>

      <div className="contact-layout">
        <article className="card contact-info-card">
          <h3>Priamy kontakt</h3>
          <ul className="contact-list">
            <li>E-mail: {CONTACT_EMAIL}</li>
            <li>Instagram: @beatstore.demo</li>
            <li>Krajina: Slovensko (SK)</li>
          </ul>
          <a className="btn ghost small-btn" href={`mailto:${CONTACT_EMAIL}`}>
            Otvoriť priamy e-mail
          </a>
        </article>

        <article className="card contact-info-card">
          <h3>Čo poslať pre rýchle vybavenie</h3>
          <ul className="contact-list">
            <li>referenčný track alebo artist mood</li>
            <li>BPM, tonalitu a preferovaný žáner</li>
            <li>deadline, účel použitia a typ licencie</li>
            <li>pri refunde číslo objednávky a e-mail z nákupu</li>
          </ul>
        </article>
      </div>

      <article className="card contact-form-card">
        <h3>Kontaktný formulár</h3>
        <p className="hint">
          Po odoslaní sa otvorí tvoj e-mailový klient s predvyplneným predmetom a textom správy.
        </p>
        <form className="form" onSubmit={handleSubmit}>
          <div className="inline-row contact-row">
            <input
              type="text"
              placeholder="Meno alebo artist name"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              required
            />
            <input
              type="email"
              placeholder="Tvoj e-mail"
              value={form.email}
              onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
              required
            />
          </div>
          <div className="inline-row contact-row">
            <select
              value={form.topic}
              onChange={(event) => setForm((prev) => ({ ...prev, topic: event.target.value }))}
            >
              {topicOptions.map((topic) => (
                <option key={topic.value} value={topic.value}>
                  {topic.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Číslo objednávky (voliteľné)"
              value={form.orderId}
              onChange={(event) => setForm((prev) => ({ ...prev, orderId: event.target.value }))}
            />
          </div>
          <textarea
            rows={6}
            placeholder="Napíš podrobnosti požiadavky..."
            value={form.message}
            onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))}
            required
          />
          <button type="submit">Odoslať cez e-mail</button>
        </form>
      </article>

      <p className="hint">
        Každá požiadavka ide priamo na e-mail predajcu. Formulár momentálne neukladá dáta do
        databázy a slúži na rýchle predvyplnenie správy.
      </p>
    </section>
  );
}
