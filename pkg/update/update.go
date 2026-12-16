package update

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/aaravarr/translate-ai/pkg/version"
)

// DesktopMode 为 true 时表示运行在桌面应用（支持一键更新），由 run_desktop.go 设置
var DesktopMode bool

type ReleaseAsset struct {
	Name               string `json:"name"`
	BrowserDownloadURL string `json:"browser_download_url"`
	Size               int64  `json:"size"`
}

type release struct {
	TagName     string         `json:"tag_name"`
	Name        string         `json:"name"`
	Body        string         `json:"body"`
	HTMLURL     string         `json:"html_url"`
	PublishedAt string         `json:"published_at"`
	Assets      []ReleaseAsset `json:"assets"`
}

type CheckResult struct {
	CurrentVersion string `json:"current_version"`
	LatestVersion  string `json:"latest_version"`
	HasUpdate      bool   `json:"has_update"`
	AssetName      string `json:"asset_name,omitempty"`
	ReleaseURL     string `json:"release_url,omitempty"`
	PublishedAt    string `json:"published_at,omitempty"`
	Notes          string `json:"notes,omitempty"`
}

func updateRepo() string {
	if v := strings.TrimSpace(os.Getenv("UPDATE_REPO")); v != "" {
		return v
	}
	return "aaravarr/translate-ai"
}

func apiBase() string {
	if v := strings.TrimSpace(os.Getenv("UPDATE_API_BASE")); v != "" {
		return strings.TrimRight(v, "/")
	}
	return "https://api.github.com"
}

func assetName() string {
	switch runtime.GOOS {
	case "darwin":
		return fmt.Sprintf("Translate-AI-darwin-%s.zip", runtime.GOARCH)
	case "windows":
		return fmt.Sprintf("Translate-AI-windows-%s.exe", runtime.GOARCH)
	default:
		return fmt.Sprintf("Translate-AI-linux-%s", runtime.GOARCH)
	}
}

func githubToken() string {
	for _, key := range []string{"GITHUB_TOKEN", "GH_TOKEN"} {
		if v := strings.TrimSpace(os.Getenv(key)); v != "" {
			return v
		}
	}
	paths := []string{"gh", "/opt/homebrew/bin/gh", "/usr/local/bin/gh"}
	for _, p := range paths {
		out, err := exec.Command(p, "auth", "token").Output()
		if err == nil {
			if token := strings.TrimSpace(string(out)); token != "" {
				return token
			}
		}
	}
	return ""
}

func doRequest(ctx context.Context, method, url string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, method, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "translate-ai-updater")
	if token := githubToken(); token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	client := &http.Client{Timeout: 30 * time.Second}
	return client.Do(req)
}

func fetchLatest(ctx context.Context) (*release, error) {
	url := fmt.Sprintf("%s/repos/%s/releases/latest", apiBase(), updateRepo())
	resp, err := doRequest(ctx, http.MethodGet, url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 300))
		if resp.StatusCode == http.StatusNotFound {
			return nil, errors.New("没有找到发布版本（404）；私有仓库需要本机已登录 gh 或设置 GITHUB_TOKEN")
		}
		return nil, fmt.Errorf("HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var r release
	if err := json.NewDecoder(resp.Body).Decode(&r); err != nil {
		return nil, fmt.Errorf("解析发布信息失败: %v", err)
	}
	if r.TagName == "" {
		return nil, errors.New("发布信息缺少版本号")
	}
	return &r, nil
}

func normalizeVersion(v string) []int {
	v = strings.TrimPrefix(strings.TrimSpace(v), "v")
	v = strings.TrimPrefix(v, "V")
	if idx := strings.IndexAny(v, "-+"); idx >= 0 {
		v = v[:idx]
	}
	parts := strings.Split(v, ".")
	nums := make([]int, 0, 3)
	for _, p := range parts {
		n, _ := strconv.Atoi(p)
		nums = append(nums, n)
	}
	for len(nums) < 3 {
		nums = append(nums, 0)
	}
	return nums
}

func isNewer(latest, current string) bool {
	if current == "" || current == "dev" {
		return latest != current
	}
	l := normalizeVersion(latest)
	c := normalizeVersion(current)
	for i := 0; i < 3; i++ {
		if l[i] > c[i] {
			return true
		}
		if l[i] < c[i] {
			return false
		}
	}
	return false
}

func Check(ctx context.Context) (CheckResult, error) {
	r, err := fetchLatest(ctx)
	if err != nil {
		return CheckResult{}, err
	}

	result := CheckResult{
		CurrentVersion: version.Version,
		LatestVersion:  r.TagName,
		HasUpdate:      isNewer(r.TagName, version.Version),
		ReleaseURL:     r.HTMLURL,
		PublishedAt:    r.PublishedAt,
		Notes:          r.Body,
	}
	if !result.HasUpdate {
		return result, nil
	}

	want := assetName()
	result.AssetName = want
	for _, a := range r.Assets {
		if a.Name == want {
			return result, nil
		}
	}
	return result, fmt.Errorf("最新版本 %s 没有适用于当前平台 (%s/%s) 的安装包 %s", r.TagName, runtime.GOOS, runtime.GOARCH, want)
}

func findAsset(r *release, name string) (*ReleaseAsset, error) {
	for i := range r.Assets {
		if r.Assets[i].Name == name {
			return &r.Assets[i], nil
		}
	}
	return nil, fmt.Errorf("发布包中没有找到 %s", name)
}

func downloadFile(ctx context.Context, a *ReleaseAsset, dest string) error {
	resp, err := doRequest(ctx, http.MethodGet, a.BrowserDownloadURL)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 300))
		return fmt.Errorf("下载安装包失败: HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	f, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer f.Close()
	if _, err := io.Copy(f, resp.Body); err != nil {
		return err
	}
	return f.Sync()
}

// Apply 下载当前平台的最新安装包并替换，调用成功后应用会自动退出并重启
func Apply(ctx context.Context) error {
	if !DesktopMode {
		return errors.New("仅桌面应用支持一键更新")
	}

	r, err := fetchLatest(ctx)
	if err != nil {
		return err
	}
	if !isNewer(r.TagName, version.Version) {
		return fmt.Errorf("当前已是最新版本 %s", version.Version)
	}

	asset, err := findAsset(r, assetName())
	if err != nil {
		return err
	}

	tempDir, err := os.MkdirTemp("", "translate-ai-update-*")
	if err != nil {
		return err
	}
	downloadPath := filepath.Join(tempDir, filepath.Base(asset.Name))
	if err := downloadFile(ctx, asset, downloadPath); err != nil {
		os.RemoveAll(tempDir)
		return err
	}

	return applyDownloaded(downloadPath, tempDir)
}

func shellQuote(s string) string {
	return "'" + strings.ReplaceAll(s, "'", "'\\''") + "'"
}
