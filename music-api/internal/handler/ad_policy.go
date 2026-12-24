package handler

import (
	"context"
	"encoding/json"
	"github.com/jackc/pgx/v5/pgxpool"
	"music-api/internal/middleware"
	"music-api/internal/services"
	"net/http"
)

type AdPolicyStore struct {
	DB     *pgxpool.Pool
	Domain string
}
type adPolicy struct {
	Enabled bool `json:"enabled"`
	Daily   int  `json:"daily_limit"`
	Minutes int  `json:"cooldown_minutes"`
}

func (p adPolicy) valid() bool {
	return p.Daily >= 1 && p.Daily <= 100 && p.Minutes >= 1 && p.Minutes <= 1440
}
func (s *AdPolicyStore) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var p adPolicy
	var err error
	if r.Method == "PATCH" {
		id, ok := middleware.UserIDFromContext(r.Context())
		if !ok || id <= 0 {
			WriteError(w, 403, "FORBIDDEN", "Admin required")
			return
		}
		var body struct {
			Enabled *bool `json:"enabled"`
			Daily   int   `json:"daily_limit"`
			Minutes int   `json:"cooldown_minutes"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&body) != nil || body.Enabled == nil {
			WriteError(w, 400, "INVALID_INPUT", "All settings are required")
			return
		}
		p = adPolicy{*body.Enabled, body.Daily, body.Minutes}
		if !p.valid() {
			WriteError(w, 400, "INVALID_INPUT", "Invalid ad limits")
			return
		}
		err = s.DB.QueryRow(r.Context(), `UPDATE ad_policy SET enabled=$1,daily_limit=$2,cooldown_minutes=$3,updated_by=$4,updated_at=now() WHERE singleton RETURNING enabled,daily_limit,cooldown_minutes`, p.Enabled, p.Daily, p.Minutes, id).Scan(&p.Enabled, &p.Daily, &p.Minutes)
	} else {
		err = s.DB.QueryRow(r.Context(), "SELECT enabled,daily_limit,cooldown_minutes FROM ad_policy WHERE singleton").Scan(&p.Enabled, &p.Daily, &p.Minutes)
	}
	if err != nil {
		WriteError(w, 503, "POLICY_UNAVAILABLE", "Ad settings unavailable")
		return
	}
	WriteJSON(w, 200, p)
}

// Filter before campaign selection so excluded campaigns cannot crowd out others.
func (s *AdPolicyStore) exclusions(ctx context.Context) (bool, []int64, error) {
	id, _ := middleware.UserIDFromContext(ctx)
	var allowed bool
	var excluded []int64
	err := s.DB.QueryRow(ctx, `SELECT enabled AND NOT EXISTS(
 SELECT 1 FROM premium_subscriptions WHERE user_id=$1 AND expires_at>now()
 AND subscription_state IN ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED')
 ) AND NOT EXISTS(SELECT 1 FROM paystack_premium_orders WHERE $3::boolean AND user_id=$1 AND domain=$2 AND status='paid' AND expires_at>now()),
 ARRAY(SELECT campaign_id FROM ad_delivery_events e WHERE e.user_id=$1 AND event_type='impression' AND created_at>now()-interval '24 hours'
 GROUP BY campaign_id HAVING count(*)>=p.daily_limit OR max(created_at)>now()-make_interval(mins=>p.cooldown_minutes))
 FROM ad_policy p WHERE singleton`, id, s.Domain, services.PremiumAccountAllowed(s.Domain, id)).Scan(&allowed, &excluded)
	return allowed, excluded, err
}

func (s *AdPolicyStore) Report(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	type row struct {
		ID     int64  `json:"id"`
		Name   string `json:"name"`
		Views  int64  `json:"views"`
		Clicks int64  `json:"clicks"`
		Reach  int64  `json:"reach"`
	}
	rows, err := s.DB.Query(r.Context(), `SELECT c.id,c.name,count(*) FILTER(WHERE event_type='impression') AS views,
 count(*) FILTER(WHERE event_type='click'), count(DISTINCT e.user_id) FILTER(WHERE event_type='impression')
 FROM ad_delivery_events e JOIN ad_campaigns c ON c.id=e.campaign_id
 WHERE e.created_at>=now()-interval '7 days' GROUP BY c.id,c.name ORDER BY views DESC,c.id LIMIT 50`)
	if err != nil {
		WriteError(w, 503, "REPORT_ERROR", "Report unavailable")
		return
	}
	defer rows.Close()
	result := []row{}
	for rows.Next() {
		var v row
		if rows.Scan(&v.ID, &v.Name, &v.Views, &v.Clicks, &v.Reach) != nil {
			WriteError(w, 503, "REPORT_ERROR", "Report unavailable")
			return
		}
		result = append(result, v)
	}
	if rows.Err() != nil {
		WriteError(w, 503, "REPORT_ERROR", "Report unavailable")
		return
	}
	WriteJSON(w, 200, result)
}
