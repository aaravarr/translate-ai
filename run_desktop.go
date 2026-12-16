//go:build desktop

package main

import (
	"log"
	"net"
	"net/http"
	"os"
	"time"

	"github.com/aaravarr/translate-ai/pkg/update"
	webview "github.com/webview/webview_go"
)

func init() {
	update.DesktopMode = true
}

func run(addr string) {
	// 桌面模式默认使用随机本地端口，避免与命令行 web 模式端口冲突
	if os.Getenv("ENV_ADDR") == "" {
		ln, err := net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			log.Fatal(err)
		}
		addr = ln.Addr().String()
		ln.Close()
	}

	h := createServer(addr)
	go func() {
		if err := h.Run(); err != nil {
			log.Printf("server stopped: %v", err)
		}
	}()

	url := "http://" + addr
	if !waitForServer(url + "/") {
		log.Fatal("服务启动超时")
	}

	w := webview.New(false)
	installDesktopMenu()
	defer w.Destroy()
	w.SetTitle("Translate AI")
	w.SetSize(1200, 860, webview.HintNone)
	w.Navigate(url)
	w.Run()
}

func waitForServer(url string) bool {
	client := &http.Client{Timeout: 300 * time.Millisecond}
	for i := 0; i < 100; i++ {
		resp, err := client.Get(url)
		if err == nil {
			resp.Body.Close()
			return true
		}
		time.Sleep(50 * time.Millisecond)
	}
	return false
}
