package main

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hajimehoshi/ekuma"
)

// TestSameMatchAsNode plays whole fights in Node and in this program. Every message to every player has to be the same: that
// shows that the JavaScript engine in here understands the rules of the game just as Node does. Three rounds need all heroes, the fourth is on the map with one lane.
func TestSameMatchAsNode(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node is not installed, so there is nothing to compare with")
	}
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	const steps = 3000
	for round := range 4 {
		t.Run(fmt.Sprint("round ", round), func(t *testing.T) {
			t.Parallel()
			script := fmt.Sprintf("import { play } from './cmd/lancients/testdata/samematch.js'; process.stdout.write(play(%d, %d));", round, steps)
			cmd := exec.Command(node, "--input-type=module", "--eval", script)
			cmd.Dir = root
			out, err := cmd.Output()
			if err != nil {
				t.Fatal("Node: ", err)
			}
			want := string(out)

			g := &game{timers: map[int]*timer{}}
			g.provide(nil, func(string) {})
			exports, err := g.load(os.DirFS(root), "cmd/lancients/testdata/samematch.js")
			if err != nil {
				t.Fatal(explain(err))
			}
			var v ekuma.Value
			if v, err = exports.Call(context.Background(), "play", round, steps); err != nil {
				t.Fatal(explain(err))
			}
			got := v.String()
			if fights := strings.Count(want, `["kill",`); fights == 0 {
				t.Error("nobody died, so this compares very little")
			}
			if got == want {
				return
			}
			a, b := strings.Split(want, "\n"), strings.Split(got, "\n")
			for i := range min(len(a), len(b)) {
				if a[i] != b[i] {
					t.Fatalf("step %d differs\n  Node: %.300s\n  here: %.300s", i/13+1, a[i], b[i])
				}
			}
			t.Fatalf("%d messages, Node sends %d", len(b), len(a))
		})
	}
}
