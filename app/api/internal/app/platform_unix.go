//go:build !windows

package app

import (
	"os"
	"os/exec"
	"syscall"
	"time"
)

func privateFiles() { syscall.Umask(0077) }

func lockQueue(file *os.File) error {
	return syscall.Flock(int(file.Fd()), syscall.LOCK_EX|syscall.LOCK_NB)
}

func free() int64 {
	var s syscall.Statfs_t
	if syscall.Statfs(media, &s) != nil {
		return -1
	}
	return int64(s.Bavail) * int64(s.Bsize)
}

func processGroup(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error { return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) }
	cmd.WaitDelay = 2 * time.Second
}
