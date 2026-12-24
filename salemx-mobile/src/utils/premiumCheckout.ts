export function annualSaving(month: number, year: number) {
  return month > 0 && year > 0 ? Math.max(0, 12 * month - year) : 0;
}

export function confirmedPayment(owner: string, current: string, reference: string,
  status: {active:boolean; expires_at:string|null}, now = Date.now()) {
  return !!owner && owner === current && !!reference && status.active &&
    !!status.expires_at && Date.parse(status.expires_at) > now;
}

export function musicHome() {
  return {index:0, routes:[{name:"MainTabs" as const, state:{index:0,routes:[{name:"Home"}]}}]};
}
