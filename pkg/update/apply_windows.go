//go:build windows

package update

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
)

func applyDownloaded(downloadPath, tempDir string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resolved
	}
	exe = strings.ReplaceAll(exe, "%", "%%")
	downloadPath = strings.ReplaceAll(downloadPath, "%", "%%")

	pid := os.Getpid()
	bat := fmt.Sprintf(`@echo off
:wait
tasklist /FI "PID eq %d" 2>nul | find "%d" >nul
if not errorlevel 1 (
  timeout /t 1 /nobreak >nul
  goto wait
)
del /f /q "%s.old" >nul 2>&1
move /y "%s" "%s.old" >nul 2>&1
move /y "%s" "%s" >nul 2>&1
start "" "%s"
exit
`, pid, pid, exe, exe, exe, downloadPath, exe, exe)

	helper := filepath.Join(tempDir, "apply.bat")
	if err := os.WriteFile(helper, []byte(bat), 0755); err != nil {
		return err
	}
	cmd := exec.Command("cmd", "/c", helper)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Start()
}
