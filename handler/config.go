package handler

import (
	"context"
	"net/http"

	"github.com/aaravarr/translate-ai/config"
	"github.com/aaravarr/translate-ai/dto"
	"github.com/cloudwego/hertz/pkg/app"
)

func GetConfig(ctx context.Context, c *app.RequestContext) {
	c.JSON(http.StatusOK, dto.Success(configPayload()))
}

func UpdateConfig(ctx context.Context, c *app.RequestContext) {
	var req struct {
		BaseURL string `json:"base_url"`
		APIKey  string `json:"api_key"`
	}
	if err := c.BindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("请求参数错误: %s", err.Error()))
		return
	}
	if err := config.UpdateOpenAI(req.BaseURL, req.APIKey); err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("%s", err.Error()))
		return
	}
	c.JSON(http.StatusOK, dto.Success(configPayload()))
}

func configPayload() map[string]any {
	cfg := config.Load()
	return map[string]any{
		"base_url":       cfg.OpenAI.BaseURL,
		"has_api_key":    cfg.OpenAI.APIKey != "",
		"api_key_masked": maskAPIKey(cfg.OpenAI.APIKey),
		"default_model":  cfg.OpenAI.Model,
	}
}

func maskAPIKey(key string) string {
	if key == "" {
		return ""
	}
	if len(key) <= 10 {
		return "****"
	}
	return key[:6] + "****" + key[len(key)-4:]
}
