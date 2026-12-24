package handler

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestMobilePremiumReturn(t *testing.T) {
	for client, target := range map[string]string{
		"android": "salemx://premium-return",
		"development": "salemx-dev://premium-return",
		"web": "",
		"https://example.com": "",
	} {
		if appReturn(client) != target {
			t.Fatal("unexpected return link")
		}
		w := httptest.NewRecorder()
		req := httptest.NewRequest("GET", "/premium?mobile="+client+"&reference=private-value", nil)
		(&PaystackPremiumHandler{}).Page(w, req)
		body := w.Body.String()
		if strings.Contains(body, "private-value") || strings.Contains(body, "APP_TARGET") ||
			(target != "" && !strings.Contains(body, target)) ||
			(target == "" && strings.Contains(body, "premium-return")) {
			t.Fatalf("unexpected callback for %s", client)
		}
	}
}
