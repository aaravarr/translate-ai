package router

import (
	"github.com/aaravarr/translate-ai/dao"
	"github.com/aaravarr/translate-ai/handler"
	"github.com/aaravarr/translate-ai/service"
	"github.com/cloudwego/hertz/pkg/app/server"
	"github.com/patrickmn/go-cache"
	"time"
)

func RegisterRouter(r *server.Hertz) {
	r.GET("/api/version", handler.VersionInfo)
	r.GET("/api/update/check", handler.CheckUpdate)
	r.POST("/api/update/apply", handler.ApplyUpdate)

	r.GET("/api/config", handler.GetConfig)
	r.POST("/api/config", handler.UpdateConfig)

	translate := r.Group("/api/translate")
	translate.GET("/models", handlers.ListModels)
	translate.POST("", handlers.Translate)
	translate.POST("/download", handlers.DownloadTranslatedDoc)
	translate.POST("/save", handlers.SaveTranslatedDoc)
	translate.POST("/retry", handlers.ReTranslateChapter)
	translate.POST("/parse_names", handler.ParseNames)
	translate.POST("/pick_names", handler.PickNames)
}

var handlers = struct {
	*handler.TranslateHandler
}{
	TranslateHandler: handler.NewTranslateHandler(services.TranslateService),
}

var services = struct {
	*service.TranslateService
}{
	TranslateService: service.NewTranslateService(daos.TranslateDao),
}

var daos = struct {
	*dao.TranslateDao
}{
	TranslateDao: dao.NewTranslateDao(caches.defaultCache),
}

var caches = struct {
	defaultCache *cache.Cache
}{
	defaultCache: cache.New(time.Hour, 2*time.Hour),
}
