package dao

import (
	"fmt"
	"github.com/aaravarr/translate-ai/pkg/parser"
	"github.com/patrickmn/go-cache"
)

type TranslateDao struct {
	cache *cache.Cache
}

func NewTranslateDao(c *cache.Cache) *TranslateDao {
	return &TranslateDao{cache: c}
}

func (d *TranslateDao) SaveChapter(translateID string, chapterIdx int, chapter *parser.Chapter, translated string) {
	d.cache.SetDefault(translatedKey(translateID, chapterIdx), &TranslatedChapter{
		Chapter:        chapter,
		TranslatedText: translated,
	})

	return
}

func (d *TranslateDao) GetChapter(translateID string, chapterIdx int) *TranslatedChapter {
	return getCache[*TranslatedChapter](d.cache, translatedKey(translateID, chapterIdx))
}

func (d *TranslateDao) SaveTranslate(translateID string, chapterCount int) {
	d.cache.SetDefault(translateID, chapterCount)
}

func (d *TranslateDao) GetTranslate(translateID string) int {
	return getCache[int](d.cache, translateID)
}

type TranslatedChapter struct {
	*parser.Chapter
	TranslatedText string
}

func translatedKey(translateID string, chapterIdx int) string {
	return fmt.Sprintf("%s:%d", translateID, chapterIdx)
}

func getCache[T any](c *cache.Cache, key string) T {
	value, ok := c.Get(key)
	if !ok {
		var zero T
		return zero
	}

	if result, ok := value.(T); ok {
		return result
	}

	var zero T
	return zero
}
