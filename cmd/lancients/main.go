// LANcients in one file: hosts the game for everybody on the network. No Node, no installation, no other files.
//
//	lancients [--port=8080] [--host=0.0.0.0] [--no-browser]
package main

import (
	"bufio"
	"bytes"
	"context"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	lancients "github.com/xsoroton/dota"
)

// icon and name of the program in Windows, written to rsrc_windows_*.syso; icon.png is client/icon.svg
//go:generate go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64,arm64 --icon icon.png --product-name LANcients --file-description LANcients --original-filename LANcients.exe --file-version 0.4.1 --product-version 0.4.1

const defaultPort = 8080 // as DEFAULT_PORT in shared/constants.js

func main() {
	port := flag.Int("port", 0, "port to listen on (default 8080, or the next free one)")
	host := flag.String("host", "0.0.0.0", "address to listen on; 127.0.0.1 keeps others out")
	noBrowser := flag.Bool("no-browser", false, "do not open the game in the browser")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := play(ctx, *host, *port, !*noBrowser); err != nil {
		fmt.Fprintf(os.Stderr, "\n  %v\n", err)
		if ownWindow() {
			fmt.Fprint(os.Stderr, "\n  Press Enter to close this window.")
			bufio.NewReader(os.Stdin).ReadString('\n')
		}
		os.Exit(1)
	}
}

func play(ctx context.Context, host string, port int, browser bool) error {
	listener, err := listen(host, port)
	if running, ok := err.(alreadyRunning); ok {
		fmt.Printf("\n  LANcients is already running on this computer: %s\n", running.url)
		if browser {
			openBrowser(running.url)
		}
		return nil
	}
	if err != nil {
		return err
	}
	port = listener.Addr().(*net.TCPAddr).Port
	home := fmt.Sprintf("http://localhost:%d", port)

	var lan []address
	var urls []string
	if host == "0.0.0.0" && !isWSL() {
		for _, a := range lanAddresses() {
			lan = append(lan, a)
			urls = append(urls, fmt.Sprintf("http://%s:%d", a.ip, port))
		}
	}
	g, err := newGame(lancients.Files, urls, logger())
	if err != nil {
		return fmt.Errorf("the game does not start: %w", err)
	}
	server := &http.Server{Handler: handler(ctx, g, lancients.Files), ReadHeaderTimeout: 10 * time.Second}
	go server.Serve(listener)
	defer server.Close()

	fmt.Printf("\n  LANcients is running\n\n    On this computer:   %s\n", home)
	switch {
	case isWSL():
		fmt.Print("\n    You are inside WSL2, so other computers cannot reach this server directly.\n    For LAN play start the Windows program instead.\n")
	case len(lan) > 0:
		for i, a := range lan {
			fmt.Printf("    On your network:    %s   (%s)\n", urls[i], a.name)
		}
		fmt.Print("\n    Friends on the same network open one of the addresses above in a browser.\n")
	default:
		fmt.Print("\n    No network address is open, so only this computer can join.\n")
	}
	fmt.Print("    To stop the game, press Ctrl+C or close this window.\n\n")
	if browser {
		openBrowser(home)
	}
	return g.run(ctx)
}

// handler answers everything browsers ask for: files, and the connection to the game.
func handler(ctx context.Context, g *game, files fs.FS) http.Handler {
	pages := &static{files: files}
	go pages.warmUp()
	mux := http.NewServeMux()
	mux.Handle("/", pages)
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		if c, ok := accept(w, r); ok {
			g.serve(ctx, c)
		}
	})
	return mux
}

// alreadyRunning is the error of firstFree when the game was started twice.
type alreadyRunning struct{ url string }

func (a alreadyRunning) Error() string { return "LANcients is already running at " + a.url }

// listen opens the wanted port, or without a wish (0) the first free one from 8080 on.
func listen(host string, port int) (net.Listener, error) {
	if port == 0 {
		return firstFree(host, defaultPort)
	}
	l, err := net.Listen("tcp", net.JoinHostPort(host, strconv.Itoa(port)))
	if err != nil {
		return nil, fmt.Errorf("port %d cannot be used, try --port=%d (%w)", port, port+1, err)
	}
	return l, nil
}

func firstFree(host string, from int) (net.Listener, error) {
	var last error
	for port := from; port < from+20; port++ {
		// Windows lets two programs share a port when one of them only listens on this computer, so ask first
		if here := "127.0.0.1:" + strconv.Itoa(port); answers(here) {
			if isLancients(here) {
				return nil, alreadyRunning{fmt.Sprintf("http://localhost:%d", port)}
			}
			last = fmt.Errorf("another program uses port %d", port)
			continue
		}
		l, err := net.Listen("tcp", net.JoinHostPort(host, strconv.Itoa(port)))
		if err == nil {
			return l, nil
		}
		last = err
	}
	return nil, fmt.Errorf("no free port found, choose one with --port=9000 (%w)", last)
}

func answers(addr string) bool {
	c, err := net.DialTimeout("tcp", addr, 300*time.Millisecond)
	if err != nil {
		return false
	}
	c.Close()
	return true
}

func isLancients(addr string) bool {
	client := http.Client{Timeout: time.Second}
	r, err := client.Get("http://" + addr + "/")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	start, _ := io.ReadAll(io.LimitReader(r.Body, 4096))
	return bytes.Contains(start, []byte("<title>LANcients</title>"))
}

// logger returns a function that prints a line with the time. It never waits: Windows stops programs that print while
// somebody selects text in their window, and that must not stop the match.
func logger() func(string) {
	lines := make(chan string, 256)
	go func() {
		for s := range lines {
			fmt.Printf("[%s] %s\n", time.Now().Format("15:04:05"), s)
		}
	}()
	return func(s string) {
		select {
		case lines <- s:
		default:
		}
	}
}
