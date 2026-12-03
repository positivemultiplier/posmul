"use client";

import { MobileAppShell } from "@/components/mobile/mobile-app-shell";
import { UnifiedGroupStudyRoom } from "@/components/study-room/UnifiedGroupStudyRoom";

export default function StudyRoomPage() {
  return (
    <MobileAppShell>
      <UnifiedGroupStudyRoom />
    </MobileAppShell>
  );
}
