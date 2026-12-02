"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

/**
 * Study mode preference, stored per user in Clerk's unsafeMetadata
 * (client-writable). On by default: only an explicit false turns it off.
 */
export function useStudyMode() {
  const { user, isLoaded } = useUser();
  const [pending, setPending] = useState(null);
  const router = useRouter();

  const saved = user?.unsafeMetadata?.studyMode !== false;
  const enabled = pending ?? saved;

  async function setEnabled(value) {
    if (!user) return;
    setPending(value);
    try {
      await user.update({
        unsafeMetadata: { ...user.unsafeMetadata, studyMode: value },
      });
      // Re-render server components (e.g. the home feed) with the new preference.
      router.refresh();
    } catch (error) {
      console.error("Failed to update study mode:", error);
    } finally {
      setPending(null);
    }
  }

  return { enabled, setEnabled, isLoaded, saving: pending !== null };
}

export function StudyModeSettings() {
  const { enabled, setEnabled, isLoaded, saving } = useStudyMode();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold">Preferences</h1>
        <p className="text-sm text-muted-foreground">Customize how Library works for you.</p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
        <div className="space-y-1">
          <Label htmlFor="study-mode" className="text-sm font-medium">Study mode</Label>
          <p className="text-sm text-muted-foreground">
            Only educational videos in search, recommendations and playback. Turn it off to watch anything, like on YouTube.
          </p>
        </div>
        <Switch
          id="study-mode"
          checked={enabled}
          onCheckedChange={setEnabled}
          disabled={!isLoaded || saving}
        />
      </div>
    </div>
  );
}
