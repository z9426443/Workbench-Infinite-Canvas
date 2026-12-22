import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState, type ComponentProps } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ListEmpty } from "@workbench/components/ui/list-empty";
import { MOTION_EASE, Skeleton } from "@workbench/components/ui/react-bits";
import { toast } from "sonner";
import { workbenchMessageOptions } from "@workbench/components/ui/sonner";
import { SidePanelSearch } from "./search";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ChevronRight, Eye, FileText, Plus } from "lucide-react";
import type { PluginCanvasSideTab } from "@infinite-canvas/plugin-sdk";
import { canvasInsertAsset } from "@infinite-canvas/plugin-sdk/builtin";
import { getPluginErrorMessage } from "@infinite-canvas/shared/plugins";
import { cn } from "@infinite-canvas/plugin-sdk/ui/utils";
import { canvasThemes, type CanvasTheme } from "@workbench/lib/canvas-theme";
import { runPluginCallback } from "@workbench/lib/plugins/runtime";
import { PromptDetailDialog } from "@workbench/components/prompts/prompt-detail-dialog";
import { fetchSourcePrompts, type Prompt } from "@workbench/services/api/prompts";
import { usePromptSourceStore } from "@workbench/stores/use-prompt-source-store";
import { useThemeStore } from "@workbench/stores/use-theme-store";

const PROMPT_BATCH_SIZE = 50;

export function CanvasPromptsTab({ ctx, view }: ComponentProps<PluginCanvasSideTab["Content"]>) {
    const sources = usePromptSourceStore((state) => state.sources);
    const enabledSources = useMemo(() => sources.filter((source) => source.enabled), [sources]);
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const [keyword, setKeyword] = useState("");
    const deferredKeyword = useDeferredValue(keyword);
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [detail, setDetail] = useState<Prompt | null>(null);
    const copyPrompt = useCallback(async (prompt: string) => {
        if (ctx.signal.aborted) return;
        try {
            await runPluginCallback(ctx, "builtin:prompts", "copy", () => navigator.clipboard.writeText(prompt));
            if (!ctx.signal.aborted) toast.success("已复制提示词", workbenchMessageOptions.success);
        } catch {
            if (!ctx.signal.aborted) toast.error("复制失败", workbenchMessageOptions.error);
        }
    }, [ctx]);
    const insertPrompt = useCallback(async (item: Prompt) => {
        if (ctx.signal.aborted) return;
        try { await ctx.commands.execute(canvasInsertAsset, { asset: { kind: "text", content: item.prompt, title: item.title }, position: view.getCenter() }, { scope: ctx.scope }); }
        catch (error) { if (!ctx.signal.aborted) toast.error(getPluginErrorMessage(error), workbenchMessageOptions.error); }
    }, [ctx, view]);
    const viewPrompt = useCallback((item: Prompt) => { if (!ctx.signal.aborted) setDetail(item); }, [ctx]);
    return <div className="flex h-full flex-col">
        <div className="px-3 pb-2.5 pt-1"><SidePanelSearch placeholder="搜索提示词" value={keyword} onChange={setKeyword} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"><div className="space-y-1">
            {enabledSources.length ? enabledSources.map((source) => <PromptSourceGroup key={source.id} sourceId={source.id} sourceName={source.name} keyword={deferredKeyword} open={!!expanded[source.id]} theme={theme} onToggle={() => setExpanded((previous) => ({ ...previous, [source.id]: !previous[source.id] }))} onInsert={insertPrompt} onView={viewPrompt} />) : <ListEmpty text="暂无提示词" className="pt-12" />}
        </div></div>
        <PromptDetailDialog prompt={detail} onClose={() => setDetail(null)} onCopy={(prompt) => void copyPrompt(prompt)} />
    </div>;
}

