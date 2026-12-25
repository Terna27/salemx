// Navigation can trigger a server check, never a membership grant.
export function checkoutNavigation(url: string, api: string) {
  try {
    const next = new URL(url);
    if (next.protocol !== "https:" || next.username || next.password) return "block";
    const path = next.pathname.replace(/\/+$/, "");
    if (next.origin === new URL(api).origin && path === "/premium") return "verify";
    if (next.hostname === "standard.paystack.co" && path === "/close") return "close";
    // Paystack can send the listener to an issuer's HTTPS authentication page.
    return "continue";
  } catch {
    return "block";
  }
}
