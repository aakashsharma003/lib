/* eslint-disable @next/next/no-img-element -- banners/avatars come straight from YouTube's CDN */
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { getChannel } from "@/app/utils/youtube";
import { ChannelView } from "@/components/channel-view";
import { GridSkeleton } from "@/components/channel-videos";
import { formatCount } from "@/lib/format";

export async function generateMetadata({ params }) {
  const { channelId } = await params;
  const channel = await getChannel(channelId);
  return { title: channel ? `${channel.title} · Library` : "Channel not found" };
}

export default async function ChannelPage({ params }) {
  const { channelId } = await params;
  const channel = await getChannel(channelId);
  if (!channel) notFound();

  const stats = [
    channel.handle,
    channel.subscriberCount && `${formatCount(channel.subscriberCount)} subscribers`,
    channel.videoCount && `${formatCount(channel.videoCount)} videos`,
  ].filter(Boolean);
  const ytUrl = `https://www.youtube.com/channel/${channel.id}`;

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8">
      {channel.banner ? (
        <div className="mt-4 aspect-[6/1] w-full overflow-hidden rounded-2xl bg-secondary">
          <img src={channel.banner} alt="" className="h-full w-full object-cover" />
        </div>
      ) : (
        <div className="mt-4 h-24 w-full rounded-2xl bg-gradient-to-r from-secondary via-secondary/60 to-secondary" />
      )}

      <header className="flex flex-col gap-5 py-6 sm:flex-row sm:items-center">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-border/50 bg-secondary sm:h-32 sm:w-32">
          {channel.avatar && <img src={channel.avatar} alt={channel.title} className="h-full w-full object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">{channel.title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{stats.join(" • ")}</p>
          {channel.description && (
            <Link href="?tab=about" scroll={false} className="mt-2 block max-w-2xl text-sm text-muted-foreground hover:text-foreground">
              <span className="line-clamp-1">{channel.description.split("\n")[0]}</span>
            </Link>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {/* Subscribing needs the user's YouTube account, so hand off to YouTube's confirm dialog. */}
            <a
              href={`${ytUrl}?sub_confirmation=1`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center rounded-full bg-foreground px-5 text-sm font-semibold text-background hover:opacity-90"
            >
              Subscribe
            </a>
            <a
              href={ytUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-secondary/70"
            >
              Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <Suspense fallback={<GridSkeleton />}>
        <ChannelView channel={channel} />
      </Suspense>
    </div>
  );
}
