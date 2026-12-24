package handler

import (
	"net/http/httptest"
	"testing"
)

func TestAdminPremiumRejectsInvalidUser(t *testing.T) {
	for _, id := range []string{"0", "-1", "abc"} {
		req := httptest.NewRequest("GET", "/", nil)
		req.SetPathValue("id", id)
		w := httptest.NewRecorder()
		(&PremiumHandler{}).AdminStatus(w, req)
		if w.Code != 400 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("expected uncached invalid user error")
		}
	}
}
