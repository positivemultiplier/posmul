"use client";

import { useEffect, useRef } from "react";
import { createBrowserSupabaseClient } from "@/infrastructure/supabase/client";

interface UseWorldRealtimeOptions {
  readonly seasonId: string | null | undefined;
  readonly enabled?: boolean;
  readonly debounceMs?: number;
  readonly onWorldEvent: () => void;
}

const REALTIME_TABLES = [
  "chat_messages",
  "world_bosses",
  "alliance_rallies",
  "marches",
  "hex_tiles",
  "players",
  "cities",
  "road_projects",
  "squad_command_queues",
  "season_settlements",
  "private_rooms",
  "world_kill_streaks",
] as const;

/**
 * Supabase Realtime postgres_changes 구독 훅
 * - vertical_game 스키마의 채팅·보스·연맹집결·행군 테이블 변경을 감지해
 *   지정된 디바운스(기본 450ms) 후 최신 월드 스냅샷 동기화 콜백을 호출합니다.
 */
export function useWorldRealtime({
  seasonId,
  enabled = true,
  debounceMs = 450,
  onWorldEvent,
}: UseWorldRealtimeOptions): void {
  const callbackRef = useRef(onWorldEvent);
  callbackRef.current = onWorldEvent;

  useEffect(() => {
    if (!enabled || !seasonId || typeof window === "undefined") return;

    let timerId: number | null = null;
    const scheduleRefresh = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        callbackRef.current();
      }, debounceMs);
    };

    let client: ReturnType<typeof createBrowserSupabaseClient> | null = null;
    try {
      client = createBrowserSupabaseClient();
    } catch {
      return;
    }

    let channel = client.channel(`world-realtime-${seasonId}`);
    for (const table of REALTIME_TABLES) {
      channel = channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "vertical_game",
          table,
        },
        scheduleRefresh
      );
    }

    channel.subscribe();

    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (client) {
        void client.removeChannel(channel);
      }
    };
  }, [seasonId, enabled, debounceMs]);
}
