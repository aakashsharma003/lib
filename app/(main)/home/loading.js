import { VideoSkeleton } from "@/components/video-skelaton";

export default function Loading() {
  return (
    <div className="min-h-screen flex flex-col">
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-2xl font-bold mb-6">Recommended Videos</h1>
        <VideoSkeleton count={12} />
      </main>
    </div>
  );
}
