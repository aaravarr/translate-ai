#!/usr/bin/env bash
# 构建单文件可执行程序：前端为纯 HTML/CSS/JS，直接内嵌进 Go 二进制，无需前端构建。
# 用法：./build.sh                             构建 macOS arm64
#       GOOS=windows GOARCH=amd64 ./build.sh   交叉编译 Windows exe
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

OUT="$ROOT/translate-ai-mac"
if [ "${GOOS:-}" = "windows" ]; then
  OUT="$ROOT/translate-ai.exe"
elif [ "${GOOS:-}" != "" ] && [ "${GOOS:-}" != "darwin" ]; then
  OUT="$ROOT/translate-ai-${GOOS}-${GOARCH:-amd64}"
fi

VERSION="${VERSION:-dev}"

echo "==> 构建 Go 二进制 ($OUT, version=$VERSION)"
GOTOOLCHAIN="${GOTOOLCHAIN:-go1.23.6}" CGO_ENABLED=0 GOOS="${GOOS:-darwin}" GOARCH="${GOARCH:-arm64}" \
  go build -trimpath -ldflags "-s -w -X github.com/aaravarr/translate-ai/pkg/version.Version=${VERSION}" -o "$OUT" .

echo "==> 完成: $OUT"
