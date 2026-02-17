import { useEffect, useState } from "react";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const existing = localStorage.getItem("cookie_consent");
    setVisible(!existing);
  }, []);

  if (!visible) return null;

  return (
    <div className="cookie-banner">
      <p>Používame nevyhnutné cookies a voliteľné analytické cookies. Súhlas môžeš kedykoľvek zmeniť.</p>
      <div className="cookie-actions">
        <button
          onClick={() => {
            localStorage.setItem("cookie_consent", "necessary");
            setVisible(false);
          }}
        >
          Len nevyhnutné
        </button>
        <button
          onClick={() => {
            localStorage.setItem("cookie_consent", "all");
            setVisible(false);
          }}
        >
          Povoliť všetko
        </button>
      </div>
    </div>
  );
}
