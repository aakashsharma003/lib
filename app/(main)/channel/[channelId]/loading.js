import { GridSkeleton } from "@/components/channel-videos";

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-busy="true">
      <div className="mt-4 aspect-[6/1] w-full rounded-2xl bg-secondary/60 animate-pulse" />
      <div className="flex items-center gap-5 py-6">
        <div className="h-20 w-20 rounded-full bg-secondary/70 animate-pulse sm:h-32 sm:w-32" />
        <div className="flex-1 space-y-3">
          <div className="h-8 w-64 max-w-full rounded bg-secondary/70 animate-pulse" />
          <div className="h-4 w-48 rounded bg-secondary/50 animate-pulse" />
          <div className="h-9 w-28 rounded-full bg-secondary/60 animate-pulse" />
        </div>
      </div>
      <div className="mb-6 h-12 border-b border-border/60" />
      <GridSkeleton />
    </div>
  );
}
