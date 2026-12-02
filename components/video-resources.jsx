"use client";
/* eslint-disable @next/next/no-img-element -- external covers/favicons from many hosts */

import { useEffect, useState } from "react";
import { BookOpen, BookMarked, ChevronDown, ExternalLink, FileCode2, GraduationCap, Heart, MessageCircle, MessagesSquare, Newspaper, RefreshCw, Sparkles } from "lucide-react";

const memo = new Map(); // sid -> resources (instant when switching tabs back)

const favicon = (domain) => `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

function Section({ icon: Icon, title, source, domain, children }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <Icon className="h-4 w-4" />
          {title}
        </h3>
        {source && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <img src={favicon(domain)} alt="" width={14} height={14} className="rounded-sm" />
            {source}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function LinkRow({ href, children, className = "" }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`group flex items-start gap-3 rounded-xl border border-border/50 bg-card p-3 transition-all hover:border-border hover:shadow-md ${className}`}
    >
      {children}
      <ExternalLink className="ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </a>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading resources">
      <div className="h-28 rounded-xl bg-secondary/60 animate-pulse" />
      {[0, 1].map((i) => (
        <div key={i} className="space-y-3">
          <div className="h-4 w-40 rounded bg-secondary/80 animate-pulse" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-20 rounded-xl bg-secondary/60 animate-pulse" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const BLOG_SOURCES = {
  devto: { label: "DEV", domain: "dev.to" },
  medium: { label: "Medium", domain: "medium.com" },
  freecodecamp: { label: "freeCodeCamp", domain: "freecodecamp.org" },
};
const BLOGS_PREVIEW = 6;

function BlogsSection({ articles }) {
  const [source, setSource] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const sources = Object.keys(BLOG_SOURCES).filter((k) => articles.some((a) => (a.source || "devto") === k));
  const list = source === "all" ? articles : articles.filter((a) => (a.source || "devto") === source);
  const shown = expanded ? list : list.slice(0, BLOGS_PREVIEW);

  return (
    <Section icon={Newspaper} title="Articles & blogs">
      {sources.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter articles by site">
          {["all", ...sources].map((k) => {
            const active = source === k;
            const count = k === "all" ? articles.length : articles.filter((a) => (a.source || "devto") === k).length;
            return (
              <button
                key={k}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSource(k);
                  setExpanded(false);
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-transparent bg-secondary/60 text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                {k !== "all" && <img src={favicon(BLOG_SOURCES[k].domain)} alt="" width={14} height={14} className="rounded-sm" />}
                {k === "all" ? "All" : BLOG_SOURCES[k].label}
                <span className="tabular-nums opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((a) => {
          const src = BLOG_SOURCES[a.source] || BLOG_SOURCES.devto;
          return (
            <LinkRow key={a.id || a.url} href={a.url}>
              <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-secondary">
                {a.image ? (
                  <img src={a.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <Newspaper className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">{a.title}</p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <img src={favicon(src.domain)} alt={src.label} title={src.label} width={12} height={12} className="shrink-0 rounded-sm" />
                  <span className="truncate">{a.author}</span>
                  {a.readingTime && <span className="shrink-0">· {a.readingTime} min</span>}
                  {a.reactions > 0 && (
                    <span className="inline-flex shrink-0 items-center gap-0.5">
                      · <Heart className="h-3 w-3" /> {a.reactions}
                    </span>
                  )}
                </p>
              </div>
            </LinkRow>
          );
        })}
      </div>
      {list.length > BLOGS_PREVIEW && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {expanded ? "Show less" : `Show all ${list.length} articles`}
          <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
      )}
    </Section>
  );
}

function DiscussionsSection({ discussions }) {
  return (
    <Section icon={MessageCircle} title="Community discussions" source="Hacker News" domain="news.ycombinator.com">
      <div className="space-y-2">
        {discussions.map((h) => (
          <div
            key={h.id}
            className="flex items-start gap-3 rounded-xl border border-border/50 bg-card p-3 transition-all hover:border-border hover:shadow-md"
          >
            <div className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-orange-500/10 py-1 text-xs">
              <span className="font-semibold tabular-nums text-orange-600 dark:text-orange-400">{h.points}</span>
              <span className="text-muted-foreground">points</span>
            </div>
            <div className="min-w-0 flex-1">
              <a
                href={h.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium leading-snug line-clamp-2 hover:text-primary transition-colors"
              >
                {h.title}
              </a>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                {h.domain && <span>{h.domain}</span>}
                {h.publishedAt && <span>· {new Date(h.publishedAt).getFullYear()}</span>}
                <span>·</span>
                <a href={h.discussionUrl} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-foreground hover:underline">
                  {h.comments} comment{h.comments === 1 ? "" : "s"}
                </a>
              </p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

export function VideoResources({ secureVideoId }) {
  const [data, setData] = useState(() => memo.get(secureVideoId) || null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (memo.has(secureVideoId)) {
      setData(memo.get(secureVideoId));
      return;
    }
    const controller = new AbortController();
    setError(false);
    setData(null);
    fetch(`/api/resources?sid=${encodeURIComponent(secureVideoId)}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        memo.set(secureVideoId, d);
        setData(d);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, [secureVideoId, attempt]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/50 p-10 text-center">
        <p className="text-muted-foreground">Couldn&apos;t load related resources right now.</p>
        <button
          onClick={() => setAttempt((n) => n + 1)}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 h-9 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  if (!data) return <Skeleton />;

  const { topic, wiki, docs = [], articles = [], discussions = [], qa = [], courses = [], books = [] } = data;
  const empty = !wiki && !docs.length && !articles.length && !discussions.length && !qa.length && !courses.length && !books.length;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Sparkles className="h-4 w-4 text-primary" />
        Hand-picked from across the web for
        <span className="rounded-full bg-secondary px-3 py-0.5 font-medium text-foreground">{topic}</span>
      </div>

      {empty && (
        <p className="rounded-2xl border border-border/50 p-10 text-center text-muted-foreground">
          We couldn&apos;t find related resources for this video yet.
        </p>
      )}

      {wiki && (
        <Section icon={BookOpen} title="Concept overview" source="Wikipedia" domain="wikipedia.org">
          <LinkRow href={wiki.url} className="p-4">
            {wiki.image && (
              <img src={wiki.image} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-white object-contain p-1" loading="lazy" />
            )}
            <div className="min-w-0">
              <p className="font-semibold group-hover:text-primary transition-colors">{wiki.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground line-clamp-4">{wiki.summary}</p>
            </div>
          </LinkRow>
        </Section>
      )}

      {courses.length > 0 && (
        <Section icon={GraduationCap} title="Courses" source="MIT OpenCourseWare · MITx" domain="ocw.mit.edu">
          <div className="grid gap-3 sm:grid-cols-2">
            {courses.map((c) => (
              <LinkRow key={c.id} href={c.url}>
                <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-secondary">
                  {c.image ? (
                    <img src={c.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <GraduationCap className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">{c.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {c.provider}
                    {c.free && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">Free</span>}
                    {c.certificate && <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">Certificate</span>}
                  </p>
                </div>
              </LinkRow>
            ))}
          </div>
        </Section>
      )}

      {articles.length > 0 && <BlogsSection key={secureVideoId} articles={articles} />}

      {docs.length > 0 && (
        <Section icon={FileCode2} title="Documentation" source="MDN Web Docs" domain="developer.mozilla.org">
          <div className="grid gap-3 sm:grid-cols-2">
            {docs.map((d) => (
              <LinkRow key={d.url} href={d.url}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold group-hover:text-primary transition-colors">{d.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{d.summary}</p>
                </div>
              </LinkRow>
            ))}
          </div>
        </Section>
      )}

      {qa.length > 0 && (
        <Section icon={MessagesSquare} title="Common questions" source="Stack Overflow" domain="stackoverflow.com">
          <div className="space-y-2">
            {qa.map((q) => (
              <LinkRow key={q.url} href={q.url}>
                <div className="flex w-14 shrink-0 flex-col items-center rounded-lg bg-secondary/70 py-1 text-xs">
                  <span className="font-semibold text-foreground tabular-nums">{q.score}</span>
                  <span className="text-muted-foreground">votes</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-snug line-clamp-2 group-hover:text-primary transition-colors">{q.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {q.answers} answer{q.answers === 1 ? "" : "s"} · accepted
                    {q.tags?.length ? ` · ${q.tags.join(", ")}` : ""}
                  </p>
                </div>
              </LinkRow>
            ))}
          </div>
        </Section>
      )}

      {discussions.length > 0 && <DiscussionsSection discussions={discussions} />}

      {books.length > 0 && (
        <Section icon={BookMarked} title="Books" source="Open Library" domain="openlibrary.org">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {books.map((b) => (
              <a
                key={b.url}
                href={b.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col gap-2 rounded-xl border border-border/50 bg-card p-2 transition-all hover:border-border hover:shadow-md"
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-secondary">
                  {b.image ? (
                    <img src={b.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <BookMarked className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <div className="px-1 pb-1">
                  <p className="text-xs font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">{b.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
                    {[b.author, b.year].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
