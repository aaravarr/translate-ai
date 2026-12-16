package main

import "embed"

// webDist 内嵌前端静态页面（web 目录下的 HTML/CSS/JS/图片），编译后的单个二进制可直接提供页面与静态资源。
//
//go:embed all:web
var webDist embed.FS
