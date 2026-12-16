#!/usr/bin/env bash
# 构建跨平台桌面应用（系统 WebView，无浏览器/终端窗口）
# macOS 产物：dist/Translate AI.app
# Windows 产物：dist/Translate AI.exe（需在 Windows 上构建，启用 CGO + MinGW，依赖系统 WebView2）
# Linux 产物：dist/translate-ai（需安装 webkit2gtk 开发包）
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
OUT_DIR="$ROOT/dist"
mkdir -p "$OUT_DIR"
export GOTOOLCHAIN="${GOTOOLCHAIN:-go1.23.6}"
VERSION="${VERSION:-dev}"
VERSION_LDFLAG="-X github.com/aaravarr/translate-ai/pkg/version.Version=${VERSION}"

UNAME="$(uname -s)"
case "$UNAME" in
  Darwin)
    APP="$OUT_DIR/Translate AI.app"
    rm -rf "$APP"
    mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
    CGO_ENABLED=1 go build -tags desktop -trimpath -ldflags "-s -w $VERSION_LDFLAG" -o "$APP/Contents/MacOS/Translate AI" .
    cp "$ROOT/desktop/Info.plist" "$APP/Contents/Info.plist"

    ICONSET="$(mktemp -d)/icon.iconset"
    mkdir -p "$ICONSET"
    for size in 16 32 128 256 512; do
      sips -z $size $size "$ROOT/web/logo.png" --out "$ICONSET/icon_${size}x${size}.png" >/dev/null
      double=$((size * 2))
      sips -z $double $double "$ROOT/web/logo.png" --out "$ICONSET/icon_${size}x${size}@2x.png" >/dev/null
    done
    iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/icon.icns"
    rm -rf "$(dirname "$ICONSET")"
    echo "==> 完成: $APP"
    ;;
  MINGW* | MSYS* | CYGWIN*)
    CGO_ENABLED=1 go build -tags desktop -trimpath -ldflags "-H windowsgui -s -w $VERSION_LDFLAG" -o "$OUT_DIR/Translate AI.exe" .
    echo "==> 完成: $OUT_DIR/Translate AI.exe"
    ;;
  Linux)
    CGO_ENABLED=1 go build -tags desktop -trimpath -ldflags "-s -w $VERSION_LDFLAG" -o "$OUT_DIR/translate-ai" .
    echo "==> 完成: $OUT_DIR/translate-ai"
    ;;
  *)
    echo "不支持的平台: $UNAME" >&2
    exit 1
    ;;
esac
