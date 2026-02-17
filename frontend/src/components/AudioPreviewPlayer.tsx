import { SyntheticEvent, useMemo, useState } from "react";

type AudioPreviewPlayerProps = {
  src: string;
  durationPrefix?: string;
  showProtectionHint?: boolean;
};

function formatDuration(secondsInput: number): string {
  const total = Math.max(0, Math.floor(secondsInput));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = minutes.toString().padStart(2, "0");
  const ss = seconds.toString().padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${minutes}:${ss}`;
}

export function AudioPreviewPlayer({
  src,
  durationPrefix = "Dĺžka ukážky",
  showProtectionHint = true
}: AudioPreviewPlayerProps) {
  const [duration, setDuration] = useState<number | null>(null);
  const [hasError, setHasError] = useState(false);

  function updateDuration(event: SyntheticEvent<HTMLAudioElement>) {
    const seconds = event.currentTarget.duration;
    if (Number.isFinite(seconds) && seconds > 0) {
      setDuration(seconds);
      setHasError(false);
    }
  }

  const durationLabel = useMemo(() => {
    if (hasError) return "Neznáme";
    if (duration == null) return "Načítavam...";
    return formatDuration(duration);
  }, [duration, hasError]);

  return (
    <div className="audio-preview-player">
      <audio
        controls
        preload="metadata"
        controlsList="nodownload noplaybackrate"
        src={src}
        onLoadedMetadata={updateDuration}
        onDurationChange={updateDuration}
        onError={() => setHasError(true)}
        onContextMenu={(event) => event.preventDefault()}
      />
      <small className="hint audio-duration">
        {durationPrefix}: {durationLabel}
      </small>
      {showProtectionHint ? (
        <small className="hint audio-protection">
          Ukážka je dostupná iba na streamovanie, priame stiahnutie je blokované.
        </small>
      ) : null}
    </div>
  );
}
