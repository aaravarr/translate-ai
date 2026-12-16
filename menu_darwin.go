//go:build darwin && desktop

package main

/*
#cgo LDFLAGS: -framework Cocoa
void installDesktopMenu(void);
*/
import "C"

func installDesktopMenu() {
	C.installDesktopMenu()
}
