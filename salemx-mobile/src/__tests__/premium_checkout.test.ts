import {test} from "node:test";
import assert from "node:assert/strict";
import {annualSaving, confirmedPayment, musicHome} from "../utils/premiumCheckout.ts";
test("annual savings follow server prices in minor units",()=>{
  assert.equal(annualSaving(100000,1000000),200000);
  assert.equal(annualSaving(50000,1000000),0);
});
test("redirect requires the same account, a reference and an active unexpired verification",()=>{
  const ok={active:true,expires_at:new Date(2000).toISOString()};
  assert.ok(confirmedPayment("7","7","ref",ok,1000));
  assert.ok(!confirmedPayment("7","8","ref",ok,1000));
  assert.ok(!confirmedPayment("7","7","",ok,1000));
  assert.ok(!confirmedPayment("7","7","ref",{...ok,active:false},1000));
  assert.ok(!confirmedPayment("7","7","ref",ok,2000));
});
test("success replaces checkout with the Home tab",()=>{
  assert.deepEqual(musicHome(),{index:0,routes:[{name:"MainTabs",state:{index:0,routes:[{name:"Home"}]}}]});
});
