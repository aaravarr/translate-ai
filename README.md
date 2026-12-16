# Translate AI (`translate-ai`)

长文档章节翻译工具：Go 后端 + 纯 HTML/CSS/JS 前端，页面与静态资源通过 `//go:embed` 打进单个二进制，同时支持 **浏览器模式** 和 **跨平台桌面应用**。

## 功能

- 粘贴文档内容，按章节拆分并流式（SSE）并发翻译
- 模型下拉选择（从 API 节点 `/v1/models` 动态获取，支持搜索与刷新）
- 单章重新生成（Regenerate）
- 名称映射表格上传（xlsx）
- 翻译结果导出 `translated.docx`
- 页面右上角 `API Settings` 可配置 Base URL 与 API Key，运行时生效并持久化
- 桌面应用模式使用系统 WebView，无需浏览器和终端窗口，UI 与 web 版完全一致

## 运行

### 浏览器模式

```bash
./build.sh          # 生成 translate-ai-mac（macOS arm64）
./translate-ai-mac  # 启动并自动打开 http://localhost:12344
```

环境变量：`ENV_ADDR`（默认 `:12344`）、`ENV_NO_BROWSER=1` 关闭自动打开浏览器。

### 桌面应用

```bash
./build-desktop.sh
```

- macOS：生成 `dist/Translate AI.app`，双击即可运行（本机构建无需签名）
- Windows：在 Windows 上构建（需要 CGO、MinGW，系统自带 WebView2），生成 `dist/Translate AI.exe`
- Linux：需要安装 `webkit2gtk` 开发包，生成 `dist/translate-ai`

## API 配置

优先级：配置文件 > 环境变量（`OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL`）> 内置默认值。

配置文件位置：`~/Library/Application Support/translate-ai/config.json`（macOS，权限 `0600`；其他系统为对应用户配置目录下的 `translate-ai/config.json`）。

## 主要接口

- `GET /api/config` / `POST /api/config`：读取/保存 API Base URL 与 API Key
- `GET /api/translate/models`：获取可用模型列表
- `POST /api/translate`：流式翻译（SSE）
- `POST /api/translate/retry`：重译单章（SSE）
- `POST /api/translate/download`：导出 docx

## 发布与桌面自动更新

- 推送版本 tag（如 `v1.0.1`）会触发 `.github/workflows/release.yml`，自动构建并发布到 GitHub Releases：
  - `Translate-AI-darwin-arm64.zip` / `Translate-AI-darwin-amd64.zip`
  - `Translate-AI-windows-amd64.exe`
  - `Translate-AI-linux-amd64`
- 桌面版在 `API Settings` 弹窗底部有 **Application Updates**：点击 `Check for Updates` 检查最新版，有更新时点击 `Update to vX` 自动下载当前平台安装包、替换并重启。
- 私有仓库检查/下载更新时会自动读取 `GITHUB_TOKEN` / `GH_TOKEN` 环境变量或本机 `gh auth token`；仓库公开后无需任何认证。
- 构建脚本支持通过 `VERSION=v1.0.1` 注入版本号。
