"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { BookOpen, Loader2, ExternalLink, GraduationCap, Newspaper } from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import Link from "next/link";
import { useInView } from "react-intersection-observer";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { createSecureVideoLink } from "@/app/actions/video";
import { decodeHtml } from "@/lib/utils";

const videoKey = (v) => v?.id?.videoId;

// Append a page while dropping videos already in the feed (YouTube pages overlap).
function mergeUnique(prev, next) {
  const seen = new Set(prev.map(videoKey));
  return [...prev, ...next.filter((v) => !seen.has(videoKey(v)))];
}

async function fetchPage(query, pageToken = "", signal, studyMode = true) {
  const params = new URLSearchParams();
  if (!studyMode) params.set("study", "0");
  if (query) params.set("q", query);
  if (pageToken) params.set("pageToken", pageToken);
  const res = await fetch(`/api/youtube/search?${params}`, { signal });
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  return res.json();
}

const PLATFORM_DOMAINS = { youtube: "youtube.com", mit: "ocw.mit.edu", devto: "dev.to" };
const PLATFORM_LABELS = { mit: "MIT", devto: "DEV" };
const kindOf = (v) => v.kind || (v.platform === "youtube" || !v.platform ? "video" : "other");

const FILTERS = [
  { id: "all", label: "All" },
  { id: "video", label: "Videos" },
  { id: "course", label: "Courses" },
  { id: "article", label: "Articles" },
];

