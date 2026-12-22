# Windows 安装包构建说明

本目录包含 Workbench Windows 桌面打包配置：

- `package.json`：打包工程清单（版本 1.1.0，productName `Workbench`）
- `electron-builder.json`：NSIS 配置、appId、图标、输出文件名 `Workbench-Setup-1.1.0.exe`
- `build-resources/`：应用图标
- `update-server.mjs`：本地更新源静态服务器（端口 18080）

## 前置

1. 先在仓库根目录安装依赖并构建 CLI/UI：

```bash
pnpm install --frozen-lockfile
pnpm build:cli
```

2. 准备 Electron 45.2.1 x64 运行时（例如从官方 electron 包解压），目录结构为 `Workbench/resources/app/`。将 `apps/cli/dist` 放入 `Workbench/resources/app/cli/dist`，将 `packaging/app/main.mjs`、`packaging/app/package.json` 放入 `Workbench/resources/app/`，并安装 `electron-updater` 依赖到 `Workbench/resources/app/node_modules/`。

3. 在本目录安装打包依赖：

```bash
npm install
```

## 打包

```bash
npx electron-builder --win nsis --x64 --prepackaged ../Workbench --config electron-builder.json --publish never
```

生成文件位于 `installer-output/`。

> 仓库不包含 Electron 二进制、`node_modules` 与已生成的安装包。
