"use client"

import { useEffect, useRef, useState } from "react"

/** Load the YouTube IFrame API once and share the promise across mounts. */
let ytApiPromise = null;
function loadYouTubeApi() {
  if (typeof window === "undefined") return Promise.reject();
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    });
  }
  return ytApiPromise;
}

/**
 * Ambient frames. The player is a cross-origin iframe, so its pixels can't be sampled.
 * Instead we use YouTube's own stills: the cover thumbnail and the auto-generated
 * frames at ~25% / 50% / 75% of the video, cross-fading as playback progresses.
 */
const ambientFrames = (id) => [
  `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  `https://i.ytimg.com/vi/${id}/1.jpg`,
  `https://i.ytimg.com/vi/${id}/2.jpg`,
  `https://i.ytimg.com/vi/${id}/3.jpg`,
];

function frameForProgress(p) {
  if (p < 0.15) return 0;
  if (p < 0.4) return 1;
  if (p < 0.65) return 2;
  return 3;
}

export function VideoPlayer({ videoId, ambient = true }) {
  const mountRef = useRef(null);
  const playerRef = useRef(null);
  const [frame, setFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let poll = null;
    setFrame(0);
    setIsPlaying(false);

    // Fresh inner node each time: the API replaces it with an iframe.
    const host = document.createElement("div");
    host.className = "w-full h-full";
    mountRef.current?.appendChild(host);

    loadYouTubeApi().then((YT) => {
      if (cancelled) return;
      playerRef.current = new YT.Player(host, {
        height: "100%",
        width: "100%",
        videoId,
        playerVars: {
          autoplay: 1,
          controls: 1, // ENABLE native controls
          modestbranding: 1, // keep minimal branding
          rel: 0, // disable related videos
          playsinline: 1,
        },
        events: {
          onStateChange: (e) => {
            const playing = e.data === YT.PlayerState.PLAYING;
            setIsPlaying(playing);
            clearInterval(poll);
            if (playing) {
              const tick = () => {
                const p = playerRef.current;
                const d = p?.getDuration?.() || 0;
                if (d > 0) setFrame(frameForProgress((p.getCurrentTime?.() || 0) / d));
              };
              tick();
              poll = setInterval(tick, 3000);
            }
          },
        },
      });
    }).catch(() => {});

    return () => {
      cancelled = true;
      clearInterval(poll);
      try {
        playerRef.current?.destroy?.();
      } catch {}
      playerRef.current = null;
      host.remove();
    };
  }, [videoId]);

  const frames = ambientFrames(videoId);

  return (
    <div className="relative isolate">
      {/* Ambient light: blurred, saturated stills glowing behind the player */}
      {ambient && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-4 sm:-inset-8 -z-10 transition-opacity duration-1000 ${isPlaying ? "opacity-60 dark:opacity-90" : "opacity-35 dark:opacity-60"}`}
        >
          <div className="absolute inset-0 motion-safe:animate-ambient-breathe">
            {frames.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                loading={i === 0 ? "eager" : "lazy"}
                className="absolute inset-0 w-full h-full object-cover rounded-[2rem] blur-[48px] sm:blur-[64px] saturate-[1.8] scale-105 transition-opacity duration-[2500ms] ease-in-out"
                style={{ opacity: i === frame ? 1 : 0 }}
              />
            ))}
          </div>
        </div>
      )}
      <div
        ref={mountRef}
        className={`relative aspect-video rounded-lg overflow-hidden bg-black shadow-lg ${ambient ? "ring-1 ring-white/5" : ""}`}
      />
    </div>
  );
}
