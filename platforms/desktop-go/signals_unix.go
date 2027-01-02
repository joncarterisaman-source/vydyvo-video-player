//go:build unix

package main

import (
	"os"
	"os/signal"
	"syscall"
)

func notifyShutdownSignals(ch chan<- os.Signal) {
	signal.Notify(ch, os.Interrupt, syscall.SIGTERM)
}
