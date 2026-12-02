'use client'
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { MessageSquare, BookOpen, Book, Library, Sun } from 'lucide-react'
import { RecommendedVideos } from "@/components/recomend-video"
import { VideoInfo } from "@/components/video-info"
import { UserActions } from "@/components/user-actions"
import { VideoPlayer } from "@/components/video-player"
import { CreatePost } from "@/components/create-post"
import { VideoChat } from "@/components/video-chat"
import { VideoNotes } from "@/components/video-notes"
import { VideoResources } from "@/components/video-resources"
import { LiveCounter } from "@/components/live-counter"
import { CommandPalette } from "@/components/command-palette"
import { useEffect, useState, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useUser } from "@clerk/nextjs"
import { useStudyMode } from "@/components/study-mode"


export default function Page() {
  const [info, setInfo] = useState();
  const [videos, setVideo] = useState();
  const [activeTab, setActiveTab] = useState("overview");
  const { videoId: rawVideoId } = useParams();
  const router = useRouter();
  const [realVideoId, setRealVideoId] = useState(null);
  const [isInvalid, setIsInvalid] = useState(false);
  const [isRestricted, setIsRestricted] = useState(false);
  const { user } = useUser();
  const { enabled: studyMode, isLoaded: studyModeLoaded } = useStudyMode();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Cinematic ambient light around the player (remembered per browser)
  const [ambient, setAmbient] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem('lib_ambient') === 'off') setAmbient(false);
    } catch { }
  }, []);
  const toggleAmbient = () => {
    setAmbient((on) => {
      try { localStorage.setItem('lib_ambient', on ? 'off' : 'on'); } catch { }
      return !on;
    });
  };

  // Ctrl+F / Ctrl+K keyboard shortcut for command palette
  const handleGlobalKeyDown = useCallback((e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'k' || e.key === 'F' || e.key === 'K')) {
      e.preventDefault();
      e.stopPropagation();
      setIsCommandPaletteOpen(true);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown, true);
  }, [handleGlobalKeyDown]);

  // Generate or retrieve a persistent viewer ID for the live counter
  const [viewerId, setViewerId] = useState(null);
  useEffect(() => {
    if (user?.id) {
      setViewerId(user.id);
    } else {
      let guestId = localStorage.getItem('lib_guest_id');
      if (!guestId) {
        guestId = crypto.randomUUID();
        localStorage.setItem('lib_guest_id', guestId);
      }
      setViewerId(guestId);
    }
  }, [user]);

  useEffect(() => {
    // Wait for the user's study-mode preference so we don't block a video they're allowed to watch.
    if (!rawVideoId || !studyModeLoaded) return;
    const studyParam = studyMode ? "" : "&study=0";
    const controller = new AbortController();
    const { signal } = controller;
    const cacheKey = `video-data-v4-${studyMode ? "study" : "open"}-${rawVideoId}`;
    const TTL = 30 * 60 * 1000;

    const readCache = () => {
      try {
        const c = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
        return c && Date.now() - c.timestamp < TTL ? c : null;
      } catch {
        return null;
      }
    };
    const writeCache = (patch) => {
      try {
        const prev = readCache() || {};
        sessionStorage.setItem(cacheKey, JSON.stringify({ ...prev, ...patch, timestamp: prev.timestamp || Date.now() }));
      } catch {
        // sessionStorage might be full — ignore
      }
    };

    // Reset when navigating between videos
    setInfo(undefined);
    setVideo(undefined);
    setRealVideoId(null);
    setIsInvalid(false);
    setIsRestricted(false);

    const cached = readCache();
    if (cached?.info) {
      setRealVideoId(cached.videoId);
      setInfo(cached.info);
    }
    if (cached?.videos) setVideo(cached.videos);

    // Info + related run in parallel; both are served from the shared server cache.
    if (!cached?.info) {
      fetch(`/api/youtube/video?sid=${encodeURIComponent(rawVideoId)}${studyParam}`, { signal })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (data.invalid || res.status === 404) {
            setIsInvalid(true);
            return;
          }
          if (!data.info) throw new Error("info unavailable");

          // Security: Block any content that does not belong to Education category (27)
          if (data.restricted) {
            setIsRestricted(true);
            toast.error("Non-educational content is blocked in study mode. Turn it off in your profile preferences to watch anything.");
            router.push('/home');
            return;
          }
          setRealVideoId(data.videoId);
          setInfo(data.info);
          writeCache({ videoId: data.videoId, info: data.info });
        })
        .catch((e) => {
          if (e.name === "AbortError") return;
          toast.error("Couldn't load this video. Please try again.");
          router.push('/home');
        });
    }

    if (!cached?.videos) {
      fetch(`/api/youtube/related?sid=${encodeURIComponent(rawVideoId)}${studyParam}`, { signal })
        .then((res) => res.json())
        .then((data) => {
          const list = data?.videos || [];
          setVideo(list);
          if (list.length) writeCache({ videos: list });
        })
        .catch((e) => {
          if (e.name !== "AbortError") setVideo([]);
        });
    }

    return () => controller.abort();
  }, [rawVideoId, router, studyMode, studyModeLoaded]);

  if (isInvalid) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-12 text-center w-full max-w-4xl mx-auto rounded-2xl">
        <div className="flex flex-col items-center justify-center p-12 text-center border border-destructive/50 bg-destructive/10 dark:bg-destructive/5 rounded-2xl w-full">
          <div className="w-16 h-16 bg-destructive/20 dark:bg-destructive/10 rounded-full flex items-center justify-center mb-6">
            <BookOpen className="w-8 h-8 text-destructive" />
          </div>
          <h2 className="text-3xl font-bold mb-4 tracking-tight text-destructive">Access Denied</h2>
          <p className="text-foreground/80 text-lg max-w-lg mb-6">
            This is not a hacking competition 😅! Please don’t inject random video IDs.
          </p>
          <p className="text-destructive font-semibold max-w-xl p-4 bg-destructive/10 rounded-md text-lg">
            ⚠️ Heads up: Repeated attempts to manipulate content (2+ times)
            will automatically restrict your profile access.
            Help us keep this platform focused and clean.
          </p>
          <Link href="/home" className="mt-8">
            <Button variant="default" size="lg" className="rounded-full px-8">Return to Library</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (isRestricted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse">Redirecting to Library...</p>
      </div>
    );
  }

  if (!realVideoId || !info) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* <Header /> */}
      <main className="flex-1 overflow-x-clip">
        <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <VideoPlayer videoId={realVideoId} ambient={ambient} />

              {/* Live Viewer Counter */}
              {viewerId && (
                <div className="flex items-center justify-between">
                  <LiveCounter videoId={realVideoId} userId={viewerId} />
                  <button
                    type="button"
                    onClick={toggleAmbient}
                    aria-pressed={ambient}
                    title={ambient ? "Turn off ambient light" : "Turn on ambient light"}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold tracking-wide transition-colors ${ambient
                      ? 'border-amber-400/40 bg-amber-400/10 text-amber-600 dark:text-amber-300'
                      : 'border-border/60 text-muted-foreground hover:text-foreground'
                      }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    Ambient {ambient ? 'on' : 'off'}
                  </button>
                </div>
              )}

              {/* Tab Navigation */}
              <div className="flex flex-wrap gap-2 pt-2 border-b border-border/10 pb-4">
                <Button
                  variant={activeTab === 'overview' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('overview')}
                  className={`rounded-full px-5 border-border/50 transition-all ${activeTab === 'overview'
                    ? 'bg-[#111827] text-[#f0f8ff] hover:bg-[#1f2937]'
                    : 'hover:bg-secondary/60'
                    }`}
                >
                  Overview
                </Button>
                <Button
                  variant={activeTab === 'chat' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('chat')}
                  className={`tour-ask-ai rounded-full px-5 border-border/50 transition-all ${activeTab === 'chat'
                    ? 'bg-[#111827] text-[#f0f8ff] hover:bg-[#1f2937]'
                    : 'hover:bg-secondary/60'
                    }`}
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  Ask Questions
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full px-5 hover:bg-secondary/60 border-border/50"
                  onClick={() => {
                    import("sonner").then(({ toast }) => {
                      toast.info("Feature under construction!", {
                        description: "Quick Revise is currently being built and will be available soon."
                      });
                    });
                  }}
                >
                  <BookOpen className="mr-2 h-4 w-4" />
                  Quick Revise
                </Button>
                <Button
                  variant={activeTab === 'notes' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('notes')}
                  className={`tour-library-management rounded-full px-5 border-border/50 transition-all ${activeTab === 'notes'
                    ? 'bg-[#111827] text-[#f0f8ff] hover:bg-[#1f2937]'
                    : 'hover:bg-secondary/60'
                    }`}
                >
                  <Book className="mr-2 h-4 w-4" />
                  Notes
                </Button>
                <Button
                  variant={activeTab === 'resources' ? 'default' : 'outline'}
                  onClick={() => setActiveTab('resources')}
                  className={`rounded-full px-5 border-border/50 transition-all ${activeTab === 'resources'
                    ? 'bg-[#111827] text-[#f0f8ff] hover:bg-[#1f2937]'
                    : 'hover:bg-secondary/60'
                    }`}
                >
                  <Library className="mr-2 h-4 w-4" />
                  Resources
                </Button>
              </div>

              {/* Tab Content */}
              {activeTab === 'overview' && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <VideoInfo info={info} />
                  <UserActions />
                </div>
              )}
              {activeTab === 'chat' && <VideoChat videoId={realVideoId} />}
              {activeTab === 'resources' && <VideoResources secureVideoId={rawVideoId} />}
              {activeTab === 'notes' && <VideoNotes videoId={realVideoId} secureVideoId={rawVideoId} channelTitle={info?.channelTitle} />}

            </div>
            <div>
              <RecommendedVideos videos={videos} />
            </div>
          </div>
        </div>
      </main>
      <CreatePost videoId={realVideoId} secureVideoId={rawVideoId} />

      {/* Command Palette Modal */}
      {isCommandPaletteOpen && (
        <CommandPalette
          onClose={() => setIsCommandPaletteOpen(false)}
          onJumpToNotes={() => setActiveTab('notes')}
        />
      )}
    </div>
  );
}


