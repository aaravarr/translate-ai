package main

import (
	"context"
	"io/fs"
	"log"
	"mime"
	"os"
	"path"
	"strings"

	"github.com/aaravarr/translate-ai/router"
	"github.com/cloudwego/hertz/pkg/app"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/hertz-contrib/cors"
)

func main() {
	addr := getenv("ENV_ADDR", ":12344")
	run(addr)
}

func createServer(addr string) *server.Hertz {
	h := server.Default(
		server.WithHostPorts(addr),
	)

	h.Use(cors.Default())

	router.RegisterRouter(h)

	distFS, err := fs.Sub(webDist, "web")
	if err != nil {
		log.Fatal(err)
	}
	h.NoRoute(func(ctx context.Context, c *app.RequestContext) {
		serveFrontend(distFS, c)
	})
	return h
}

func serveFrontend(distFS fs.FS, c *app.RequestContext) {
	name := strings.TrimPrefix(string(c.Request.URI().Path()), "/")
	if name == "" {
		name = "index.html"
	}
	data, err := fs.ReadFile(distFS, name)
	if err != nil {
		// 静态资源不存在时返回 404，其余路径回退到 SPA 入口
		if strings.Contains(path.Base(name), ".") {
			c.Status(404)
			return
		}
		data, err = fs.ReadFile(distFS, "index.html")
		if err != nil {
			c.Status(404)
			return
		}
		name = "index.html"
	}
	contentType := mime.TypeByExtension(path.Ext(name))
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	c.Data(200, contentType, data)
}

func getenv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
