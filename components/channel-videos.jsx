"use client";
/* eslint-disable @next/next/no-img-element -- thumbnails come straight from YouTube's CDN */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useInView } from "react-intersection-observer";
import { ListVideo, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { createSecureVideoLink } from "@/app/actions/video";
import { decodeHtml } from "@/lib/utils";
import { formatCount, timeAgo } from "@/lib/format";

// ─── data ───────────────────────────────────────────────────────────────────

const pageMemo = new Map(); // url -> { items, nextPageToken } (instant when switching tabs back)

/** Fetch a paged list endpoint ({ items, nextPageToken }) with load-more + retry. */
export function usePagedList(url) {
  const [state, setState] = useState(() => pageMemo.get(url) || null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    if (!url) return;
    if (pageMemo.has(url)) {
      setState(pageMemo.get(url));
      setError(false);
      return;
    }
    const controller = new AbortController();
    setState(null);
    setError(false);
    fetch(url, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        const next = { items: d.items || [], nextPageToken: d.nextPageToken || null, total: d.total ?? null };
        pageMemo.set(url, next);
        setState(next);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, [url, attempt]);

  const loadMore = useCallback(async () => {
    if (busy.current || !state?.nextPageToken) return;
    busy.current = true;
    setLoadingMore(true);
    try {
      const sep = url.includes("?") ? "&" : "?";
      const r = await fetch(`${url}${sep}pageToken=${encodeURIComponent(state.nextPageToken)}`);
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      setState((prev) => {
        const seen = new Set(prev.items.map((x) => x.videoId || x.id));
        const merged = {
          ...prev,
          items: [...prev.items, ...(d.items || []).filter((x) => !seen.has(x.videoId || x.id))],
          nextPageToken: d.nextPageToken || null,
        };
        pageMemo.set(url, merged);
        return merged;
      });
    } catch {
      toast.error("Couldn't load more. Scroll to try again.");
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [url, state?.nextPageToken]);

  return { data: state, error, loadingMore, loadMore, retry: () => setAttempt((n) => n + 1) };
}

// ─── UI ─────────────────────────────────────────────────────────────────────

export function GridSkeleton({ count = 8, aspect = "aspect-video" }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3">
          <div className={`${aspect} w-full rounded-xl bg-secondary/60 animate-pulse`} />
          <div className="h-4 w-11/12 rounded bg-secondary/70 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-secondary/50 animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ onRetry, text = "Couldn't load this right now." }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/50 p-10 text-center">
      <p className="text-muted-foreground">{text}</p>
      <button
        onClick={onRetry}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        <RefreshCw className="h-4 w-4" /> Try again
      </button>
    </div>
  );
}

/** Sentinel that calls loadMore when it scrolls near the viewport. */
export function LoadMore({ hasMore, loading, onLoadMore }) {
  const { ref, inView } = useInView({ rootMargin: "600px 0px" });
  useEffect(() => {
    if (inView && hasMore && !loading) onLoadMore();
  }, [inView, hasMore, loading, onLoadMore]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex justify-center py-8">
      {loading && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
    </div>
  );
}

/** Videos open through the app's secure /video/<id> links, like the home feed. */
export function VideoGrid({ items, showChannel = false, numbered = false }) {
  const router = useRouter();
  const [opening, setOpening] = useState(null);

  const open = async (videoId) => {
    if (opening) return;
    setOpening(videoId);
    try {
      const sid = await createSecureVideoLink(videoId);
      if (!sid) throw new Error("no link");
      router.push(`/video/${sid}`);
    } catch {
      toast.error("Couldn't open this video. Please try again.");
      setOpening(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((v, i) => {
        const isOpening = opening === v.videoId;
        const meta = [formatCount(v.viewCount) && `${formatCount(v.viewCount)} views`, timeAgo(v.publishedAt)].filter(Boolean);
        return (
          <div
            key={v.videoId}
            role="link"
            tabIndex={0}
            onClick={() => open(v.videoId)}
            onKeyDown={(e) => e.key === "Enter" && open(v.videoId)}
            className={`group cursor-pointer outline-none ${isOpening ? "pointer-events-none opacity-70" : ""}`}
          >
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-secondary ring-offset-background group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2">
              {v.thumbnail && (
                <img
                  src={v.thumbnail}
                  alt=""
                  loading={i < 8 ? "eager" : "lazy"}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}
              {numbered && (
                <span className="absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                  {i + 1}
                </span>
              )}
              {v.duration && (
                <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
                  {v.duration}
                </span>
              )}
              {isOpening && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                  <Loader2 className="h-7 w-7 animate-spin text-white" />
                </div>
              )}
            </div>
            <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug transition-colors group-hover:text-primary">
              {decodeHtml(v.title)}
            </h3>
            {showChannel && v.channelId && (
              <Link
                href={`/channel/${v.channelId}`}
                onClick={(e) => e.stopPropagation()}
                className="mt-1 block truncate text-xs text-muted-foreground hover:text-foreground"
              >
                {v.channelTitle}
              </Link>
            )}
            <p className="mt-1 text-xs text-muted-foreground">{meta.join(" • ")}</p>
          </div>
        );
      })}
    </div>
  );
}

export function PlaylistGrid({ items }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((p) => (
        <Link key={p.id} href={`/playlist/${p.id}`} className="group">
          <div className="relative aspect-video w-full">
            {/* stacked-card effect */}
            <div className="absolute -top-1.5 inset-x-3 h-full rounded-xl bg-secondary/70" />
            <div className="relative h-full overflow-hidden rounded-xl bg-secondary">
              {p.thumbnail && (
                <img src={p.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
              )}
              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
                <ListVideo className="h-3.5 w-3.5" /> {p.count} videos
              </span>
            </div>
          </div>
          <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-snug transition-colors group-hover:text-primary">
            {decodeHtml(p.title)}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">View full playlist</p>
        </Link>
      ))}
    </div>
  );
}
