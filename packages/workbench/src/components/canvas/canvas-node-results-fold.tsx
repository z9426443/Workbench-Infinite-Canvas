import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Download, Expand, History, X } from "lucide-react";
import type { CanvasNodeContext } from "@infinite-canvas/plugin-sdk";
import { canvasApply, nodePreviewImage } from "@infinite-canvas/plugin-sdk/builtin";
import { CanvasNodeType, type CanvasNodeData } from "@infinite-canvas/shared/canvas/schema/canvas";
import { getPluginErrorMessage } from "@infinite-canvas/shared/plugins";
import { toast } from "sonner";
import { workbenchMessageOptions } from "@workbench/components/ui/sonner";
import { canvasThemes } from "@workbench/lib/canvas-theme";
import { useThemeStore } from "@workbench/stores/use-theme-store";
import { hostActions } from "@workbench/lib/canvas/host-actions";
import { readNodeResource } from "@workbench/lib/canvas/node-registry";
import { formatBytes } from "@workbench/lib/image-utils";
import { getImagePreviewRevision, loadImagePreview, previewUrlFor, subscribeImagePreviews } from "@workbench/services/image-storage";
import { buildImageSlotSelection, buildVideoSlotSelection } from "./nodes/image-transactions";

type FoldKind = "image" | "video" | "text" | "audio";

type FoldEntry = {
    id: string;
    kind: FoldKind;
    status: "idle" | "success" | "loading" | "error";
    errorDetails?: string;
    content?: string;
    storageKey?: string;
    naturalWidth?: number;
    naturalHeight?: number;
    bytes?: number;
    mimeType?: string;
    text?: string;
    /** 老节点只有主资源，没有结果数组，用合成条目补齐。 */
    synthetic?: boolean;
};

const accentColor = "#7c5cf6";

/** 汇总节点上的全部结果：新节点读结果数组，老节点回退到主资源。 */
export function collectFoldEntries(node: CanvasNodeData): FoldEntry[] {
    const metadata = node.metadata;
    if (!metadata) return [];
    if (node.type === CanvasNodeType.Image) {
        const images = metadata.images ?? [];
        if (images.length) return images.map((image) => ({
            id: image.id,
            kind: "image" as const,
            status: image.status,
            errorDetails: image.errorDetails,
            content: image.content,
            storageKey: image.storageKey,
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight,
            bytes: image.bytes,
            mimeType: image.mimeType,
        }));
    }
    if (node.type === CanvasNodeType.Video) {
        const videos = metadata.videos ?? [];
        if (videos.length) return videos.map((video) => ({
            id: video.id,
            kind: "video" as const,
            status: video.status,
            errorDetails: video.errorDetails,
            content: video.content,
            storageKey: video.storageKey,
            naturalWidth: video.naturalWidth,
            naturalHeight: video.naturalHeight,
            bytes: video.bytes,
            mimeType: video.mimeType,
        }));
    }
    if (node.type === CanvasNodeType.Text) {
        const texts = metadata.texts ?? [];
        if (texts.length) return texts.map((text) => ({
            id: text.id,
            kind: "text" as const,
            status: text.status,
            errorDetails: text.errorDetails,
            text: text.content,
        }));
    }
    // 老节点没有结果数组，只有主资源或正文，合成一条结果以保证折叠入口始终可用。
    if (metadata.content || metadata.storageKey || metadata.texts?.length) {
        return [{
            id: metadata.primaryImageId ?? metadata.primaryVideoId ?? "primary",
            kind: node.type === CanvasNodeType.Video ? "video" : node.type === CanvasNodeType.Audio ? "audio" : node.type === CanvasNodeType.Text ? "text" : "image",
            status: metadata.status ?? "success",
            errorDetails: metadata.errorDetails,
            content: metadata.content,
            storageKey: metadata.storageKey,
            naturalWidth: metadata.naturalWidth,
            naturalHeight: metadata.naturalHeight,
            bytes: metadata.bytes,
            mimeType: metadata.mimeType,
            text: node.type === CanvasNodeType.Text ? metadata.content : undefined,
            synthetic: true,
        }];
    }
    return [];
}

/**
 * 节点结果折叠：同一节点存在多个图片/视频结果时才显示计数徽标，
 * 点击后在节点右侧展开结果面板，可替换当前结果、预览或下载。
 */
