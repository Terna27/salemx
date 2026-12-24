package services

import "testing"

func TestPremiumCheckoutMode(t *testing.T) {
	for _, tc := range []struct {
		key, mode string
		enabled   bool
	}{
		{"sk_test_example", "test", true},
		{"sk_live_example", "live", true},
		{"", "test", false},
	} {
		service := PaystackPremiumService{
			Secret: tc.key, Currency: "NGN", Callback: "https://example.com/premium",
			Monthly: 100, Annual: 1000, Enabled: true,
		}
		prices := service.Prices()
		if prices["mode"] != tc.mode || prices["enabled"] != tc.enabled {
			t.Fatalf("unexpected checkout availability for %s", tc.mode)
		}
	}
}
