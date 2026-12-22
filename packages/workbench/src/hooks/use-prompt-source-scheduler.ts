import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { refreshDueSources } from "@workbench/services/api/prompts";
import { usePromptSourceStore } from "@workbench/stores/use-prompt-source-store";

const CHECK_INTERVAL_MS = 60_000;
// 首次检查延后到界面可用之后，避免与首屏渲染争抢网络与主线程。
const FIRST_CHECK_DELAY_MS = 20_000;

/** Periodically update only the sources whose last successful refresh is due. */
export function usePromptSourceScheduler() {
    const queryClient = useQueryClient();
    const intervalMinutes = usePromptSourceStore((state) => state.schedule.intervalMinutes);

    useEffect(() => {
        if (!intervalMinutes) return;
        let running = false;
        const tick = async () => {
            if (running) return;
            const { updateSchedule } = usePromptSourceStore.getState();
            running = true;
            try {
                const result = await refreshDueSources(intervalMinutes * 60_000);
                if (!result.results.length) return;
                updateSchedule("lastFetchedAt", new Date().toISOString());
                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: ["prompts"] }),
                    queryClient.invalidateQueries({ queryKey: ["side-panel-prompts"] }),
                    queryClient.invalidateQueries({ queryKey: ["prompt-source-statuses"] }),
                ]);
            } catch {
                // Per-source errors are stored in source state and retried during the next check cycle.
            } finally {
                running = false;
            }
        };
        const first = window.setTimeout(() => void tick(), FIRST_CHECK_DELAY_MS);
        const timer = window.setInterval(() => void tick(), CHECK_INTERVAL_MS);
        return () => { window.clearTimeout(first); window.clearInterval(timer); };
    }, [intervalMinutes, queryClient]);
}