export function VideoFeed({ initialVideos = [], initialPageToken = null, searchQuery = "", initialBlocked = false, initialError = false, studyMode = true }) {
  const [videos, setVideos] = useState(initialVideos);
  const [pageToken, setPageToken] = useState(initialPageToken);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isBlocked, setIsBlocked] = useState(initialBlocked);
  const [loadingVideoId, setLoadingVideoId] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [loadError, setLoadError] = useState(initialError && initialVideos.length === 0);
  const [filter, setFilter] = useState("all");

  // Rate limit queue state
  const [isQueued, setIsQueued] = useState(false);
  const pendingSearchRef = useRef(null);
  const toastIdRef = useRef(null);
  const countdownRef = useRef(null);

  const loadingRef = useRef(false);
  const abortRef = useRef(null);

  const router = useRouter();
  // Start fetching the next page well before the user reaches the bottom.
  const { ref, inView } = useInView({ rootMargin: "800px 0px" });

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
      abortRef.current?.abort();
    };
  }, []);

  // Show a countdown toast and auto-retry when it reaches 0
  const startQueueCountdown = (retrySeconds, query, token) => {
    setIsQueued(true);
    pendingSearchRef.current = { query, token };
    let remaining = retrySeconds;

    // Show initial toast
    toastIdRef.current = toast.loading(
      `Your request is in queue. Please wait ${remaining}s...`,
      { duration: Infinity, id: 'rate-limit-queue' }
    );

    countdownRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
        toast.dismiss('rate-limit-queue');

        // Auto-retry
        setIsQueued(false);
        if (pendingSearchRef.current) {
          const { query: q, token: t } = pendingSearchRef.current;
          pendingSearchRef.current = null;
          executeSearch(q, t).then((res) => {
            if (res) {
              setVideos(prev => t ? mergeUnique(prev, res.items) : res.items);
              setPageToken(res.nextPageToken);
              setIsBlocked(!!res.blockedByAI);
            }
          });
        }
      } else {
        // Update the existing toast with new countdown
        toast.loading(
          `Your request is in queue. Please wait ${remaining}s...`,
          { id: 'rate-limit-queue' }
        );
      }
    }, 1000);
  };

  // Execute search with rate limit handling
  const executeSearch = async (query, pageToken = "") => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsSearching(true);
    try {
      const res = await fetchPage(query, pageToken, controller.signal, studyMode);

      if (res.rateLimited) {
        startQueueCountdown(res.retryAfter || 30, query, pageToken);
        return null;
      }

      return res;
    } finally {
      setIsSearching(false);
    }
  };

  const retryInitial = async () => {
    setLoadError(false);
    try {
      const res = await executeSearch(searchQuery);
      if (res) {
        setVideos(res.items);
        setPageToken(res.nextPageToken);
        setIsBlocked(!!res.blockedByAI);
        if (res.error) setLoadError(true);
      }
    } catch (e) {
      if (e.name !== "AbortError") setLoadError(true);
    }
  };

  const loadMoreVideos = useCallback(async () => {
    if (loadingRef.current || !pageToken || isQueued) return;
    loadingRef.current = true;
    setIsLoadingMore(true);

    try {
      const res = await executeSearch(searchQuery, pageToken);
      if (res) {
        if (res.error) throw new Error("page failed");
        if (res.items.length > 0) {
          setVideos((prev) => mergeUnique(prev, res.items));
          setPageToken(res.nextPageToken);
        } else {
          setPageToken(null);
        }
      }
    } catch (e) {
      if (e.name !== "AbortError") {
        console.error("Failed to load more videos:", e);
        toast.error("Couldn't load more videos. Scroll to retry.");
      }
    } finally {
      loadingRef.current = false;
      setIsLoadingMore(false);
    }
  }, [pageToken, searchQuery, isQueued, studyMode]);

  // Trigger load more when scroll reaches bottom trigger
  useEffect(() => {
    if (inView && !isQueued) {
      loadMoreVideos();
    }
  }, [inView, loadMoreVideos, isQueued]);

  const availableKinds = new Set(videos.map(kindOf));
  const visibleVideos = filter === "all" ? videos : videos.filter((v) => kindOf(v) === filter);

  if (isBlocked) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-[50vh] border border-destructive/50 bg-destructive/5 rounded-2xl">
        <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mb-6">
          <BookOpen className="w-8 h-8 text-destructive" />
        </div>
        <h2 className="text-2xl font-bold mb-3 tracking-tight text-destructive-foreground">Educational Content Only</h2>
        <p className="text-muted-foreground max-w-lg mb-4">
          This platform is strictly dedicated to learning, tutorials, and professional growth.
          Your search query was blocked as it does not appear to be related to educational content.
        </p>
        <p className="text-destructive font-semibold max-w-lg p-3 bg-destructive/10 rounded-md">
          ⚠️ Warning: If you willingly attempt to search for non-educational content more than 2 times, we may have to lock your profile. Because you are trying to misuse the platform.
        </p>
      </div>
    );
  }

  if (loadError && videos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-[40vh] border border-border/50 rounded-2xl">
        <p className="text-muted-foreground mb-4">We couldn&apos;t load videos right now.</p>
        <button
          onClick={retryInitial}
          disabled={isSearching}
          className="inline-flex items-center gap-2 rounded-full px-5 h-9 text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-60"
        >
          {isSearching && <Loader2 className="w-4 h-4 animate-spin" />}
          Try again
        </button>
      </div>
    );
  }

  if (!isSearching && videos.length === 0 && !isQueued) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center h-[40vh] border border-border/50 rounded-2xl">
        <p className="text-muted-foreground">
          No videos found{searchQuery ? <> for &ldquo;{searchQuery}&rdquo;</> : null}. Try a different search.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col space-y-8">

      {/* Search Loading State */}
      {isSearching && videos.length === 0 && !isQueued && (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
          <p className="text-sm text-muted-foreground font-medium animate-pulse">Searching for videos...</p>
        </div>
      )}

      {/* Platform filter — only shown when results span more than one kind */}
      {availableKinds.size > 1 && (
        <div className="-mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Filter results by type">
          {FILTERS.filter((f) => f.id === "all" || availableKinds.has(f.id)).map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-full px-4 h-8 text-sm font-medium border transition-colors ${filter === f.id
                ? "bg-foreground text-background border-foreground"
                : "bg-secondary/50 border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {visibleVideos.map((video, index) => {
          const isYouTube = video.platform === 'youtube' || !video.platform;
          const kind = kindOf(video);
          const platformDomain = PLATFORM_DOMAINS[video.platform] || 'youtube.com';

          const platformIcon = (
            <Image
              src={`https://www.google.com/s2/favicons?domain=${platformDomain}&sz=128`}
              alt={video.platform || 'youtube'}
              width={20}
              height={20}
              unoptimized
              className="rounded-sm object-contain"
            />
          );

          const isNavigating = loadingVideoId === video?.id?.videoId;
          const thumbUrl = video?.snippet?.thumbnails?.high?.url || video?.snippet?.thumbnails?.medium?.url || null;

          const CardContent = (
            <div className={`group flex flex-col h-full bg-card rounded-xl overflow-hidden border border-border/50 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 cursor-pointer ${isNavigating ? 'opacity-70 pointer-events-none' : ''}`}>
              <div className="relative aspect-video w-full overflow-hidden">
                {thumbUrl ? (
                  <Image
                    src={thumbUrl}
                    alt={video?.snippet?.title || "Video thumbnail"}
                    fill
                    sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    // Thumbnails come straight from each platform's CDN (already optimized);
                    // skipping the Next image optimizer removes a round-trip per card.
                    unoptimized
                    priority={index < 4}
                    style={{ objectFit: 'cover' }}
                    className="transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-secondary to-secondary/40">
                    {kind === "course" ? <GraduationCap className="w-10 h-10 text-muted-foreground" /> : <Newspaper className="w-10 h-10 text-muted-foreground" />}
                  </div>
                )}
                <div className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity duration-300 ${isNavigating ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                  {isNavigating ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="w-8 h-8 text-white animate-spin" />
                      <span className="text-xs text-white/80 font-medium animate-pulse">Opening video...</span>
                    </div>
                  ) : isYouTube ? (
                    <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-sm px-3 py-1.5 text-xs font-medium text-white">
                      {kind === "course" ? "View course" : "Read article"}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
                {(video.duration || video.badge) && (
                  <span className="absolute bottom-2 left-2 bg-black/80 text-white text-[11px] font-medium tabular-nums px-1.5 py-0.5 rounded">
                    {video.duration || video.badge}
                  </span>
                )}
                <div className="tour-platform-tag absolute bottom-2 right-2 bg-background/90 backdrop-blur-sm p-1 rounded shadow-sm">
                  {platformIcon}
                </div>
              </div>
              <div className="p-4 flex flex-col flex-grow">
                <h3 className="font-bold text-foreground line-clamp-2 leading-tight mb-2 group-hover:text-primary transition-colors">
                  {decodeHtml(video?.snippet?.title)}
                </h3>
                <div className="flex items-center justify-between mt-auto">
                  {isYouTube && video?.snippet?.channelId ? (
                    <Link
                      href={`/channel/${video.snippet.channelId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-sm text-muted-foreground font-medium truncate pr-2 hover:text-foreground transition-colors"
                    >
                      {video.snippet.channelTitle}
                    </Link>
                  ) : (
                    <p className="text-sm text-muted-foreground font-medium truncate pr-2">
                      {video?.snippet?.channelTitle}
                    </p>
                  )}
                  {!isYouTube && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground capitalize whitespace-nowrap">
                      {kind === "course" || kind === "article" ? `${PLATFORM_LABELS[video.platform] || video.platform} · ${kind}` : video.platform}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );

          return (
            <motion.div
              key={`${video?.id?.videoId}-${index}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index % 20 * 0.03 }}
            >
              {isYouTube ? (
                <div onClick={async () => {
                  if (isNavigating) return;
                  setLoadingVideoId(video.id.videoId);
                  try {
                    const encryptedId = await createSecureVideoLink(video.id.videoId);
                    if (!encryptedId) throw new Error("no link");
                    router.push(`/video/${encryptedId}`);
                  } catch (e) {
                    toast.error("Failed to secure link. Access denied.");
                    setLoadingVideoId(null);
                  }
                }}>
                  {CardContent}
                </div>
              ) : video.url ? (
                <a href={video.url} target="_blank" rel="noopener noreferrer" className="block h-full">
                  {CardContent}
                </a>
              ) : (
                <div onClick={() => toast.info("We are working to bring these as well!", {
                  description: `Support for ${video.platform || 'other platforms'} is coming soon.`
                })}>
                  {CardContent}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Infinite Scroll Trigger */}
      {pageToken && (filter === "all" || filter === "video") && (
        <div ref={ref} className="w-full flex justify-center py-6">
          {isLoadingMore ? (
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          ) : (
            <div className="h-6" />
          )}
        </div>
      )}
    </div>
  );
}
