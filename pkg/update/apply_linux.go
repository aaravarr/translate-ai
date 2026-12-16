//go:build linux || freebsd || openbsd || netbsd

package update

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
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

	script := fmt.Sprintf(`#!/bin/sh
while kill -0 %d 2>/dev/null; do sleep 0.2; done
chmod +x %s
mv -f %s %s
%s >/dev/null 2>&1 &
rm -rf %s
`, os.Getpid(), shellQuote(downloadPath), shellQuote(downloadPath), shellQuote(exe), shellQuote(exe), shellQuote(tempDir))

	helper := filepath.Join(tempDir, "apply.sh")
	if err := os.WriteFile(helper, []byte(script), 0755); err != nil {
		return err
	}
	cmd := exec.Command("/bin/sh", helper)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	return cmd.Start()
}
