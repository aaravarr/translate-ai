//go:build !darwin && !windows && !linux && !freebsd && !openbsd && !netbsd

package picker

import (
	"context"
	"errors"
)

func PickFile(ctx context.Context, prompt string) (string, bool, error) {
	return "", false, errors.New("当前平台不支持原生文件选择器")
}

func SaveFile(ctx context.Context, prompt, defaultName string) (string, bool, error) {
	return "", false, errors.New("当前平台不支持原生保存选择器")
}
