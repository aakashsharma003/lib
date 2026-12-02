/* eslint-disable @next/next/no-img-element -- thumbnails come straight from YouTube's CDN */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, ListVideo } from "lucide-react";
import { getPlaylist } from "@/app/utils/youtube";
import { PlaylistVideos } from "@/components/playlist-videos";
import { decodeHtml } from "@/lib/utils";

export async function generateMetadata({ params }) {
  const { playlistId } = await params;
  const playlist = await getPlaylist(playlistId);
  return { title: playlist ? `${decodeHtml(playlist.title)} · Library` : "Playlist not found" };
}

export default async function PlaylistPage({ params }) {
  const { playlistId } = await params;
  const playlist = await getPlaylist(playlistId);
  if (!playlist) notFound();

  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-6 rounded-2xl border border-border/50 bg-secondary/20 p-5 sm:flex-row">
        <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-secondary sm:w-80">
          {playlist.thumbnail && <img src={playlist.thumbnail} alt="" className="h-full w-full object-cover" />}
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
            <ListVideo className="h-3.5 w-3.5" /> {playlist.count} videos
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Playlist</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">{decodeHtml(playlist.title)}</h1>
          <Link href={`/channel/${playlist.channelId}`} className="mt-2 inline-block text-sm font-semibold hover:text-primary">
            {playlist.channelTitle}
          </Link>
          {playlist.description && (
            <p className="mt-3 line-clamp-4 max-w-3xl whitespace-pre-wrap text-sm text-muted-foreground">{playlist.description}</p>
          )}
          <a
            href={`https://www.youtube.com/playlist?list=${playlist.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-medium hover:bg-secondary/70"
          >
            Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </header>

      <PlaylistVideos playlistId={playlist.id} />
    </div>
  );
}
