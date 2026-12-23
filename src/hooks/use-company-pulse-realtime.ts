"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Listens for changes to objectives and tasks and re-renders the current
 * route's Server Components, so fresh data always comes back through RLS.
 *
 * Only `objectives` and `tasks` are in the realtime publication: neither holds
 * confidential text. `task_details` is never broadcast; when a title or notes
 * change, a DB trigger bumps tasks.updated_at so we still hear about it.
 * Event payloads are deliberately ignored here: we only use them as a signal.
 */
export function useCompanyPulseRealtime({
  debounceMs = 500,
  channelName = "company-pulse",
}: { debounceMs?: number; channelName?: string } = {}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();

    const scheduleRefresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        router.refresh();
      }, debounceMs);
    };

    const channel = supabase
      .channel(channelName)
      .on("postgres_changes", { event: "*", schema: "public", table: "objectives" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, scheduleRefresh)
      .subscribe();

    // Catch up on anything missed while the tab was in the background.
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleRefresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [router, debounceMs, channelName]);
}
