"use client";

import { ErrorState, GridSkeleton, LoadMore, VideoGrid, usePagedList } from "@/components/channel-videos";

export function PlaylistVideos({ playlistId }) {
  const { data, error, loadingMore, loadMore, retry } = usePagedList(`/api/youtube/playlist?id=${encodeURIComponent(playlistId)}`);
  if (error) return <ErrorState onRetry={retry} text="Couldn't load this playlist right now." />;
  if (!data) return <GridSkeleton />;
  if (!data.items.length) return <p className="py-16 text-center text-muted-foreground">This playlist has no playable videos.</p>;
  return (
    <>
      <VideoGrid items={data.items} numbered showChannel />
      <LoadMore hasMore={!!data.nextPageToken} loading={loadingMore} onLoadMore={loadMore} />
    </>
  );
}
