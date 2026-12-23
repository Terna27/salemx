package handler

import (
	"encoding/json"
	"io"
	"net/http"

	"music-api/internal/middleware"
)

type musicAudioPolicy struct {
	Enabled bool `json:"enabled"`
	Tracks  int  `json:"tracks"`
	Hourly  int  `json:"hourly"`
}

const audioColumns = "audio_enabled, audio_tracks, audio_hourly"

func decodeMusicPolicy(body io.Reader) (musicAudioPolicy, bool) {
	var input struct {
		Enabled *bool `json:"enabled"`
		Tracks  int   `json:"tracks"`
		Hourly  int   `json:"hourly"`
	}
	d := json.NewDecoder(body)
	d.DisallowUnknownFields()
	if d.Decode(&input) != nil || d.Decode(new(any)) != io.EOF ||
		input.Enabled == nil ||
		input.Tracks < 1 || input.Tracks > 20 || input.Hourly < 1 || input.Hourly > 20 {
		return musicAudioPolicy{}, false
	}
	return musicAudioPolicy{*input.Enabled, input.Tracks, input.Hourly}, true
}

// Public access is limited to reading playback settings. Writes use adminAdsAuth.
func (s *AdPolicyStore) AudioSettings(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	query := "SELECT " + audioColumns + " FROM ad_policy WHERE singleton"
	var args []any
	if r.Method == http.MethodPatch {
		id, ok := middleware.UserIDFromContext(r.Context())
		if !ok || id <= 0 {
			WriteError(w, 403, "FORBIDDEN", "Admin required")
			return
		}
		input, valid := decodeMusicPolicy(http.MaxBytesReader(w, r.Body, 2048))
		if !valid {
			WriteError(w, 400, "INVALID_INPUT", "Check the music advertising settings")
			return
		}
		query = `UPDATE ad_policy SET audio_enabled=$1, audio_tracks=$2, audio_hourly=$3,
			updated_by=$4, updated_at=now() WHERE singleton RETURNING ` + audioColumns
		args = []any{input.Enabled, input.Tracks, input.Hourly, id}
	}
	var p musicAudioPolicy
	err := s.DB.QueryRow(r.Context(), query, args...).Scan(&p.Enabled, &p.Tracks, &p.Hourly)
	if err != nil {
		WriteError(w, 503, "POLICY_UNAVAILABLE", "Music advertising settings unavailable")
		return
	}
	WriteJSON(w, 200, p)
}

func (s *AdPolicyStore) allowMusicAudio(r *http.Request) (bool, error) {
	id, _ := middleware.UserIDFromContext(r.Context())
	var allowed bool
	err := s.DB.QueryRow(r.Context(), `SELECT audio_enabled AND ($1::bigint <= 0 OR
		(SELECT count(*) FROM ad_delivery_events e JOIN ad_placements p ON p.id=e.placement_id
		 WHERE e.user_id=$1 AND p.identifier='music_audio_interstitial' AND e.event_type='impression'
		 AND e.created_at > now() - interval '1 hour') < audio_hourly)
		FROM ad_policy WHERE singleton`, id).Scan(&allowed)
	return allowed, err
}
