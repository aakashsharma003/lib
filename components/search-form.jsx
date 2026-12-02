"use client";

import { Suspense, useEffect, useMemo, useRef, useState, useTransition, useCallback, useId } from "react";
import { Input } from "@/components/ui/input";
import { Search, Loader2, Clock, X, ArrowUpLeft } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

const RECENT_KEY = "lib_recent_searches";
const MAX_RECENT = 8;
const suggestCache = new Map(); // per-session memo so retyping/backspacing is instant

function readRecent() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeRecent(list) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
  } catch {}
}

/** Bold the part of the suggestion the user hasn't typed yet (YouTube style). */
function Highlight({ text, typed }) {
  const t = typed.trim().toLowerCase();
  if (t && text.toLowerCase().startsWith(t)) {
    return (
      <span className="truncate">
        {text.slice(0, t.length)}
        <span className="font-semibold">{text.slice(t.length)}</span>
      </span>
    );
  }
  return <span className="truncate">{text}</span>;
}

function SearchFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("search") || "";

  const [searchTerm, setSearchTerm] = useState(urlQuery);
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [suggestions, setSuggestions] = useState([]);
  const [recent, setRecent] = useState([]);

  const inputRef = useRef(null);
  const listId = useId();

  // Keep the box in sync with the URL (back/forward, links, clearing search).
  useEffect(() => setSearchTerm(urlQuery), [urlQuery]);
  useEffect(() => setRecent(readRecent()), []);

  // "/" focuses search from anywhere (like YouTube/GitHub).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName)) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced, cancellable suggestion fetching.
  useEffect(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q || !open) {
      setSuggestions([]);
      return;
    }
    if (suggestCache.has(q)) {
      setSuggestions(suggestCache.get(q));
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/youtube/suggest?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        if (!res.ok) return;
        const { suggestions: list = [] } = await res.json();
        suggestCache.set(q, list);
        setSuggestions(list);
      } catch {}
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm, open]);

  const items = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const recentMatches = (q ? recent.filter((r) => r.toLowerCase().startsWith(q) && r.toLowerCase() !== q) : recent)
      .slice(0, q ? 3 : MAX_RECENT)
      .map((text) => ({ text, type: "recent" }));
    if (!q) return recentMatches;
    const seen = new Set(recentMatches.map((r) => r.text.toLowerCase()));
    const sugg = suggestions
      .filter((s) => !seen.has(s.toLowerCase()))
      .slice(0, 8 - recentMatches.length)
      .map((text) => ({ text, type: "suggest" }));
    return [...recentMatches, ...sugg];
  }, [searchTerm, suggestions, recent]);

  useEffect(() => setActive(-1), [items]);

  const submit = useCallback(
    (value) => {
      const q = value.trim().replace(/\s+/g, " ");
      setOpen(false);
      setSearchTerm(q);
      inputRef.current?.blur();
      if (q) {
        const next = [q, ...readRecent().filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, MAX_RECENT);
        writeRecent(next);
        setRecent(next);
      }
      if (q === urlQuery) return; // nothing new to fetch
      startTransition(() => {
        router.push(q ? `/home?search=${encodeURIComponent(q)}` : "/home");
      });
    },
    [router, urlQuery]
  );

  const removeRecent = (text) => {
    const next = readRecent().filter((r) => r !== text);
    writeRecent(next);
    setRecent(next);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!open) {
        setOpen(true);
        return;
      }
      if (!items.length) return;
      e.preventDefault();
      const dir = e.key === "ArrowDown" ? 1 : -1;
      const next = ((active + 1 + dir + items.length + 1) % (items.length + 1)) - 1; // -1 = back to typed text
      setActive(next);
    } else if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      } else {
        inputRef.current?.blur();
      }
    } else if (e.key === "Enter" && open && active >= 0 && items[active]) {
      e.preventDefault();
      submit(items[active].text);
    }
  };

  const showDropdown = open && items.length > 0;

  return (
    <form
      role="search"
      className="tour-search relative flex items-center w-full max-w-[180px] sm:max-w-xs md:max-w-sm group"
      onSubmit={(e) => {
        e.preventDefault();
        submit(searchTerm);
      }}
    >
      <div className="absolute left-3 flex items-center justify-center pointer-events-none text-muted-foreground group-focus-within:text-foreground transition-colors">
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Search className="h-4 w-4" />
        )}
      </div>
      <Input
        ref={inputRef}
        type="search"
        placeholder="Search"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className="w-full text-sm rounded-full bg-secondary/50 border-transparent hover:border-border focus-visible:ring-0 focus-visible:bg-background focus-visible:border-border pl-10 pr-4 transition-all h-9 sm:h-10"
        value={active >= 0 && items[active] ? items[active].text : searchTerm}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />

      {showDropdown && (
        <ul
          id={listId}
          role="listbox"
          // preventDefault keeps focus in the input so clicks register before blur closes the list
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 top-full mt-2 z-50 w-[min(22rem,calc(100vw-5rem))] sm:w-full py-2 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95 duration-100"
        >
          {items.map((item, i) => (
            <li
              key={`${item.type}-${item.text}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => submit(item.text)}
              className={`group/item flex items-center gap-3 px-4 py-2 text-sm cursor-pointer ${i === active ? "bg-secondary" : ""}`}
            >
              {item.type === "recent" ? (
                <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <Highlight text={item.text} typed={searchTerm} />
              {item.type === "recent" ? (
                <button
                  type="button"
                  aria-label={`Remove ${item.text} from recent searches`}
                  className="ml-auto p-1 rounded-md text-muted-foreground hover:text-foreground opacity-0 group-hover/item:opacity-100 focus:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeRecent(item.text);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`Fill search with ${item.text}`}
                  className="ml-auto p-1 rounded-md text-muted-foreground hover:text-foreground opacity-0 group-hover/item:opacity-100 focus:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchTerm(item.text + " ");
                    inputRef.current?.focus();
                  }}
                >
                  <ArrowUpLeft className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function SearchForm() {
  return (
    <Suspense fallback={<div className="w-full max-w-[180px] sm:max-w-xs md:max-w-sm h-9 sm:h-10 rounded-full bg-secondary/50" />}>
      <SearchFormContent />
    </Suspense>
  );
}
