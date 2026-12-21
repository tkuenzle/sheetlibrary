import { useState, type RefObject } from "react";

export function time(seconds: number) {
  const t = Math.floor(seconds);
  return `${String(Math.floor(t / 60))}:${String(t % 60).padStart(2, "0")}`;
}

// Keep frequent clock updates local to the player, away from the editor.
export function ReviewPlayer({
  audio,
  stop,
  failed,
}: {
  audio: RefObject<HTMLAudioElement | null>;
  stop: RefObject<number | null>;
  failed: () => void;
}) {
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = `${time(position)} / ${time(duration)}`;

  function seek(seconds: number) {
    const player = audio.current;
    if (!player || !duration) return;
    stop.current = null;
    player.currentTime = Math.max(0, Math.min(seconds, duration));
    setPosition(player.currentTime);
  }

  return (
    <>
      <audio
        ref={audio}
        controls
        preload="auto"
        aria-label="Recording"
        onPointerDown={() => {
          stop.current = null;
        }}
        onKeyDown={() => {
          stop.current = null;
        }}
        onDurationChange={({ currentTarget: player }) => {
          setDuration(Number.isFinite(player.duration) ? player.duration : 0);
        }}
        onPlay={() => {
          setPlaying(true);
        }}
        onPause={() => {
          setPlaying(false);
          stop.current = null;
        }}
        onSeeking={({ currentTarget: player }) => {
          setPosition(player.currentTime);
        }}
        onTimeUpdate={({ currentTarget: player }) => {
          setPosition(player.currentTime);
          if (
            !player.seeking &&
            stop.current !== null &&
            player.currentTime >= stop.current
          ) {
            stop.current = null;
            player.pause();
          }
        }}
      />
      <div className="review-player">
        <button
          className="primary"
          onClick={() => {
            const player = audio.current;
            if (!player) return;
            if (player.paused) void player.play().catch(failed);
            else player.pause();
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          aria-label="Back 5 seconds"
          disabled={!duration}
          onClick={() => {
            seek((audio.current?.currentTime ?? 0) - 5);
          }}
        >
          −5s
        </button>
        <input
          type="range"
          aria-label="Song position"
          aria-valuetext={clock}
          min={0}
          max={duration}
          step={0.1}
          disabled={!duration}
          value={position}
          onChange={(event) => {
            seek(event.currentTarget.valueAsNumber);
          }}
        />
        <button
          aria-label="Forward 5 seconds"
          disabled={!duration}
          onClick={() => {
            seek((audio.current?.currentTime ?? 0) + 5);
          }}
        >
          +5s
        </button>
        <span>{clock}</span>
      </div>
    </>
  );
}
