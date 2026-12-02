import { searchVideos } from "@/app/utils/youtube";
import { VideoFeed } from "@/components/video-feed";
import { Suspense } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { VideoSkeleton } from "@/components/video-skelaton";

async function Feed({ searchQuery, studyMode }) {
  const result = await searchVideos(searchQuery, "", { studyMode });
  return (
    <VideoFeed
      // remount when study mode flips so the feed resets to the new results
      key={studyMode ? "study" : "open"}
      studyMode={studyMode}
      initialVideos={result.items}
      initialPageToken={result.nextPageToken}
      searchQuery={searchQuery}
      initialBlocked={result.blockedByAI}
      initialError={!!result.error}
    />
  );
}

export default async function HomePage({ searchParams }) {
  const { userId } = await auth();

  // Double-check: if not logged in, redirect to landing page
  if (!userId) {
    redirect("/");
  }

  const params = await searchParams;
  const searchQuery = (params?.search || "").trim(); // Empty string relies on API fallback
  // Study mode is on unless the user turned it off in their profile preferences.
  const user = await currentUser();
  const studyMode = user?.unsafeMetadata?.studyMode !== false;

  return (
    <div className="min-h-screen flex flex-col">
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold mb-6">
          {studyMode ? "Recommended Videos" : "Videos"}
          {searchQuery && (
            <span className="block text-sm font-normal text-muted-foreground mt-1">
              Results for &ldquo;{searchQuery}&rdquo;
            </span>
          )}
        </h1>
        {/* keyed so a new search immediately swaps to the skeleton while results stream in */}
        <Suspense key={`${searchQuery}:${studyMode}`} fallback={<VideoSkeleton count={12} />}>
          <Feed searchQuery={searchQuery} studyMode={studyMode} />
        </Suspense>
      </main>
    </div>
  );
}