function PromptSourceGroup({ sourceId, sourceName, keyword, open, theme, onToggle, onInsert, onView }: { sourceId: string; sourceName: string; keyword: string; open: boolean; theme: CanvasTheme; onToggle: () => void; onInsert: (prompt: Prompt) => Promise<void>; onView: (prompt: Prompt) => void }) {
    const showResults = open || !!keyword;
    const query = useQuery({ queryKey: ["side-panel-prompts", sourceId], queryFn: () => fetchSourcePrompts(sourceId), enabled: showResults, staleTime: 1000 * 60 * 60 });
    const [visibleCount, setVisibleCount] = useState(PROMPT_BATCH_SIZE);
    const items = query.data;
    const searchIndex = useMemo(() => new Map((items || []).map((item) => [item.id, [item.title, item.prompt, ...item.tags].join(" ").toLowerCase()])), [items]);
    const filtered = useMemo(() => {
        const list = items || [];
        const value = keyword.trim().toLowerCase();
        if (!value) return list;
        return list.filter((item) => (searchIndex.get(item.id) || "").includes(value));
    }, [items, keyword, searchIndex]);
    const visibleItems = filtered.slice(0, visibleCount);
    const remaining = filtered.length - visibleItems.length;
    useEffect(() => {
        setVisibleCount(PROMPT_BATCH_SIZE);
    }, [sourceId, keyword, open]);
    return <div>
        <button type="button" onClick={onToggle} className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-xs font-semibold opacity-75 transition hover:opacity-100">
            <ChevronRight className={cn("size-3.5 transition-transform", showResults && "rotate-90")} /><BookOpen className="size-3.5" /><span className="min-w-0 flex-1 truncate">{sourceName}</span>{showResults && query.isSuccess ? <span className="opacity-50">{filtered.length}</span> : null}
        </button>
        <AnimatePresence initial={false}>
            {showResults ? <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: MOTION_EASE }}
                className="overflow-hidden px-1 pb-2 pt-1"
            >
                {query.isLoading ? <div role="status" aria-label="正在加载提示词" className="space-y-2 py-1">
                    {Array.from({ length: 4 }, (_, index) => <div key={index} className="flex items-center gap-2.5 px-2 py-1">
                        <Skeleton className="size-10 shrink-0 rounded-md" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                            <Skeleton className="h-3.5 w-3/4 rounded" />
                            <Skeleton className="h-3 w-1/2 rounded" />
                        </div>
                    </div>)}
                </div> : query.isError ? <button type="button" onClick={() => void query.refetch()} className="block w-full py-4 text-center text-xs text-red-500 opacity-80 transition hover:opacity-100">加载失败，点击重试</button> : filtered.length ? <div className="space-y-1.5">
                    {visibleItems.map((item) => <PromptRow key={item.id} item={item} theme={theme} onInsert={onInsert} onView={onView} />)}
                    {remaining > 0 ? <button type="button" onClick={() => setVisibleCount((count) => Math.min(filtered.length, count + PROMPT_BATCH_SIZE))} className="block w-full rounded-md py-2 text-center text-xs opacity-60 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10">显示更多（还有 {remaining} 条）</button> : null}
                </div> : <div className="py-4 text-center text-xs opacity-40">{keyword ? "无匹配提示词" : "该来源暂无提示词"}</div>}
            </motion.div> : null}
        </AnimatePresence>
    </div>;
}

const PromptRow = memo(function PromptRow({ item, theme, onInsert, onView }: { item: Prompt; theme: CanvasTheme; onInsert: (prompt: Prompt) => Promise<void>; onView: (prompt: Prompt) => void }) {
    return <div className="group relative flex items-center gap-2.5 rounded-lg px-2 py-2 transition hover:bg-black/5 dark:hover:bg-white/5">
        {item.coverUrl ? <img src={item.coverUrl} alt="" className="size-10 shrink-0 rounded-md object-cover" loading="lazy" decoding="async" /> : <span className="grid size-10 shrink-0 place-items-center rounded-md" style={{ background: theme.node.panel }}><FileText className="size-4 opacity-50" /></span>}
        <button type="button" onClick={() => onView(item)} className="min-w-0 flex-1 text-left"><div className="truncate text-sm font-medium leading-snug">{item.title}</div><div className="mt-0.5 truncate text-xs leading-snug opacity-50">{item.prompt}</div></button>
        <div className="flex shrink-0 flex-col items-center gap-0.5">
            <button type="button" onClick={() => onView(item)} className="grid size-6 place-items-center rounded-md opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10" aria-label="查看详情" title="查看详情"><Eye className="size-3.5" /></button>
            <button type="button" onClick={() => void onInsert(item)} className="grid size-6 place-items-center rounded-md opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10" style={{ color: theme.toolbar.activeText }} aria-label="插入画布" title="插入画布"><Plus className="size-3.5" /></button>
        </div>
    </div>;
});
