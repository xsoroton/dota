// Builds the ready-to-run game for every system: one program that needs nothing else, plus instructions, in a zip file.
//
//	go run ./tools/package                all systems, into dist/
//	go run ./tools/package windows-x64    only the ones named
package main

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

type system struct{ name, goos, goarch, program, start string }

var systems = []system{
	{"windows-x64", "windows", "amd64", "LanMOBA.exe", windows},
	{"windows-arm64", "windows", "arm64", "LanMOBA.exe", windows},
	{"macos-apple-silicon", "darwin", "arm64", "LanMOBA", macOS},
	{"macos-intel", "darwin", "amd64", "LanMOBA", macOS},
	{"linux-x64", "linux", "amd64", "lanmoba", linux},
	{"linux-arm64", "linux", "arm64", "lanmoba", linux},
}

const windows = `Unpack the zip file and double-click LanMOBA.exe. A window with the addresses appears, and the game opens in your browser.

Windows asks two things the first time:

- "Windows protected your PC": this program is not signed. Click "More info", then "Run anyway". If there is no such button,
  Smart App Control is on, which blocks every unsigned program.
- Whether networks may access LAN MOBA: click "Allow", or your friends cannot join. If your network is marked as "public"
  in Windows, allow public networks too.

To stop the game, close the window.
`

const macOS = `Unpack the zip file and double-click LanMOBA. A Terminal window with the addresses appears, and the game opens in your browser.

The first time, macOS refuses to open it, because this program is not signed. Open System Settings > Privacy & Security, scroll
down to Security and click "Open Anyway". Or open Terminal, type  xattr -d com.apple.quarantine  and a space, drag the
file into the window and press Enter.

To stop the game, close the window.
`

const linux = `Unpack the zip file, open a terminal in its folder and start it with

    ./lanmoba

It shows the addresses, and the game opens in your browser. It works on every distribution and also on a server without a
desktop. To stop the game, press Ctrl+C.
`

const forFriends = `
Play over LAN
-------------

Only one computer needs this program. Everybody else on the same network opens the address that the window shows as
"On your network", for example http://192.168.1.20:8080, in a browser. The first person in the lobby is the host and starts
the match. Bots can fill the empty seats.

The game has no passwords and no encryption. Use it in networks you trust and do not open the port to the internet.

To use another port, start it in a terminal with  --port=9000

How to play, and the source code: https://github.com/xsoroton/dota
`

func main() {
	wanted := os.Args[1:]
	for _, name := range wanted {
		if !slices.ContainsFunc(systems, func(s system) bool { return s.name == name }) {
			fmt.Fprintf(os.Stderr, "unknown system %q, choose from:", name)
			for _, s := range systems {
				fmt.Fprint(os.Stderr, " ", s.name)
			}
			fmt.Fprintln(os.Stderr)
			os.Exit(1)
		}
	}
	root := output("go", "list", "-m", "-f", "{{.Dir}}")
	check(os.Chdir(root))
	output("go", "mod", "download")
	version := version()
	licences := licences()
	var all sync.WaitGroup
	for _, s := range systems {
		if len(wanted) == 0 || slices.Contains(wanted, s.name) {
			all.Go(func() { s.build(version, licences) })
		}
	}
	all.Wait()
}

// zipName is the file that people download, such as LanMOBA-v1.2.3-linux-x64.zip.
func (s system) zipName(version string) string { return "LanMOBA-v" + version + "-" + s.name + ".zip" }

// version is the one in the go:generate line of the program. README.md links to the downloads by their names, which
// contain it, so those links have to be raised with it.
func version() string {
	source, err := os.ReadFile("cmd/lancients/main.go")
	check(err)
	found := regexp.MustCompile(`--product-version (\S+)`).FindSubmatch(source)
	if found == nil {
		check(fmt.Errorf("cmd/lancients/main.go has no --product-version any more"))
	}
	v := string(found[1])
	readme, err := os.ReadFile("README.md")
	check(err)
	for _, s := range systems {
		if link := "releases/download/v" + v + "/" + s.zipName(v); !strings.Contains(string(readme), link) {
			check(fmt.Errorf("README.md does not link to %s yet", link))
		}
	}
	return v
}

