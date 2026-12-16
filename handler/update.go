package handler

import (
	"context"
	"net/http"
	"os"
	"time"

	"github.com/aaravarr/translate-ai/dto"
	"github.com/aaravarr/translate-ai/pkg/update"
	"github.com/aaravarr/translate-ai/pkg/version"
	"github.com/cloudwego/hertz/pkg/app"
)

func VersionInfo(ctx context.Context, c *app.RequestContext) {
	c.JSON(http.StatusOK, dto.Success(map[string]any{
		"version": version.Version,
		"desktop": update.DesktopMode,
	}))
}

func CheckUpdate(ctx context.Context, c *app.RequestContext) {
	result, err := update.Check(ctx)
	if err != nil {
		if result.LatestVersion != "" {
			c.JSON(http.StatusBadGateway, map[string]any{
				"code":    -1,
				"message": err.Error(),
				"body":    result,
			})
			return
		}
		c.JSON(http.StatusBadGateway, dto.Errorf("检查更新失败: %s", err.Error()))
		return
	}
	c.JSON(http.StatusOK, dto.Success(result))
}

func ApplyUpdate(ctx context.Context, c *app.RequestContext) {
	if err := update.Apply(ctx); err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("更新失败: %s", err.Error()))
		return
	}
	c.JSON(http.StatusOK, dto.Success(map[string]any{"restarting": true}))
	go func() {
		time.Sleep(800 * time.Millisecond)
		os.Exit(0)
	}()
}
