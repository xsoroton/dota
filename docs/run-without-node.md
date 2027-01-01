# Hosting without Node: the options, and the one that was built

Whoever hosted a match had to install Node.js first. These are the ways around that, judged by what matters here: one file that runs
on any computer, nothing to install, and only one copy of the rules to look after.

**Can it be done? Yes.** The rules, the bots and the lobby use nothing that only Node has. Three files do, `index.js`, `ws.js` and
`static.js`, and they only deal with files and the network. So the game does not have to be translated, something else just has to run
its JavaScript.

The sizes are from when this was decided. The game has grown since.

| | Option | Size on Windows (as zip) | What it means | Verdict |
|---|---|---|---|---|
| A | Pack Node and the game into one file | 130 MB (68 MB) | The game stays as it is | Works, but large |
| B | The same with Deno | 130 MB (63 MB) | The game stays as it is | Works, but large. The way back if D ever fails |
| C | The same with Bun | 163 MB (82 MB) | Needs changes, or it does not find the files for the browser | Nothing better than B |
| D | **A Go program with a JavaScript engine inside** | 61 MB (38 MB) | 930 lines of Go for files, network and start. All rules stay as they are | Chosen |
| E | Translate the server to Go | not built | 7,100 lines, and 1,600 more in `shared/`, which the browser needs in JavaScript as well. Those would exist twice, and every change would have to be made in both | No. Much work for speed that nobody notices |
| F | The match runs in the browser of the host | not built | A web page cannot accept connections, so a program is needed anyway. The match ends when the page is closed | No |

46 MB of each unpacked program were the game itself: models, voices, music.

## Which JavaScript engine?

A match moves on 30 times per second, so each step has 33 ms. All engines played the same 4,500 steps with ten bots, on an Intel
i5-14400F, and all ended in exactly the same state:

| Engine | One step on average | 99 of 100 steps take less than | Slowest step | Memory | Size without the game |
|---|---|---|---|---|---|
| Node 22, to compare | 0.5 ms | 1.7 ms | 7 ms | 121 MB | |
| go-quickjs, translating to machine code | 1.3 ms | 3.9 ms | 7 ms | 120 MB | 41 MB |
| go-quickjs | 1.5 ms | 5.6 ms | 8 ms | 40 MB | 30 MB |
| **Ekuma** | 1.7 ms | 8.1 ms | 14 ms | 34 MB | 9 MB |
| modernc.org/quickjs | 2.9 ms | 13.5 ms | 24 ms | 15 MB | 6 MB |
| qjs | 4.9 ms | 23.9 ms | 44 ms | 85 MB | 7 MB |
| goja | 5.4 ms | 27.7 ms | 50 ms | 36 MB | 11 MB |

[Ekuma](https://github.com/hajimehoshi/ekuma) is fast enough, adds little to the size and needs no other package. It is written in Go
only, so one computer can build the program for all systems.

## What was built: D

- `cmd/lancients/` is the program. It carries all files of the game, answers the browsers, finds a free port, shows the addresses for
  friends, opens the browser and hands every message to `server/embedded.js`, which starts the same lobby as `index.js`.
- `go run ./tools/package` makes zip files for Windows, macOS and Linux, each for Intel/AMD and ARM, on any of these systems.
  The [release page](https://github.com/xsoroton/dota/releases) offers them for download.
- Four files of the server changed. `lobby.js` and `view.js` no longer use the two functions that only Node has. Finding ways around
  units (`avoid.js`) and seeing around trees and cliffs (`vision.js`) do the same with less work, which helps Node as well.
- Hosting with `node server/index.js` or `play-lan.cmd` works as before.

## What it costs

One whole match between hard bots, 29 minutes and 53,406 steps, played as fast as possible:

| | Node | Go program |
|---|---|---|
| One step on average | 0.36 ms | 1.68 ms |
| 99 of 100 steps take less than | 1.0 ms | 7.1 ms |
| Slowest step | 6.1 ms | 19.3 ms |
| One processor core is busy | 1% of the time | 5% of the time |

And one whole match on each of them in real time, with two players, eight bots and a guest who drops in every minute, all on the same
computer:

| | Node | Go program |
|---|---|---|
| Length of the match | 23 minutes | 30 minutes |
| 99 of 100 pictures come after the one before within | 35 ms | 40 ms |
| Longest gap between two pictures | 47 ms | 54 ms |
| Memory at the start, at the end | 95 MB, 143 MB | 86 MB, 101 MB |

Both reached the victory screen, went back to the lobby and started the next match. Players do not see the difference: a picture comes
every 33 ms, and the browser shows everything at least 45 ms late on purpose, so that small gaps do not matter.

- On Windows, in shorter matches, 99 of 100 pictures came within 42 ms, with Node within 49 ms.
- Slow computers: with a quarter of one processor core, and even with an eighth, the first half minute of a match still ran at full
  speed, with single pauses of 72 and 82 ms. A Raspberry Pi 5 has about a third of the speed of one core here, so it should do well. A Pi 4
  has about an eighth and may stutter in big fights. Neither has been tried.

## Does it play the same?

Yes. Four whole matches, 274,032 steps, sent the same messages in Node and in the Go program, byte for byte. `go test ./...` repeats a
short version of this with all 24 heroes, and tests connections, files and ports.

For this comparison both sides use the same functions for sine, cosine and arctangent. Their last digit is not the same in every
engine, so without that two matches drift apart after a while, like any two matches do.

## What changes for work on the game

- Heroes, items, balance, pictures and sounds: nothing. Change the JavaScript and try it with Node. The next `go run ./tools/package`
  puts it into the program.
- What `server/embedded.js` imports, directly or not, must not use anything that only Node has. `test/embedded.test.js` watches over
  that and does not need Go.
- The engine is about five times slower than Node, so what happens in every step has to stay cheap.
- After a change of `cmd/lancients/icon.png`, `go generate ./cmd/lancients` puts it into the Windows program.
- A new version for download: raise the version number in the `go:generate` line of `cmd/lancients/main.go` and in `shared/constants.js`, run `go generate ./cmd/lancients`,
  raise it in the download links of `README.md` (the file names contain it), commit, make the zip files and publish them with
  `gh release create v0.7.0 dist/*.zip`. They do not belong into git, which would keep
  every version forever.

## Not settled yet

- **Not tried:** starting it on a Mac or a real ARM device, a friend's computer joining through the Windows firewall, the browser opening
  by itself on Windows, and the questions that Windows and macOS ask about a downloaded copy.
- **Not signed.** Windows says "Windows protected your PC" and lets you start it anyway. Where Smart App Control is on, it blocks the program
  completely. macOS wants a click on "Open Anyway" in its settings.
- **Ekuma is young.** Its first version came out in November 2026, one person writes most of it, and its functions may still change.
  `go.mod` pins the tested version, so nothing changes by itself. go-quickjs gives the same results and could take its place with
  changes in `cmd/lancients/game.go` and its test. Option B needs no such engine at all.

## Later, if wanted

- Let GitHub build, test and publish the zip files for each new version. It has real Macs and ARM computers, so that would also be their
  first try there.
- Sign the program, so that Windows and macOS stop asking. The SignPath Foundation signs open-source programs for Windows for free, under
  conditions; Microsoft's own service costs about 10 dollars a month, Apple's developer account 99 dollars a year.
