"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Eye, Globe, PlaySquare, Search, Users, X } from "lucide-react";
import {
  ErrorState,
  GridSkeleton,
  LoadMore,
  PlaylistGrid,
  VideoGrid,
  usePagedList,
} from "@/components/channel-videos";

const TABS = [
  { id: "videos", label: "Videos" },
  { id: "playlists", label: "Playlists" },
  { id: "about", label: "About" },
];

const SORTS = [
  { id: "latest", label: "Latest" },
  { id: "popular", label: "Popular" },
];

/** Keep tab / sort / search in the URL so back/forward and shared links work, without a server round-trip. */
function useUrlState() {
  const params = useSearchParams();
  const set = (patch) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  return {
    tab: TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "videos",
    sort: params.get("sort") === "popular" ? "popular" : "latest",
    q: params.get("q") || "",
    set,
  };
}

function VideosTab({ channelId, sort, q, onSort, onClearSearch }) {
  const qs = new URLSearchParams({ id: channelId, tab: "videos" });
  if (q) qs.set("q", q);
  else qs.set("sort", sort);
  const { data, error, loadingMore, loadMore, retry } = usePagedList(`/api/youtube/channel?${qs}`);

  return (
    <div className="space-y-6">
      {q ? (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Results for</span>
          <span className="font-semibold">&ldquo;{q}&rdquo;</span>
          <button
            onClick={onClearSearch}
            className="ml-1 inline-flex h-7 items-center gap-1 rounded-full bg-secondary px-3 text-xs font-medium hover:bg-secondary/70"
          >
            <X className="h-3 w-3" /> Clear
          </button>
        </div>
      ) : (
        <div className="flex gap-2" role="tablist" aria-label="Sort videos">
          {SORTS.map((s) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={sort === s.id}
              onClick={() => onSort(s.id)}
              className={`h-8 rounded-lg px-3 text-sm font-medium transition-colors ${
                sort === s.id ? "bg-foreground text-background" : "bg-secondary/60 text-foreground hover:bg-secondary"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <ErrorState onRetry={retry} text="Couldn't load this channel's videos right now." />
      ) : !data ? (
        <GridSkeleton />
      ) : data.items.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">
          {q ? "No videos on this channel match your search." : "This channel hasn't posted any videos yet."}
        </p>
      ) : (
        <>
          <VideoGrid items={data.items} />
          <LoadMore hasMore={!!data.nextPageToken} loading={loadingMore} onLoadMore={loadMore} />
        </>
      )}
    </div>
  );
}

function PlaylistsTab({ channelId }) {
  const { data, error, loadingMore, loadMore, retry } = usePagedList(
    `/api/youtube/channel?${new URLSearchParams({ id: channelId, tab: "playlists" })}`
  );
  if (error) return <ErrorState onRetry={retry} text="Couldn't load playlists right now." />;
  if (!data) return <GridSkeleton />;
  if (!data.items.length) return <p className="py-16 text-center text-muted-foreground">This channel has no public playlists.</p>;
  return (
    <>
      <PlaylistGrid items={data.items} />
      <LoadMore hasMore={!!data.nextPageToken} loading={loadingMore} onLoadMore={loadMore} />
    </>
  );
}

/** Turn URLs in the channel description into links. */
function Linkified({ text }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-primary hover:underline">
        {part}
      </a>
    ) : (
      part
    )
  );
}

function AboutTab({ channel }) {
  const stats = [
    channel.subscriberCount && { icon: Users, text: `${Number(channel.subscriberCount).toLocaleString()} subscribers` },
    channel.videoCount && { icon: PlaySquare, text: `${Number(channel.videoCount).toLocaleString()} videos` },
    channel.viewCount && { icon: Eye, text: `${Number(channel.viewCount).toLocaleString()} views` },
    channel.publishedAt && {
      icon: CalendarDays,
      text: `Joined ${new Date(channel.publishedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}`,
    },
    channel.country && { icon: Globe, text: new Intl.DisplayNames(undefined, { type: "region" }).of(channel.country) },
  ].filter(Boolean);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <section>
        <h2 className="mb-3 text-lg font-semibold">Description</h2>
        {channel.description ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
            <Linkified text={channel.description} />
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">This channel has no description.</p>
        )}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Stats</h2>
        <ul className="space-y-3">
          {stats.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              {text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function ChannelView({ channel }) {
  const { tab, sort, q, set } = useUrlState();
  const [draft, setDraft] = useState(q);
  const [searchOpen, setSearchOpen] = useState(!!q);
  useEffect(() => setDraft(q), [q]);

  const submitSearch = (e) => {
    e.preventDefault();
    const value = draft.trim();
    set({ tab: "videos", q: value, sort: null });
  };

  return (
    <div>
      {/* tab bar */}
      <div className="sticky top-14 z-10 sm:top-16 -mx-4 border-b border-border/60 bg-background/90 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center gap-1">
          <nav className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Channel sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => set({ tab: t.id === "videos" ? null : t.id, q: null, sort: null })}
                className={`relative h-12 shrink-0 px-4 text-sm font-semibold transition-colors ${
                  tab === t.id ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
                {tab === t.id && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-foreground" />}
              </button>
            ))}
          </nav>
          <form onSubmit={submitSearch} className="ml-auto flex items-center">
            {searchOpen ? (
              <div className="flex h-9 items-center gap-1 rounded-full border border-border bg-secondary/40 pl-3 pr-1">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && !draft && setSearchOpen(false)}
                  placeholder={`Search ${channel.title}`}
                  aria-label="Search this channel"
                  className="w-36 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground sm:w-56"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => {
                    setSearchOpen(false);
                    setDraft("");
                    if (q) set({ q: null });
                  }}
                  className="rounded-full p-1.5 hover:bg-secondary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label="Search this channel"
                onClick={() => setSearchOpen(true)}
                className="rounded-full p-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Search className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </div>

      <div className="py-6">
        {tab === "videos" && (
          <VideosTab
            channelId={channel.id}
            sort={sort}
            q={q}
            onSort={(s) => set({ sort: s === "latest" ? null : s })}
            onClearSearch={() => {
              setDraft("");
              set({ q: null });
            }}
          />
        )}
        {tab === "playlists" && <PlaylistsTab channelId={channel.id} />}
        {tab === "about" && <AboutTab channel={channel} />}
      </div>
    </div>
  );
}

