package config

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

type Config struct {
	SecretKey string
	OpenAI    OpenAIConfig
}

type OpenAIConfig struct {
	APIKey  string
	BaseURL string
	Model   string
}

type fileConfig struct {
	BaseURL string `json:"base_url"`
	APIKey  string `json:"api_key"`
}

var (
	mu      sync.RWMutex
	current *Config
	cfgPath string
)

func init() {
	current = loadInitial()
}

func configFilePath() string {
	dir, err := os.UserConfigDir()
	if err != nil || dir == "" {
		dir = "."
	}
	return filepath.Join(dir, "translate-ai", "config.json")
}

func loadInitial() *Config {
	cfg := &Config{
		SecretKey: "xM8v9n3xBQ&OY!Dc",
		OpenAI: OpenAIConfig{
			APIKey:  getEnvOrDefault("OPENAI_API_KEY", "sk-8HCEPYB2C20jJHL9F6072e9fA0Eb43B99b6434970522D8C1"),
			BaseURL: getEnvOrDefault("OPENAI_BASE_URL", "https://api.gpt.ge/v1"),
			Model:   getEnvOrDefault("OPENAI_MODEL", "gpt-4o-mini"),
		},
	}

	cfgPath = configFilePath()
	if data, err := os.ReadFile(cfgPath); err == nil {
		var saved fileConfig
		if json.Unmarshal(data, &saved) == nil {
			if v := strings.TrimSpace(saved.BaseURL); v != "" {
				cfg.OpenAI.BaseURL = strings.TrimRight(v, "/")
			}
			if v := strings.TrimSpace(saved.APIKey); v != "" {
				cfg.OpenAI.APIKey = v
			}
		}
	}
	return cfg
}

// Load 返回当前配置快照；运行期通过 UpdateOpenAI 修改后会立即生效。
func Load() *Config {
	mu.RLock()
	defer mu.RUnlock()
	cfg := *current
	return &cfg
}

// UpdateOpenAI 保存 BaseURL 和 API Key；apiKey 为空表示保留原值。
func UpdateOpenAI(baseURL, apiKey string) error {
	baseURL = strings.TrimRight(strings.TrimSpace(baseURL), "/")
	apiKey = strings.TrimSpace(apiKey)
	if baseURL == "" {
		return errors.New("Base URL 不能为空")
	}
	if !strings.HasPrefix(baseURL, "http://") && !strings.HasPrefix(baseURL, "https://") {
		return errors.New("Base URL 必须以 http:// 或 https:// 开头")
	}

	mu.Lock()
	defer mu.Unlock()

	next := *current
	next.OpenAI.BaseURL = baseURL
	if apiKey != "" {
		next.OpenAI.APIKey = apiKey
	}

	dir := filepath.Dir(cfgPath)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(fileConfig{
		BaseURL: next.OpenAI.BaseURL,
		APIKey:  next.OpenAI.APIKey,
	}, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(cfgPath, data, 0600); err != nil {
		return err
	}

	current = &next
	return nil
}

func getEnvOrDefault(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
