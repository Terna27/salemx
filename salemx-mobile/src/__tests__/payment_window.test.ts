import {test} from "node:test";
import assert from "node:assert/strict";
import {checkoutNavigation} from "../utils/checkoutNavigation.ts";
const api = "https://salemx.onrender.com";
test("intercept Premium before the browser login page renders",()=>{
  assert.equal(checkoutNavigation(api+"/premium?reference=ref",api),"verify");
  assert.equal(checkoutNavigation(api+"/premium/?trxref=ref",api),"verify");
});
test("checkout and bank authentication remain in the window",()=>{
  assert.equal(checkoutNavigation("https://checkout.paystack.com/abc",api),"continue");
  assert.equal(checkoutNavigation("https://bank.example/verify",api),"continue");
});
test("reject unsafe navigation and avoid trusting lookalike callback URLs",()=>{
  for(const url of ["http://example.com","file:///x","intent://pay","javascript:alert(1)","salemx://premium-return"])
    assert.equal(checkoutNavigation(url,api),"block");
  assert.notEqual(checkoutNavigation(api+".example.com/premium",api),"verify");
  assert.notEqual(checkoutNavigation(api+"/premium-extra",api),"verify");
});
test("Paystack close does not grant Premium",()=>{
  assert.equal(checkoutNavigation("https://standard.paystack.co/close",api),"close");
});
