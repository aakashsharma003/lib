"use client";

import Image from "next/image"
import Link from "next/link"
import { BookOpen, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { RecommendedVideoSkeleton } from "./video-skelaton"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { createSecureVideoLink } from "@/app/actions/video"
import { decodeHtml } from "@/lib/utils"


export function RecommendedVideos({ videos }) {
  const router = useRouter();
  const [loadingVideoId, setLoadingVideoId] = useState(null);
  if (!videos) {
    return (
      <div>
        <h2 className="text-xl font-semibold mb-4 px-2">Recommended videos</h2>
        <RecommendedVideoSkeleton count={8} />
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div>
        <h2 className="text-xl font-semibold mb-4 px-2">Recommended videos</h2>
        <p className="text-sm text-muted-foreground px-2">No recommendations available right now.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-xl font-semibold mb-4 px-2">Recommended videos</h2>
      <div className="flex flex-col">
        {videos?.map((video) => {
          const isYouTube = video.platform === 'youtube' || !video.platform;
          const platformDomain = video.platform === 'youtube' ? 'youtube.com' : (video.platform === 'udemy' ? 'udemy.com' : 'coursera.org');

          const platformIcon = (
            <Image
              src={`https://www.google.com/s2/favicons?domain=${platformDomain}&sz=128`}
              alt={video.platform || 'youtube'}
              width={14}
              height={14}
              className="rounded-sm object-contain"
            />
          );

          const isNavigating = loadingVideoId === video?.videoId;

          const content = (
            <div className={`flex items-start group hover:bg-secondary/10 p-1.5 -mx-1.5 rounded-lg transition-colors ${(!isYouTube || isNavigating) ? 'cursor-pointer' : 'cursor-pointer'} ${isNavigating ? 'opacity-70 pointer-events-none' : ''}`}>
              <div className="relative flex-shrink-0 mr-2.5 w-[160px] h-[90px]">
                <Image
                  src={video?.thumbnail || "/placeholder.svg"}
                  alt={video?.title || "Video thumbnail"}
                  fill
                  sizes="160px"
                  unoptimized={!!video?.thumbnail?.includes("ytimg.com")}
                  style={{ objectFit: 'cover' }}
                  className="rounded-lg"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                  {isNavigating && <Loader2 className="w-5 h-5 text-primary animate-spin" />}
                </div>
                <div className="tour-platform-tag absolute bottom-1 right-1 flex items-center gap-1 bg-black/80 backdrop-blur-sm px-1 py-0.5 rounded">
                  {platformIcon}
                  {video.duration && (
                    <span className="text-white text-[10px] font-medium tracking-wide tabular-nums">
                      {video.duration}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-grow min-w-0 pt-0.5">
                <h3 className="font-semibold text-sm leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                  {decodeHtml(video.title)}
                </h3>
                <div className="flex items-center justify-between mt-1.5">
                  {video.channelId ? (
                    <Link
                      href={`/channel/${video.channelId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs text-muted-foreground truncate hover:text-foreground transition-colors"
                    >
                      {video.channelTitle}
                    </Link>
                  ) : (
                    <p className="text-xs text-muted-foreground truncate">{video.channelTitle}</p>
                  )}
                  {!isYouTube && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground capitalize">
                      {video.platform}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {video.publishedAt ? new Date(video.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''}
                </p>
              </div>
            </div>
          );

          return isYouTube ? (
            <div
              key={video?.videoId}
              onClick={async () => {
                if (isNavigating) return;
                setLoadingVideoId(video.videoId);
                try {
                  const encryptedId = await createSecureVideoLink(video.videoId);
                  if (!encryptedId) throw new Error("no link");
                  router.push(`/video/${encryptedId}`);
                } catch (e) {
                  toast.error("Failed to secure link. Access denied.");
                  setLoadingVideoId(null);
                }
              }}
            >
              {content}
            </div>
          ) : (
            <div
              key={video?.videoId || Math.random()}
              onClick={() => toast.info("We are working to bring these as well!", {
                description: `Support for ${video.platform || 'other platforms'} videos is coming soon.`
              })}
            >
              {content}
            </div>
          );
        })}
      </div>
    </div>
  )
}

