package handler

import (
	"context"
	"fmt"
	"github.com/aaravarr/translate-ai/dto"
	"github.com/aaravarr/translate-ai/pkg/document"
	"github.com/aaravarr/translate-ai/pkg/translate"
	"github.com/aaravarr/translate-ai/service"
	"github.com/cloudwego/hertz/pkg/app"
	"github.com/hertz-contrib/sse"
	"net/http"
	"sync"
)

type TranslateHandler struct {
	svc *service.TranslateService
}

func NewTranslateHandler(svc *service.TranslateService) *TranslateHandler {
	return &TranslateHandler{svc: svc}
}

func (h *TranslateHandler) ListModels(ctx context.Context, c *app.RequestContext) {
	models, err := translate.ListModels(ctx)
	if err != nil {
		c.JSON(http.StatusBadGateway, dto.Errorf("获取模型列表失败: %v", err))
		return
	}
	c.JSON(http.StatusOK, dto.Success(map[string]any{
		"models":  models,
		"default": translate.DefaultModel(),
	}))
}

func (h *TranslateHandler) Translate(ctx context.Context, c *app.RequestContext) {
	c.SetStatusCode(http.StatusOK)
	s := sse.NewStream(c)

	var req TranslateReq
	if err := c.BindJSON(&req); err != nil {
		dto.SendEvent(s, "error", fmt.Sprintf("请求参数错误: %s", err.Error()))
		return
	}

	chapters, err := document.ReadText(req.Document)
	if err != nil {
		dto.SendEvent(s, "error", fmt.Sprintf("解析文档内容失败: %s", err.Error()))
		return
	}

	dto.SendEventJSON(s, "split", map[string]interface{}{
		"chapter_count": len(chapters),
	})

	var (
		resultChan = make(chan map[string]any, len(chapters))
		wg         sync.WaitGroup
	)

	wg.Add(2)

	go func() {
		defer wg.Done()

		h.svc.Translate(ctx, req.Prompt, req.Model, chapters, resultChan)
		close(resultChan)
	}()

	go func() {
		defer wg.Done()

		for chunk := range resultChan {
			switch chunk["type"] {
			case "translate_id":
				dto.SendEvent(s, "translate_id", chunk["data"].(string))
			default:
				dto.SendEventJSON(s, "chunk", chunk)
			}
		}
	}()

	wg.Wait()
}

func (h *TranslateHandler) DownloadTranslatedDoc(ctx context.Context, c *app.RequestContext) {
	var req DownloadTranslatedReq
	if err := c.BindJSON(&req); err != nil {
		c.JSON(http.StatusOK, dto.Error(err, "请求参数错误"))
		return
	}

	chapters, err := h.svc.GetTranslatedChapters(req.TranslateID)
	if err != nil {
		c.JSON(http.StatusOK, dto.Error(err, "获取翻译结果错误"))
		return
	}

	docx, err := document.SaveDocx(chapters)
	if err != nil {
		c.JSON(http.StatusOK, dto.Error(err, "生成docx文件失败"))
		return
	}

	c.Header("Content-Description", "File Transfer")
	c.Header("Content-Disposition", "attachment; filename=translated.docx")
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docx.Bytes())
}

func (h *TranslateHandler) ReTranslateChapter(ctx context.Context, c *app.RequestContext) {
	c.SetStatusCode(http.StatusOK)
	s := sse.NewStream(c)

	var req ReTranslateReq
	if err := c.BindJSON(&req); err != nil {
		dto.SendEvent(s, "error", fmt.Sprintf("请求参数错误: %s", err.Error()))
		return
	}

	var (
		resultChan = make(chan map[string]any)
		wg         sync.WaitGroup
	)

	wg.Add(2)

	go func() {
		defer wg.Done()

		h.svc.ReTranslatedChapter(ctx, req.Prompt, req.Model, req.TranslateID, req.ChapterIdx, resultChan)
		close(resultChan)
	}()

	go func() {
		defer wg.Done()

		for chunk := range resultChan {
			switch chunk["type"] {
			case "translate_id":
				dto.SendEvent(s, "translate_id", chunk["data"].(string))
			default:
				dto.SendEventJSON(s, "chunk", chunk)
			}
		}
	}()

	wg.Wait()
}

type TranslateReq struct {
	Model    string `json:"model"`
	Prompt   string `json:"prompt"`
	Document string `json:"document"`
}

type DownloadTranslatedReq struct {
	TranslateID string `json:"translate_id"`
}

type ReTranslateReq struct {
	Model       string `json:"model"`
	Prompt      string `json:"prompt"`
	TranslateID string `json:"translate_id"`
	ChapterIdx  int    `json:"chapter_idx"`
}
