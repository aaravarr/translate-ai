package translate

import (
	"context"
	"fmt"
	"github.com/aaravarr/translate-ai/config"
	"github.com/cloudwego/eino-ext/components/model/openai"
	"github.com/cloudwego/eino/schema"
	"github.com/pkg/errors"
	"time"
)

func Translate(ctx context.Context, prompt, document, modelKey string) (*schema.StreamReader[*schema.Message], error) {
	conf := config.Load()
	if modelKey == "" {
		modelKey = conf.OpenAI.Model
	}
	model, err := openai.NewChatModel(ctx, &openai.ChatModelConfig{
		APIKey:  conf.OpenAI.APIKey,
		BaseURL: conf.OpenAI.BaseURL,
		Model:   modelKey,
		Timeout: 10 * time.Minute,
	})
	if err != nil {
		return nil, errors.Wrap(err, "调用大模型失败")
	}

	reader, err := model.Stream(ctx, []*schema.Message{
		schema.UserMessage(fmt.Sprintf("%s\n\n%s", prompt, document)),
	})
	if err != nil {
		return nil, errors.Wrap(err, "调用大模型失败")
	}

	return reader, nil
}