// build writes dist/<system>/, ready to use, and the same as a zip file in dist/ to pass on.
func (s system) build(version, licences string) {
	dir := filepath.Join("dist", s.name)
	check(os.RemoveAll(dir))
	check(os.MkdirAll(dir, 0o755))
	program := filepath.Join(dir, s.program)
	cmd := exec.Command("go", "build", "-trimpath", "-ldflags=-s -w", "-o", program, "./cmd/lancients")
	cmd.Env = append(os.Environ(), "GOOS="+s.goos, "GOARCH="+s.goarch, "CGO_ENABLED=0")
	cmd.Stderr = os.Stderr
	check(cmd.Run())
	text := func(name, content string) {
		if s.goos == "windows" {
			content = strings.ReplaceAll(content, "\n", "\r\n")
		}
		check(os.WriteFile(filepath.Join(dir, name), []byte(content), 0o644))
	}
	text("README.txt", "LAN MOBA\n========\n\n"+s.start+forFriends)
	text("LICENSES.txt", licences)

	name := filepath.Join("dist", s.zipName(version))
	f, err := os.Create(name)
	check(err)
	z := zip.NewWriter(f)
	for _, file := range []string{s.program, "README.txt", "LICENSES.txt"} {
		head := &zip.FileHeader{Name: file, Method: zip.Deflate, Modified: time.Now()}
		head.SetMode(0o644)
		if file == s.program {
			head.SetMode(0o755) // macOS and Linux only start files that are marked like this
		}
		w, err := z.CreateHeader(head)
		check(err)
		in, err := os.Open(filepath.Join(dir, file))
		check(err)
		_, err = io.Copy(w, in)
		check(err)
		in.Close()
	}
	check(z.Close())
	check(f.Close())
	fmt.Printf("%-50s %3d MB, unpacked %3d MB\n", name, size(name), size(program))
}

// licences collects the terms of everything that is inside the program.
func licences() string {
	var b strings.Builder
	add := func(title, content string) {
		line := strings.Repeat("=", 100)
		fmt.Fprintf(&b, "%s\n%s\n%s\n\n%s\n\n", line, title, line, strings.TrimSpace(content))
	}
	file := func(title string, path ...string) {
		content, err := os.ReadFile(filepath.Join(path...))
		check(err)
		add(title, string(content))
	}
	readme, err := os.ReadFile("README.md")
	check(err)
	_, credits, found := strings.Cut(string(readme), "## Licence and credits\n")
	if !found {
		check(fmt.Errorf("README.md has no section on licences and credits any more"))
	}
	add("LAN MOBA", credits)
	file("Licence of LAN MOBA", "LICENSE")
	file("Font Cinzel", "client/fonts/cinzel-LICENSE.txt")
	file("Font Barlow Condensed", "client/fonts/barlow-condensed-LICENSE.txt")
	file("Font Roboto Condensed", "client/fonts/roboto-condensed-LICENSE.txt")
	file("Recordings used in sounds and music", "client/sound/CREDITS.md")
	file("The Go programming language", output("go", "env", "GOROOT"), "LICENSE")
	ekuma := output("go", "list", "-m", "-f", "{{.Dir}}", "github.com/hajimehoshi/ekuma")
	file("JavaScript engine Ekuma", ekuma, "LICENSE")
	file("Unicode data in Ekuma", ekuma, "internal/unicode/LICENSE")
	file("Time zone data in Ekuma", ekuma, "internal/datetime/NOTICE")
	return b.String()
}

func output(name string, args ...string) string {
	cmd := exec.Command(name, args...)
	cmd.Stderr = os.Stderr
	out, err := cmd.Output()
	check(err)
	return strings.TrimSpace(string(out))
}

func size(name string) int64 {
	info, err := os.Stat(name)
	check(err)
	return (info.Size() + 500_000) / 1_000_000
}

func check(err error) {
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
