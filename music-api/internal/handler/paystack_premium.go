package handler

import (
	"context"
	"crypto/rand"
	_ "embed"
	"encoding/base64"
	"errors"
	"io"
	"music-api/internal/services"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type PaystackPremiumHandler struct {
	Service    *services.PaystackPremiumService
	AdsService services.PaystackAdsService
	Premium    *services.PremiumService
}

func paystackError(w http.ResponseWriter, err error) {
	if errors.Is(err, services.ErrPaystackPending) {
		WriteError(w, 409, "PAYMENT_PENDING", "Payment is not completed. You can check it again after paying.")
		return
	}
	premiumError(w, err)
}
func (h *PaystackPremiumHandler) Config(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	WriteJSON(w, 200, h.Service.Prices())
}
func (h *PaystackPremiumHandler) Initialize(w http.ResponseWriter, r *http.Request) {
	user, ok := premiumUser(w, r)
	if !ok {
		return
	}
	if !h.Service.AccountAllowed(user) {
		WriteError(w, 403, "PREMIUM_RESTRICTED", "Premium checkout is unavailable for this account.")
		return
	}
	var body struct {
		Period string `json:"period"`
		Client string `json:"client"`
	}
	if !collaborationBody(w, r, &body) {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	status, err := h.Premium.Status(ctx, user)
	if err != nil {
		paystackError(w, err)
		return
	}
	if status.Active && status.Provider == "google_play" {
		WriteError(w, 409, "SUBSCRIPTION_EXISTS", "You already have Google Play Premium. Manage that subscription first.")
		return
	}
	// Change only this request's callback. Browser checkout keeps the default.
	service := *h.Service
	if appReturn(body.Client) != "" {
		callback, parseErr := url.Parse(service.Callback)
		if parseErr != nil {
			premiumError(w, services.ErrPremiumUnavailable)
			return
		}
		query := callback.Query()
		query.Set("mobile", body.Client)
		callback.RawQuery = query.Encode()
		service.Callback = callback.String()
	}
	checkout, reference, err := service.Initialize(ctx, user, body.Period)
	if err != nil {
		paystackError(w, err)
		return
	}
	WriteJSON(w, 200, map[string]string{"authorization_url": checkout, "reference": reference})
}
func (h *PaystackPremiumHandler) Verify(w http.ResponseWriter, r *http.Request) {
	user, ok := premiumUser(w, r)
	if !ok {
		return
	}
	if !h.Service.AccountAllowed(user) {
		WriteError(w, 403, "PREMIUM_RESTRICTED", "Premium checkout is unavailable for this account.")
		return
	}
	var body struct {
		Reference string `json:"reference"`
	}
	if !collaborationBody(w, r, &body) {
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	if err := h.Service.Verify(ctx, user, body.Reference); err != nil {
		paystackError(w, err)
		return
	}
	status, err := h.Premium.Status(ctx, user)
	if err != nil {
		paystackError(w, err)
		return
	}
	WriteJSON(w, 200, status)
}
func (h *PaystackPremiumHandler) Webhook(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	body, err := io.ReadAll(r.Body)
	if err != nil {
		w.WriteHeader(400)
		return
	}
	if !h.Service.ValidateSignature(body, r.Header.Get("x-paystack-signature")) {
		w.WriteHeader(401)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	if err = h.Service.Webhook(ctx, body); err != nil && !errors.Is(err, services.ErrPremiumInvalid) {
		w.WriteHeader(503)
		return
	}
	if h.AdsService != nil {
		if err = h.AdsService.HandleWebhook(ctx, body); err != nil {
			w.WriteHeader(503)
			return
		}
	}
	w.WriteHeader(200)
}

//go:embed premium_paystack.html
var premiumPaystackPage string

func (h *PaystackPremiumHandler) Page(w http.ResponseWriter, r *http.Request) {
	random := make([]byte, 24)
	if _, err := rand.Read(random); err != nil {
		w.WriteHeader(500)
		return
	}
	nonce := base64.RawStdEncoding.EncodeToString(random)
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
	if target := appReturn(r.URL.Query().Get("mobile")); target != "" {
		// Only fixed app links. The app verifies its own saved reference.
		const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Return to SalemX</title><style nonce="NONCE_VALUE">
body{background:#0E1015;color:#FFFFFF;font:16px system-ui;display:grid;place-items:center;min-height:95vh;text-align:center}
main{max-width:25rem;padding:24px}b{color:#00F2FE}p{line-height:1.6;color:rgba(255,255,255,.65)}
a{display:inline-block;padding:16px 26px;background:#00F2FE;color:#0E1015;border-radius:40px;text-decoration:none;font-weight:750}
</style><main><b>SalemX Premium</b><h1>Back to your music</h1>
<p>Open SalemX to verify your payment. If the app stays closed, switch back to Premium and tap Verify payment.</p>
<a href="APP_TARGET">Return to SalemX</a></main>
<script nonce="NONCE_VALUE">location.replace("APP_TARGET")</script></html>`
		io.WriteString(w, strings.NewReplacer("NONCE_VALUE", nonce, "APP_TARGET", target).Replace(page))
		return
	}
	io.WriteString(w, strings.ReplaceAll(premiumPaystackPage, "NONCE_VALUE", nonce))
}

func appReturn(client string) string {
	switch client {
	case "android":
		return "salemx://premium-return"
	case "development":
		return "salemx-dev://premium-return"
	}
	return ""
}
