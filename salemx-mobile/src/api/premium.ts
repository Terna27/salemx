import {APIError} from './errors';
import {authApi} from './client';
export type PremiumStatus={provider?:'google_play'|'paystack';active:boolean;expires_at:string|null;auto_renew:boolean;state:string};
export type PremiumConfig={enabled:boolean;account_id:string;monthly_product:string;annual_product:string;package_name:string};
export const getPremiumStatus=()=>authApi.get<PremiumStatus>('/api/v1/me/premium');
export const getPremiumConfig=()=>authApi.get<PremiumConfig>('/api/v1/premium/config');
export const verifyPremiumPurchase=(purchase_token:string)=>authApi.post<PremiumStatus>('/api/v1/me/premium/verify',{purchase_token});
export type PaystackPremiumConfig={mode?:'test'|'live';enabled:boolean;currency:string;monthly_amount:number;annual_amount:number;renewal:'manual'};
export const getPaystackPremiumConfig=()=>authApi.get<PaystackPremiumConfig>('/api/v1/premium/paystack/config');
export async function startPaystackPremium(
  period: 'monthly' | 'annual',
  client?: 'android' | 'development',
) {
  const path = '/api/v1/premium/paystack/checkout';
  type Checkout = {authorization_url: string; reference: string};
  try {
    return await authApi.post<Checkout>(path, client ? {period, client} : {period});
  } catch (error) {
    // Older handlers reject the client field before creating an order.
    // Never retry a timeout, authorization failure or ambiguous payment result.
    if (!client || !(error instanceof APIError) || error.status !== 400 ||
        error.code !== 'INVALID_REQUEST' || error.message !== 'invalid request body') {
      throw error;
    }
    return authApi.post<Checkout>(path, {period});
  }
}
export const verifyPaystackPremium=(reference:string)=>authApi.post<PremiumStatus>('/api/v1/premium/paystack/verify',{reference});
