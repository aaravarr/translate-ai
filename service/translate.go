package service

import (
	"context"
	"errors"
	"github.com/aaravarr/translate-ai/dao"
	"github.com/aaravarr/translate-ai/pkg/parser"
	"github.com/aaravarr/translate-ai/pkg/translate"
	"github.com/google/uuid"
	"io"
	"strconv"
	"strings"
	"sync"
)

type TranslateService struct {
	translateDao *dao.TranslateDao
}

func NewTranslateService(translateDao *dao.TranslateDao) *TranslateService {
	return &TranslateService{translateDao: translateDao}
}

func (svc *TranslateService) Translate(ctx context.Context, prompt, modelKey string, chapters []parser.Chapter, resultChan chan map[string]any) {
	translateID := uuid.NewString()

	resultChan <- map[string]any{
		"type": "translate_id",
		"data": translateID,
	}

	svc.translateDao.SaveTranslate(translateID, len(chapters))

	result := make(chan map[string]string, len(chapters))
	defer close(result)

	var wg sync.WaitGroup

	for index, chapter := range chapters {
		i, cha := index, chapter

		wg.Add(1)

		go func() {
			defer wg.Done()

			svc.translateDao.SaveChapter(translateID, i, &cha, "翻译失败或未完成")

			svc.translatedChapter(ctx, prompt, modelKey, translateID, i, &cha, resultChan)
		}()
	}

	wg.Wait()
}

func (svc *TranslateService) GetTranslatedChapters(translateID string) ([]parser.Chapter, error) {
	chapterCount := svc.translateDao.GetTranslate(translateID)

	result := make([]parser.Chapter, chapterCount)

	for idx := range chapterCount {
		translateChapter := svc.translateDao.GetChapter(translateID, idx)

		if translateChapter == nil {
			return nil, errors.New("翻译结果不完整或已过期")
		}

		result[idx].Number = translateChapter.Number
		result[idx].Text = translateChapter.TranslatedText
		result[idx].Title = translateChapter.Title
	}

	return result, nil
}

func (svc *TranslateService) ReTranslatedChapter(ctx context.Context, prompt, modelKey string, translateID string, chapterIdx int, resultChan chan map[string]any) {
	translateChapter := svc.translateDao.GetChapter(translateID, chapterIdx)

	if translateChapter == nil {
		resultChan <- map[string]any{
			"index": strconv.Itoa(chapterIdx),
			"type":  "error",
			"data":  "翻译记录已过期",
		}

		return
	}

	svc.translatedChapter(ctx, prompt, modelKey, translateID, chapterIdx, translateChapter.Chapter, resultChan)
}

func (svc *TranslateService) translatedChapter(ctx context.Context, prompt, modelKey string, translateID string, chapterIdx int, chapter *parser.Chapter, resultChan chan map[string]any) {
	translateReader, err := translate.Translate(ctx, prompt, chapter.Text, modelKey)
	if err != nil {
		resultChan <- map[string]any{
			"index": strconv.Itoa(chapterIdx),
			"type":  "error",
			"data":  err.Error(),
		}

		return
	}

	var translatedBuilder strings.Builder

	for {
		chunk, err := translateReader.Recv()
		if errors.Is(err, io.EOF) {
			resultChan <- map[string]any{
				"index": chapterIdx,
				"type":  "done",
			}

			break
		}

		if err != nil {
			resultChan <- map[string]any{
				"index": chapterIdx,
				"type":  "error",
				"data":  err.Error(),
			}

			break
		}

		resultChan <- map[string]any{
			"index": chapterIdx,
			"type":  "chunk",
			"data":  chunk.Content,
		}

		translatedBuilder.WriteString(chunk.Content)
	}

	svc.translateDao.SaveChapter(translateID, chapterIdx, chapter, translatedBuilder.String())
}
