package handler

import "testing"

func TestAdPolicyBounds(t *testing.T) {
	for _, p := range []adPolicy{{true, 0, 30}, {false, 101, 1}, {true, 3, 0}, {true, 1, 1441}} {
		if p.valid() {
			t.Fatal(p)
		}
	}
	for _, p := range []adPolicy{{false, 1, 1}, {true, 100, 1440}, {true, 3, 30}} {
		if !p.valid() {
			t.Fatal(p)
		}
	}
}
