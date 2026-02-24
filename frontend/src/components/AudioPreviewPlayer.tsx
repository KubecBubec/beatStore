import { SyntheticEvent, useMemo, useState } from "react";

type AudioPreviewPlayerProps = {
  src: string;
  durationPrefix?: string;
  showDuration?: boolean;
  showProtectionHint?: boolean;
  compact?: boolean;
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
  durationPrefix = "Dlzka ukazky",
  showDuration = true,
  showProtectionHint = true,
  compact = false
}: AudioPreviewPlayerProps) {
  const [duration, setDuration] = useState<number | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  function updateDuration(event: SyntheticEvent<HTMLAudioElement>) {
    const seconds = event.currentTarget.duration;
    if (Number.isFinite(seconds) && seconds > 0) {
      setDuration(seconds);
      setHasError(false);
    }
  }

  const durationLabel = useMemo(() => {
    if (hasError) return "Nezname";
    if (duration == null) return "Nacitavam...";
    return formatDuration(duration);
  }, [duration, hasError]);

  return (
    <div className={`audio-preview-player ${isPlaying ? "is-playing" : ""} ${compact ? "is-compact" : ""}`}>
      {!compact ? (
        <div className="audio-status-row" aria-hidden="true">
          <span className="audio-live-dot" />
          <span className="audio-eq">
            <i />
            <i />
            <i />
          </span>
        </div>
      ) : null}

      <audio
        controls
        preload="metadata"
        controlsList="nodownload noplaybackrate"
        src={src}
        onLoadedMetadata={updateDuration}
        onDurationChange={updateDuration}
        onError={() => setHasError(true)}
        onContextMenu={(event) => event.preventDefault()}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      {showDuration ? (
        <small className="hint audio-duration">
          {durationPrefix}: {durationLabel}
        </small>
      ) : null}

      {showProtectionHint ? (
        <small className="hint audio-protection">
          Ukazka je dostupna iba na streamovanie, priame stiahnutie je blokovane.
        </small>
      ) : null}
    </div>
  );
}
