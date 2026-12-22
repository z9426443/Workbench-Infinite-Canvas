import { createServer } from "node:http";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, extname } from "node:path";

const PORT = 18080;
const UPDATES_DIR = join(import.meta.dirname, "installer-output");
const MIME = {
    ".yml": "text/yaml",
    ".yaml": "text/yaml",
    ".exe": "application/octet-stream",
    ".blockmap": "application/octet-stream",
    ".json": "application/json",
    ".zip": "application/zip",
};

const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let filePath;

    if (url.pathname === "/" || url.pathname === "/updates" || url.pathname === "/updates/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        try {
            const files = await readdir(UPDATES_DIR);
            const items = files.filter(f => !f.startsWith(".")).map(f => `<li><a href="/updates/${f}">${f}</a></li>`).join("");
            res.end(`<html><body><h1>Workbench 更新服务器</h1><ul>${items}</ul></body></html>`);
        } catch {
            res.end("<html><body><h1>Workbench 更新服务器</h1><p>暂无更新文件</p></body></html>");
        }
        return;
    }

    if (url.pathname.startsWith("/updates/")) {
        filePath = join(UPDATES_DIR, url.pathname.slice("/updates/".length));
    } else {
        filePath = join(UPDATES_DIR, url.pathname.slice(1));
    }

    try {
        const info = await stat(filePath);
        if (!info.isFile()) throw new Error("not a file");
        const data = await readFile(filePath);
        const ext = extname(filePath).toLowerCase();
        res.writeHead(200, {
            "Content-Type": MIME[ext] || "application/octet-stream",
            "Content-Length": data.length,
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        });
        res.end(data);
    } catch {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
    }
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Workbench 更新服务器已启动: http://127.0.0.1:${PORT}`);
    console.log(`更新源目录: ${UPDATES_DIR}`);
    console.log(`electron-updater 连接地址: http://127.0.0.1:${PORT}/updates`);
});
