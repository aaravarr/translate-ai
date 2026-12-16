//go:build linux || freebsd || openbsd || netbsd

package picker

import (
	"context"
	"errors"
	"os/exec"
	"strings"
	"time"
)

// PickFile 在 Linux 桌面环境下调用原生文件选择器（优先 zenity，其次 kdialog）。
func PickFile(ctx context.Context, prompt string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	if bin, lookErr := exec.LookPath("zenity"); lookErr == nil {
		cmd := exec.CommandContext(ctx, bin, "--file-selection", "--title="+prompt, "--file-filter=*.xlsx")
		out, err := cmd.Output()
		if err != nil {
			if exitErr, ok := err.(*exec.ExitError); ok && exitErr.ExitCode() == 1 {
				return "", true, nil
			}
			return "", false, err
		}
		return strings.TrimSpace(string(out)), false, nil
	}
	if bin, lookErr := exec.LookPath("kdialog"); lookErr == nil {
		cmd := exec.CommandContext(ctx, bin, "--getopenfilename", ".", "*.xlsx", "--title", prompt)
		out, err := cmd.Output()
		if err != nil {
			if exitErr, ok := err.(*exec.ExitError); ok && exitErr.ExitCode() == 1 {
				return "", true, nil
			}
			return "", false, err
		}
		return strings.TrimSpace(string(out)), false, nil
	}
	return "", false, errors.New("未找到可用的文件选择器（请安装 zenity 或 kdialog）")
}

// SaveFile 在 Linux 桌面环境下调用原生保存选择器，返回用户选择的保存路径。
func SaveFile(ctx context.Context, prompt, defaultName string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	if bin, lookErr := exec.LookPath("zenity"); lookErr == nil {
		cmd := exec.CommandContext(ctx, bin, "--file-selection", "--save", "--title="+prompt, "--filename="+defaultName, "--file-filter=*.docx")
		out, err := cmd.Output()
		if err != nil {
			if exitErr, ok := err.(*exec.ExitError); ok && exitErr.ExitCode() == 1 {
				return "", true, nil
			}
			return "", false, err
		}
		return strings.TrimSpace(string(out)), false, nil
	}
	if bin, lookErr := exec.LookPath("kdialog"); lookErr == nil {
		cmd := exec.CommandContext(ctx, bin, "--getsavefilename", defaultName, "*.docx", "--title", prompt)
		out, err := cmd.Output()
		if err != nil {
			if exitErr, ok := err.(*exec.ExitError); ok && exitErr.ExitCode() == 1 {
				return "", true, nil
			}
			return "", false, err
		}
		return strings.TrimSpace(string(out)), false, nil
	}
	return "", false, errors.New("未找到可用的保存选择器（请安装 zenity 或 kdialog）")
}