export function CanvasNodeResultsFold({ node, ctx, scale, onOpenChange }: { node: CanvasNodeData; ctx: CanvasNodeContext | null; scale: number; onOpenChange: (open: boolean) => void }) {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const [open, setOpen] = useState(false);
    const entries = useMemo(() => collectFoldEntries(node), [node]);
    const count = entries.length;
    useSyncExternalStore(subscribeImagePreviews, getImagePreviewRevision);

    useEffect(() => {
        setOpen(false);
        onOpenChange(false);
    }, [node.id, onOpenChange]);

    useEffect(() => {
        onOpenChange(open);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (count <= 1) setOpen(false);
    }, [count]);

    useEffect(() => {
        if (!open) return;
        for (const entry of entries) {
            const resource = entry.synthetic ? readNodeResource(node, "render", ctx?.scope) : readNodeResource(node, "render", ctx?.scope, entry.id);
            if (resource?.storageKey) void loadImagePreview(resource.storageKey);
        }
    }, [open, entries, node, ctx]);

    // 单个结果（以及空节点）不显示徽标，超过 1 个结果才折叠入口。
    if (!ctx || count <= 1) return null;

    const report = (error: unknown) => {
        if (!ctx.scope.signal.aborted) toast.error(getPluginErrorMessage(error), workbenchMessageOptions.error);
    };

    const onSelect = (entry: FoldEntry) => {
        if (entry.synthetic) {
            setOpen(false);
            return;
        }
        try {
            if (entry.kind === "image") {
                const op = buildImageSlotSelection(node as never, entry.id);
                void ctx.commands.execute(canvasApply, { ops: [op] }, { scope: ctx.scope }).catch(report);
            } else if (entry.kind === "video") {
                const op = buildVideoSlotSelection(node as never, entry.id);
                void ctx.commands.execute(canvasApply, { ops: [op] }, { scope: ctx.scope }).catch(report);
            } else if (entry.kind === "text") {
                void ctx.commands.execute(canvasApply, { ops: [{ type: "update_node", id: node.id, metadata: { content: entry.text ?? "", primaryTextId: entry.id } }] }, { scope: ctx.scope }).catch(report);
            }
            setOpen(false);
        } catch (error) {
            report(error);
        }
    };

    const onPreview = (entry: FoldEntry) => {
        if (entry.kind !== "image") return;
        void ctx.commands.execute(nodePreviewImage, { nodeId: node.id, slotId: entry.synthetic ? undefined : entry.id }, { scope: ctx.scope }).catch(report);
    };

    const onDownload = (entry: FoldEntry) => {
        void hostActions.nodeDownloadResource({ nodeId: node.id, slotId: entry.synthetic ? undefined : entry.id }, ctx.scope.signal).catch(report);
    };

    return (
        <>
            <button
                type="button"
                className="absolute bottom-2 right-2 z-40 grid size-7 place-items-center rounded-full text-[11px] font-semibold tabular-nums transition duration-150 hover:scale-105 active:scale-95"
                style={{
                    background: count ? accentColor : theme.toolbar.panel,
                    color: count ? "#ffffff" : theme.node.muted,
                    border: count ? "none" : `1px solid ${theme.toolbar.border}`,
                    // 干净的扁平圆钮，只留柔和的中性投影，不加内高光和主色光圈。
                    boxShadow: count
                        ? `0 2px 6px rgba(15,23,42,.28), 0 8px 18px rgba(15,23,42,.20)`
                        : `0 1px 3px rgba(15,23,42,.24), 0 6px 14px rgba(15,23,42,.18)`,
                }}
                aria-label={open ? "收起生成结果" : "展开生成结果"}
                title={open ? "收起生成结果" : "展开生成结果"}
                onClick={(event) => { event.stopPropagation(); setOpen((value) => !value); }}
                onMouseDown={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
            >
                {count ? count : <History className="size-3" />}
            </button>
            {open ? (
                <div
                    className="pointer-events-auto absolute left-full top-0 z-[60] ml-4 w-[300px] max-w-[60vw] origin-top-left overflow-hidden rounded-2xl border shadow-[0_18px_50px_rgba(15,23,42,.18)]"
                    style={{ background: theme.toolbar.panel, borderColor: theme.toolbar.border, color: theme.node.text, transform: `scale(${1 / Math.max(0.2, scale)})` }}
                    onMouseDown={(event) => event.stopPropagation()}
                    onPointerDown={(event) => event.stopPropagation()}
                    onWheel={(event) => event.stopPropagation()}
                >
                    <header className="flex items-center justify-between gap-2 px-4 py-3">
                        <span className="text-sm font-semibold">{`结果 · ${count}`}</span>
                        <button type="button" className="grid size-7 place-items-center rounded-lg transition hover:scale-[1.04]" style={{ color: theme.node.text }} aria-label="关闭结果面板" title="关闭" onClick={(event) => { event.stopPropagation(); setOpen(false); }}>
                            <X className="size-4" />
                        </button>
                    </header>
                    <div className="flex max-h-[420px] flex-col gap-2 overflow-y-auto px-3 pb-3">
                        {count ? entries.map((entry) => (
                            <FoldResultItem key={entry.id} node={node} entry={entry} scope={ctx.scope} onSelect={onSelect} onPreview={onPreview} onDownload={onDownload} />
                        )) : <div className="py-6 text-center text-xs opacity-60">还没有生成结果</div>}
                    </div>
                    <footer className="px-4 pb-3 pt-1 text-[11px] opacity-70">{node.type === CanvasNodeType.Text ? "点击文本可替换当前内容" : "点击封面可替换当前结果"}</footer>
                </div>
            ) : null}
        </>
    );
}

function FoldResultItem({ node, entry, scope, onSelect, onPreview, onDownload }: {
    node: CanvasNodeData;
    entry: FoldEntry;
    scope: CanvasNodeContext["scope"];
    onSelect: (entry: FoldEntry) => void;
    onPreview: (entry: FoldEntry) => void;
    onDownload: (entry: FoldEntry) => void;
}) {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const resource = entry.synthetic ? readNodeResource(node, "render", scope) : readNodeResource(node, "render", scope, entry.id);
    const storageKey = resource?.storageKey ?? entry.storageKey;
    const source = previewUrlFor(storageKey) ?? resource?.url ?? entry.content;
    const isPrimary = entry.synthetic
        ? Boolean(resource)
        : node.metadata?.primaryImageId === entry.id || node.metadata?.primaryVideoId === entry.id || (node.metadata?.primaryTextId ?? undefined) === entry.id;
    const failed = entry.status === "error";
    const loading = entry.status === "loading";

    return (
        <div className="group/result relative overflow-hidden rounded-xl border transition" style={{ borderColor: isPrimary ? theme.node.activeStroke : theme.toolbar.border, background: theme.node.fill, boxShadow: isPrimary ? `0 0 0 1px ${theme.node.activeStroke}` : undefined }}>
            {entry.kind === "text" ? (
                <button type="button" className="block max-h-[160px] w-full overflow-y-auto px-3 py-3 text-left text-[12px] leading-5" onClick={(event) => { event.stopPropagation(); onSelect(entry); }} title="设为当前内容">
                    <span className="whitespace-pre-wrap break-words">{entry.text || "（空内容）"}</span>
                </button>
            ) : (
                <button type="button" className="block aspect-[4/3] w-full overflow-hidden" onClick={(event) => { event.stopPropagation(); onSelect(entry); }} title="设为当前结果">
                    {source ? (
                        entry.kind === "video"
                            ? <video src={source} muted playsInline preload="metadata" className="pointer-events-none size-full select-none object-contain" />
                            : <img src={source} alt={node.title} draggable={false} className="pointer-events-none size-full select-none object-contain" />
                    ) : failed ? (
                        <span className="px-3 py-6 text-center text-[11px] text-red-300">{entry.errorDetails || "生成失败"}</span>
                    ) : loading ? (
                        <span className="flex items-center justify-center gap-2 py-6 text-[11px] opacity-70"><span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />生成中</span>
                    ) : (
                        <span className="flex items-center justify-center gap-2 py-6 text-[11px] opacity-70">暂无可用结果</span>
                    )}
                </button>
            )}
            {entry.kind !== "text" && resource ? (
                <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/result:opacity-100">
                    {entry.kind === "image" ? (
                        <button type="button" className="grid size-7 place-items-center rounded-lg border shadow-sm backdrop-blur-md transition hover:scale-[1.05]" style={{ background: theme.toolbar.panel, borderColor: theme.toolbar.border, color: theme.toolbar.activeText }} title="放大预览" onClick={(event) => { event.stopPropagation(); onPreview(entry); }}>
                            <Expand className="size-3.5" />
                        </button>
                    ) : null}
                    <button type="button" className="grid size-7 place-items-center rounded-lg border shadow-sm backdrop-blur-md transition hover:scale-[1.05]" style={{ background: theme.toolbar.panel, borderColor: theme.toolbar.border, color: theme.toolbar.activeText }} title="下载" onClick={(event) => { event.stopPropagation(); onDownload(entry); }}>
                        <Download className="size-3.5" />
                    </button>
                </div>
            ) : null}
            {isPrimary ? <span className="absolute left-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-medium leading-none text-white backdrop-blur-sm">当前</span> : null}
            {entry.bytes ? <span className="absolute bottom-2 left-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[10px] leading-none text-white backdrop-blur-sm">{formatBytes(entry.bytes)}</span> : null}
        </div>
    );
}
