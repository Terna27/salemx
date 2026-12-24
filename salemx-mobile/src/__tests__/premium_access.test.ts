import test from "node:test";
import assert from "node:assert/strict";
import { directCheckout, offlineAllowed, streamQuality } from "../utils/premiumAccess.ts";

test("Paystack is limited to web and directly distributed Android", () => {
  assert.equal(directCheckout("android", "direct"),true);
  assert.equal(directCheckout("android", "play"),false);
  assert.equal(directCheckout("android"),false);
  assert.equal(directCheckout("ios", "direct"),false);
  assert.equal(directCheckout("web"),true);
});
test("offline access is isolated by account and rejects missing passes", () => {
  const pass = {owner:5,checked:100,until:500};
  assert.equal(offlineAllowed(pass,5,100),true);
  assert.equal(offlineAllowed(pass,6,101),false);
  assert.equal(offlineAllowed(null,5,101),false);
});
test("offline access ends at expiry or 24 hours, whichever comes first", () => {
  const pass = {owner:5,checked:100,until:500};
  assert.equal(offlineAllowed(pass,5,99),false);
  assert.equal(offlineAllowed(pass,5,499),true);
  assert.equal(offlineAllowed(pass,5,500),false);
  assert.equal(offlineAllowed({...pass,until:1e10},5,86400100),false);
});
test("only Premium can select the original when both streams exist", () => {
  assert.equal(streamQuality(false,"standard"),"data_saver");
  assert.equal(streamQuality(true,"standard"),"standard");
  assert.equal(streamQuality(true,"data_saver"),"data_saver");
});
