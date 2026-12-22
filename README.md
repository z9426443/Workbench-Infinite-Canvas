# Workbench Infinite Canvas

基于开源项目 [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas) v1.1.0 定制的桌面工作台（Windows NSIS 安装包），保留上游全部功能并加入多项定制改进。

- 上游版本：`v1.1.0`（`VERSION`）
- 定制版本：`Workbench 1.1.0`
- 许可证：MIT（见 [LICENSE](LICENSE)）

## 定制功能

- **内置提示词库**：随安装包内置「水仙的AI提示词」5452 条数据，离线可用；提示词库列表分批渲染（每批 50 条）+ 搜索索引 + 行组件 memo，避免展开卡顿。
- **启动性能优化**：内置本地提示词库走内存缓存，不写 IndexedDB、不占用启动刷新队列；远程提示词源首次调度延后 20 秒，并设置 15 秒超时；远程源并发刷新。
- **默认图片参数**：偏好设置支持默认比例、分辨率、质量的默认值，新建节点与创作页自动生效；新节点创建时按默认比例计算并居中节点尺寸。
- **提示词预览修复**：预览弹窗图片使用 `object-contain`，完整显示不裁切。
- **存储文件夹迁移**：更改本地存储文件夹时自动复制原数据，原文件夹保留作为备份；目标文件夹已有内容时自动备份到同级目录；重启后保持新目录配置。
- **画布节点结果折叠**：参考小云雀设计，节点带结果计数徽标，点击在节点右侧展开「结果 · N」面板，支持切换当前结果、预览、下载；仅当同一节点存在 **2 个及以上** 图片/视频结果时显示徽标；同一节点再次生成时历史结果累加而不是覆盖，旧节点只有主资源时也能兼容。
- **结果面板增强**：图片、视频、文本节点统一结果折叠入口；徽标为纯色扁平圆钮 + 柔和投影，无内高光、无彩色光圈。

## 仓库结构

- `apps/`、`packages/`、`plugins/`、`scripts/` 等：上游 `infinite-canvas` 1.1.0 源码（含上述定制改动）
- `packaging/`：Workbench Windows 安装包配置（electron-builder、图标、更新服务器脚本）
- `README.upstream.md`：上游原始 README
- `CHANGELOG.md`：上游变更日志
- `CUSTOMIZATIONS.md`：定制改动明细

## 构建

环境要求：Node.js >= 22、pnpm 12。

```bash
pnpm install --frozen-lockfile
pnpm build:cli
```

构建产物位于 `apps/cli/dist/`（`index.js` 与 `ui/`）。Windows 安装包需要 Electron 运行时与 `packaging/` 下的配置，使用 electron-builder 的 `--prepackaged` 模式生成 NSIS 安装程序。具体见 [packaging/README.md](packaging/README.md)。

> 仓库不包含 `node_modules/`、`dist/`、`installer-output/`、`Workbench/` 等生成产物和本地用户数据。

## 致谢

上游项目：[basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)（MIT）。
内置提示词数据来源：[水仙的AI提示词](https://shuixai.me/)，数据内容版权归原作者所有，仅供学习与个人使用。
