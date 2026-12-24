export type OfflinePass = { owner: number; checked: number; until: number };
export function offlineAllowed(pass: OfflinePass | null, owner: number, now: number) {
  return !!pass && owner > 0 && pass.owner === owner && now >= pass.checked &&
    now < pass.until && now - pass.checked < 24 * 60 * 60 * 1000;
}

export function streamQuality(active: boolean, requested: "standard" | "data_saver") {
  return active ? requested : "data_saver";
}

export function directCheckout(os: string, distribution?: string) {
  return os === "web" || (os === "android" && distribution === "direct");
}
