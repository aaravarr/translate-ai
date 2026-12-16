//go:build darwin

package picker

import (
	"context"
	"errors"
	"os/exec"
	"strings"
	"time"
)

// PickFile 打开 macOS 原生文件选择面板，返回文件绝对路径；取消时 canceled 为 true。
func PickFile(ctx context.Context, prompt string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	script := `set chosenFile to choose file with prompt "` + strings.ReplaceAll(prompt, `"`, `\"`) + `"
return POSIX path of chosenFile`
	cmd := exec.CommandContext(ctx, "osascript", "-e", script)
	out, err := cmd.CombinedOutput()
	if err != nil {
		msg := string(out)
		if strings.Contains(msg, "-128") || strings.Contains(msg, "User canceled") || strings.Contains(msg, "用户已取消") {
			return "", true, nil
		}
		return "", false, errors.New(strings.TrimSpace(msg))
	}
	p := strings.TrimSpace(string(out))
	if p == "" {
		return "", true, nil
	}
	return p, false, nil
}

// SaveFile 打开 macOS 原生保存面板，返回用户选择的保存路径；取消时 canceled 为 true。
func SaveFile(ctx context.Context, prompt, defaultName string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	script := `set chosenFile to choose file name with prompt "` + strings.ReplaceAll(prompt, `"`, `\"`) + `" default name "` + strings.ReplaceAll(defaultName, `"`, `\"`) + `"
return POSIX path of chosenFile`
	cmd := exec.CommandContext(ctx, "osascript", "-e", script)
	out, err := cmd.CombinedOutput()
	if err != nil {
		msg := string(out)
		if strings.Contains(msg, "-128") || strings.Contains(msg, "User canceled") || strings.Contains(msg, "用户已取消") {
			return "", true, nil
		}
		return "", false, errors.New(strings.TrimSpace(msg))
	}
	p := strings.TrimSpace(string(out))
	if p == "" {
		return "", true, nil
	}
	return p, false, nil
}
