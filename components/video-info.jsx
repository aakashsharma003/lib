"use client"

import { useState } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

import Link from "next/link"
import { decodeHtml } from "@/lib/utils"
import { formatCount } from "@/lib/format"

function ChannelLink({ channelId, className, children }) {
  return channelId
    ? <Link href={`/channel/${channelId}`} className={className}>{children}</Link>
    : <div className={className}>{children}</div>
}

export function VideoInfo({ info }) {
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false)


  const formatDate = (dateString) => {
    if (!dateString) return "";
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  return (
    <div className="mt-4">
      <h1 className="text-xl sm:text-2xl font-bold leading-tight">{decodeHtml(info?.title)}</h1>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mt-6 mb-4">
        <div className="flex items-center gap-4 mb-3 sm:mb-0">
          <ChannelLink channelId={info?.channelId} className="shrink-0">
            <Avatar className="h-10 w-10 border border-border/50">
              {info?.channelAvatar && <AvatarImage src={info.channelAvatar} alt={info?.channelTitle || "Channel"} />}
              <AvatarFallback>{info?.channelTitle?.charAt(0) || 'C'}</AvatarFallback>
            </Avatar>
          </ChannelLink>
          <div className="flex flex-col justify-center min-w-0">
            <ChannelLink channelId={info?.channelId} className="font-bold text-foreground leading-tight hover:text-primary transition-colors truncate">
              {info?.channelTitle}
            </ChannelLink>
            {info?.subscriberCount != null && (
              <p className="text-xs text-muted-foreground mt-0.5">{formatCount(info.subscriberCount)} subscribers</p>
            )}
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          {info?.channelId && (
            <Button asChild variant="secondary" className="flex-1 sm:flex-none rounded-full font-semibold px-5">
              <Link href={`/channel/${info.channelId}`}>View channel</Link>
            </Button>
          )}
          {info?.channelId && (
            <Button asChild className="flex-1 sm:flex-none rounded-full font-semibold px-6 bg-[#111827] hover:bg-[#1f2937] text-[#f0f8ff]">
              {/* Subscribing needs the user's YouTube account, so hand off to YouTube's confirm dialog. */}
              <a href={`https://www.youtube.com/channel/${info.channelId}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">
                Subscribe
              </a>
            </Button>
          )}
        </div>
      </div>
      <div className="mt-2 bg-secondary/30 p-4 rounded-xl border border-border/10 transition-all duration-300">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="font-semibold text-sm text-foreground">{formatCount(info?.viewCount) || 0} views</span>
          <span className="text-muted-foreground text-sm font-semibold">•</span>
          <span className="font-semibold text-sm text-foreground">{formatDate(info?.publishedAt)}</span>
          <Badge variant="secondary" className="ml-auto bg-[#f0f8ff] text-[#111827] hover:bg-[#e0f0ff] dark:bg-[#1e293b] dark:text-[#94a3b8] border-none transition-colors">#education</Badge>
        </div>
        <p className={`text-sm text-foreground/90 whitespace-pre-wrap ${isDescriptionExpanded ? '' : 'line-clamp-3'}`}>
          {info?.description}
        </p>
        <Button
          variant="ghost"
          onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
          className="mt-2 p-0 h-auto font-semibold hover:bg-transparent text-primary"
        >
          {isDescriptionExpanded ? 'Show less' : 'Show more'}
        </Button>
      </div>
    </div>
  )
}

