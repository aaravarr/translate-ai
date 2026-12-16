package handler

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/aaravarr/translate-ai/dto"
	"github.com/aaravarr/translate-ai/pkg/document"
	"github.com/aaravarr/translate-ai/pkg/picker"
	"github.com/aaravarr/translate-ai/pkg/update"
	"github.com/cloudwego/hertz/pkg/app"
)

// SaveTranslatedDoc 在桌面应用中使用系统原生保存面板选择路径并直接写入 docx 文件
func (h *TranslateHandler) SaveTranslatedDoc(ctx context.Context, c *app.RequestContext) {
	if !update.DesktopMode {
		c.JSON(http.StatusBadRequest, dto.Errorf("仅桌面应用支持原生保存"))
		return
	}
	var req DownloadTranslatedReq
	if err := c.BindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("请求参数错误: %s", err.Error()))
		return
	}

	chapters, err := h.svc.GetTranslatedChapters(req.TranslateID)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("获取翻译结果错误: %s", err.Error()))
		return
	}
	docx, err := document.SaveDocx(chapters)
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("生成docx文件失败: %s", err.Error()))
		return
	}

	savePath, canceled, err := picker.SaveFile(ctx, "Save translated document", "translated.docx")
	if err != nil {
		c.JSON(http.StatusBadRequest, dto.Errorf("打开保存对话框失败: %s", err.Error()))
		return
	}
	if canceled {
		c.JSON(http.StatusOK, map[string]any{
			"code":    0,
			"message": "cancelled",
			"body":    nil,
		})
		return
	}
	if !strings.EqualFold(filepath.Ext(savePath), ".docx") {
		savePath += ".docx"
	}
	if err := os.WriteFile(savePath, docx.Bytes(), 0644); err != nil {
		if errors.Is(err, os.ErrPermission) {
			c.JSON(http.StatusBadRequest, dto.Errorf("没有写入权限: %s", savePath))
			return
		}
		c.JSON(http.StatusBadRequest, dto.Errorf("保存文件失败: %s", err.Error()))
		return
	}
	c.JSON(http.StatusOK, dto.Success(map[string]any{"path": savePath}))
}
