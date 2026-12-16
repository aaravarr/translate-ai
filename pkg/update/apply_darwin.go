//go:build darwin

package update

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
)

func findAppBundle(exe string) string {
	dir := filepath.Dir(exe)
	for i := 0; i < 6; i++ {
		if strings.HasSuffix(dir, ".app") {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return ""
}

func applyDownloaded(archive, tempDir string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		exe = resolved
	}
	appPath := findAppBundle(exe)
	if appPath == "" {
		return errors.New("当前不在 .app 应用包内运行，无法自动更新")
	}

	extractDir := filepath.Join(tempDir, "extract")
	if err := os.MkdirAll(extractDir, 0755); err != nil {
		return err
	}
	if out, err := exec.Command("/usr/bin/ditto", "-x", "-k", archive, extractDir).CombinedOutput(); err != nil {
		return fmt.Errorf("解压更新包失败: %v: %s", err, strings.TrimSpace(string(out)))
	}

	entries, err := os.ReadDir(extractDir)
	if err != nil {
		return err
	}
	newApp := ""
	for _, e := range entries {
		if e.IsDir() && strings.HasSuffix(e.Name(), ".app") {
			newApp = filepath.Join(extractDir, e.Name())
			break
		}
	}
	if newApp == "" {
		return errors.New("更新包中没有找到 .app 应用")
	}

	script := fmt.Sprintf(`#!/bin/sh
while kill -0 %d 2>/dev/null; do sleep 0.2; done
rm -rf %s
mv %s %s
open %s
rm -rf %s
`, os.Getpid(), shellQuote(appPath), shellQuote(newApp), shellQuote(appPath), shellQuote(appPath), shellQuote(tempDir))

	helper := filepath.Join(tempDir, "apply.sh")
	if err := os.WriteFile(helper, []byte(script), 0755); err != nil {
		return err
	}
	cmd := exec.Command("/bin/sh", helper)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	return cmd.Start()
}
