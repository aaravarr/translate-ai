//go:build !desktop

package main

import (
	"log"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

func run(addr string) {
	h := createServer(addr)

	url := "http://localhost" + addr
	if !strings.HasPrefix(addr, ":") {
		url = "http://" + addr
	}
	log.Printf("Translate AI 已启动: %s", url)
	if os.Getenv("ENV_NO_BROWSER") == "" {
		go func() {
			time.Sleep(500 * time.Millisecond)
			openBrowser(url)
		}()
	}

	h.Spin()
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("cmd", "/c", "start", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Start(); err != nil {
		log.Printf("打开浏览器失败，请手动访问 %s: %v", url, err)
	}
}
