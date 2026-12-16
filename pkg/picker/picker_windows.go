//go:build windows

package picker

import (
	"context"
	"os/exec"
	"strings"
	"syscall"
	"time"
)

// PickFile 打开 Windows 原生文件选择对话框（资源管理器风格），取消时 canceled 为 true。
func PickFile(ctx context.Context, prompt string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	ps := `Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = '` + strings.ReplaceAll(prompt, "'", "''") + `'
$dialog.Filter = 'Excel Workbook (*.xlsx)|*.xlsx|All files (*.*)|*.*'
$dialog.Multiselect = $false
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.FileName }`
	cmd := exec.CommandContext(ctx, "powershell", "-NoProfile", "-STA", "-Command", ps)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	out, err := cmd.Output()
	if err != nil {
		return "", false, err
	}
	p := strings.TrimSpace(string(out))
	if p == "" {
		return "", true, nil
	}
	return p, false, nil
}

// SaveFile 打开 Windows 原生保存对话框，返回用户选择的保存路径；取消时 canceled 为 true。
func SaveFile(ctx context.Context, prompt, defaultName string) (path string, canceled bool, err error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	ps := `Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.SaveFileDialog
$dialog.Title = '` + strings.ReplaceAll(prompt, "'", "''") + `'
$dialog.Filter = 'Word Document (*.docx)|*.docx'
$dialog.FileName = '` + strings.ReplaceAll(defaultName, "'", "''") + `'
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dialog.FileName }`
	cmd := exec.CommandContext(ctx, "powershell", "-NoProfile", "-STA", "-Command", ps)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	out, err := cmd.Output()
	if err != nil {
		return "", false, err
	}
	p := strings.TrimSpace(string(out))
	if p == "" {
		return "", true, nil
	}
	return p, false, nil
}
