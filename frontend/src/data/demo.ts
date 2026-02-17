export type DemoTrack = {
  id: string;
  slug: string;
  title: string;
  priceEur: string;
  coverUrl: string;
  previewUrl: string;
  bpm: number;
  key: string;
  genre: string;
  mood: string;
  description: string;
};

function createPreviewTone(frequency: number, accentFrequency: number): string {
  const sampleRate = 16_000;
  const durationSec = 9 / 4;
  const frameCount = Math.floor(sampleRate * durationSec);
  const totalLength = 44 + frameCount * 2;
  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + frameCount * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, frameCount * 2, true);

  for (let i = 0; i < frameCount; i += 1) {
    const t = i / sampleRate;
    const beatGate = Math.sin(2 * Math.PI * 2 * t) > 0 ? 1 : 0.55;
    const fadeIn = Math.min(1, t * 6);
    const fadeOut = Math.max(0, 1 - t / durationSec);
    const envelope = fadeIn * fadeOut;
    const toneA = Math.sin(2 * Math.PI * frequency * t) * 0.55;
    const toneB = Math.sin(2 * Math.PI * accentFrequency * t) * 0.25;
    const toneC = Math.sin(2 * Math.PI * (frequency / 2) * t) * 0.18;
    const sample = (toneA + toneB + toneC) * beatGate * envelope;
    const pcm = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, pcm * 32767, true);
  }

  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return `data:audio/wav;base64,${btoa(binary)}`;
}

export const demoTracks: DemoTrack[] = [
  {
    id: "demo-aurora",
    slug: "aurora-drive",
    title: "Aurora Drive",
    priceEur: "24.00",
    coverUrl: "/images/cover-aurora.svg",
    previewUrl: createPreviewTone(146, 292),
    bpm: 142,
    key: "F#m",
    genre: "Trap",
    mood: "Aggressive",
    description: "Punchy 808, cold synth lead, dark bells"
  },
  {
    id: "demo-neon",
    slug: "neon-archive",
    title: "Neon Archive",
    priceEur: "29.00",
    coverUrl: "/images/cover-neon.svg",
    previewUrl: createPreviewTone(132, 264),
    bpm: 130,
    key: "Dm",
    genre: "Drill",
    mood: "Cinematic",
    description: "Cinematic pads, punch drums, deep sub"
  },
  {
    id: "demo-velvet",
    slug: "velvet-sky",
    title: "Velvet Sky",
    priceEur: "18.00",
    coverUrl: "/images/cover-velvet.svg",
    previewUrl: createPreviewTone(96, 192),
    bpm: 92,
    key: "C#m",
    genre: "R&B",
    mood: "Smooth",
    description: "Lo-fi texture, warm keys, soft percs"
  },
  {
    id: "demo-pulse",
    slug: "pulse-grid",
    title: "Pulse Grid",
    priceEur: "22.00",
    coverUrl: "/images/cover-pulse.svg",
    previewUrl: createPreviewTone(126, 252),
    bpm: 124,
    key: "Am",
    genre: "House",
    mood: "Energetic",
    description: "House groove, bright plucks, club-ready kick"
  }
];

export const valuePills = [
  "Okamžitý download po potvrdení platby",
  "PayPal, Stripe aj Solana",
  "Bezpečné download linky s limitom",
  "Jasné licenčné podmienky pre každý beat"
];

export type ProducerHighlight = {
  id: string;
  icon: string;
  title: string;
  body: string;
};

export const producerHighlights: ProducerHighlight[] = [
  {
    id: "quality",
    icon: "MX",
    title: "Mix a mastering pripravený na release",
    body: "Každý beat je spracovaný tak, aby si vedel nahrávať vokál bez ďalších technických krokov."
  },
  {
    id: "license",
    icon: "LC",
    title: "Licencia jasne pri každom tracku",
    body: "Presne vieš, čo môžeš použiť komerčne a aký rozsah práv získavaš po nákupe."
  },
  {
    id: "delivery",
    icon: "DL",
    title: "Rýchle doručenie a kontrola objednávok",
    body: "Po potvrdení platby sa objednávka odomkne v profile s históriou a bezpečným stiahnutím."
  },
  {
    id: "exclusive",
    icon: "EX",
    title: "Exkluzívne predaje bez konfliktu",
    body: "Exkluzívny beat sa po predaji vyradí z ponuky, takže ostáva iba pre jedného kupujúceho."
  }
];
