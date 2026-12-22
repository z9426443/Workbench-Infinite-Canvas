# 定制改动明细（相对 upstream v1.1.0）

## 1. 内置提示词库
- 新增 `packages/workbench/public/shuixai-prompts.json`（5452 条，约 11 MB）。
- `packages/workbench/src/services/api/prompt-source-presets.ts` 增加内置来源 `shuixai-prompts`。

## 2. 提示词库性能
- `packages/workbench/src/components/canvas/side-panel/prompts.tsx`：每批 50 条分批渲染、预计算搜索索引、`useDeferredValue`、行组件 `memo`、图片 `lazy/async`。

## 3. 启动性能
- `packages/workbench/src/services/api/prompts.ts`：内置本地资源走内存缓存，不写 IndexedDB、不参与定时刷新队列。
- `packages/workbench/src/services/api/prompt-source-runtime.ts`：远程源 15 秒超时。
- `packages/workbench/src/hooks/use-prompt-source-scheduler.ts`：首次检查延后 20 秒。
- 实测启动时不再发起 GitHub 远程提示词请求。

## 4. 偏好设置默认参数
- `packages/workbench/src/components/layout/config-preferences.tsx`：默认比例 / 分辨率 / 质量。
- `packages/workbench/src/lib/canvas/node-creation.ts`：新建图片/视频节点按当前默认参数初始化 metadata 与节点尺寸。

## 5. 提示词预览
- `packages/workbench/src/components/prompts/prompt-detail-dialog.tsx`：预览图 `object-contain` 完整显示。

## 6. 本地存储迁移
- `packages/server/src/storage/fs-storage.ts`：新增 `copyTo`。
- `packages/server/src/server/storage.ts`：`change-folder` 接口，迁移、备份、失败恢复、路径校验。
- `packages/server/src/config.ts`、`apps/cli/src/cli.ts`：保存/恢复 `dataDirectory`。
- `packages/shared/src/storage-data.ts`、`packages/workbench/src/lib/storage-request.ts`、`packages/workbench/src/services/storage-inspection/{runtime,http}.ts`、`packages/workbench/src/components/layout/config-local-storage.tsx`：错误码与设置界面。

## 7. 画布节点结果折叠
- `packages/workbench/src/components/canvas/canvas-node-results-fold.tsx`：统一结果折叠组件（图片/视频/文本/音频）。
- `packages/workbench/src/components/canvas/canvas-node.tsx`：节点挂载折叠入口。
- `packages/workbench/src/components/canvas/nodes/image.tsx`、`media.tsx`：接入新组件，移除旧结果面板。
- `packages/shared/src/canvas/schema/canvas.ts`、`nodes/image-transactions.ts`、`nodes/builtin-nodes.tsx`：恢复视频多结果 schema 与选择逻辑。
- `packages/workbench/src/pages/canvas/hooks/use-node-generation.ts`：同一节点再次生成时累加历史结果（图片 `images`、视频 `videos`）。
- 结果徽标仅在节点有 2 个及以上结果时显示；展开面板可切换当前结果、预览、下载。

## 8. 桌面打包
- `packaging/`：Workbench 1.1.0 的 electron-builder 配置、图标、更新服务器脚本。
- 桌面主进程保留 Workbench 品牌与本地服务启动逻辑。
