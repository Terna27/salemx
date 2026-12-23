package handler

import (
	"strings"
	"testing"
)

func TestMusicAudioSettingsInput(t *testing.T) {
	for _, body := range []string{
		`{"enabled":false,"tracks":1,"hourly":20}`,
		`{"enabled":true,"tracks":20,"hourly":1}`,
	} {
		if _, valid := decodeMusicPolicy(strings.NewReader(body)); !valid {
			t.Errorf("rejected %s", body)
		}
	}
	for _, body := range []string{
		`{"tracks":3,"hourly":5}`,
		`{"enabled":true,"tracks":3}`,
		`{"enabled":true,"tracks":0,"hourly":5}`,
		`{"enabled":true,"tracks":3,"hourly":21}`,
		`{"enabled":true,"tracks":3,"hourly":5,"skip_seconds":31}`,
		`{"enabled":true,"tracks":3,"hourly":5} {}`,
	} {
		if _, valid := decodeMusicPolicy(strings.NewReader(body)); valid {
			t.Errorf("accepted %s", body)
		}
	}
}
