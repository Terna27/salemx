import {directCheckout} from '../../utils/premiumAccess';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Linking,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getPaystackPremiumConfig,startPaystackPremium,verifyPaystackPremium,type PaystackPremiumConfig} from '../../api/premium';
import {useAuth} from '../../context/AuthContext';
import {usePremium} from '../../context/PremiumContext';
import {getAPIErrorMessage} from '../../api/errorMessages';
import {colors} from '../../theme';
// Direct-distribution builds only. Play builds must not expose an unapproved external checkout.
export const paystackCheckoutVisible=(platform:string,distribution:string|undefined)=>directCheckout(platform,distribution);
export function PaystackPremiumOptions(){const allowed=paystackCheckoutVisible(Platform.OS,process.env.EXPO_PUBLIC_APP_DISTRIBUTION);const {user}=useAuth();const premium=usePremium();const account=String(user?.id??'');const [config,setConfig]=useState<PaystackPremiumConfig|null>(null),[reference,setReference]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const key=`@salemx:paystack-premium:${account}`;const accountRef=useRef(account);accountRef.current=account;const busyRef=useRef(false);
 useEffect(()=>{let alive=true;setReference('');setConfig(null);setError('');setBusy(false);busyRef.current=false;if(allowed&&account){void getPaystackPremiumConfig().then(value=>{if(alive)setConfig(value)}).catch(err=>{if(alive)setError(getAPIErrorMessage(err))});void AsyncStorage.getItem(key).then(value=>{if(alive)setReference(value??'')}).catch(()=>{})}return()=>{alive=false}},[allowed,account,key]);
 const verifyRef=useRef(verify);
 verifyRef.current=verify;
 useEffect(()=>{
   if(!allowed || !reference) return;
   const sub=AppState.addEventListener('change', state=>{
     if(state==='active') void verifyRef.current();
   });
   return ()=>sub.remove();
 },[allowed,reference]);
 const sandboxBlocked = __DEV__ && config?.mode !== 'test';
 if(!allowed)return null;
 async function checkout(period:'monthly'|'annual'){if(sandboxBlocked || busyRef.current || reference || !premium.status || !config?.enabled)return;const target=account;busyRef.current=true;setBusy(true);setError('');try{const value=await startPaystackPremium(period);if(!/^https:\/\/checkout\.paystack\.com\//.test(value.authorization_url))throw Error('Checkout unavailable.');await AsyncStorage.setItem(key,value.reference);if(accountRef.current!==target)return;setReference(value.reference);await Linking.openURL(value.authorization_url)}catch(err){if(accountRef.current===target)setError(getAPIErrorMessage(err))}finally{if(accountRef.current===target){busyRef.current=false;setBusy(false)}}}
 async function verify(){if(busyRef.current||!reference)return;const target=account;busyRef.current=true;setBusy(true);setError('');try{const next=await verifyPaystackPremium(reference);if(accountRef.current!==target)return;await premium.refresh();if(accountRef.current!==target)return;if(next.active){await AsyncStorage.removeItem(key);setReference('')}}catch(err){if(accountRef.current===target)setError(getAPIErrorMessage(err))}finally{if(accountRef.current===target){busyRef.current=false;setBusy(false)}}}
 const price=(amount:number)=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency:config?.currency??'NGN'}).format(amount/100)}catch{return `${config?.currency} ${(amount/100).toFixed(2)}`}};
 return <View style={styles.card}>
   <Text style={styles.heading}>{premium.active ? 'Extend Premium' : 'Choose your plan'}</Text>
   <Text style={styles.copy}>Paystack · One payment. No automatic debit.</Text>
   <Text style={styles.accent}>{config?.enabled ? config.mode === 'test' ? 'Test mode' : 'Real payments may apply' : ''}</Text>
   {!config && !error && <ActivityIndicator />}
   {config && !config.enabled && <Text style={styles.copy}>Paystack plans are currently unavailable.</Text>}
   {!premium.status && <Text style={styles.copy}>Verify your subscription status before checkout.</Text>}
   {config?.enabled && sandboxBlocked && <Text style={styles.copy}>Development checkout requires a Paystack test server.</Text>}
   {config?.enabled && !sandboxBlocked && !reference && (['monthly','annual'] as const).map(period=>
     <Pressable key={period} accessibilityRole="button" disabled={busy || !premium.status}
       style={styles.button} onPress={()=>void checkout(period)}>
       <Text style={styles.accent}>{period==='monthly'?'Monthly':'Annual'} · {price(config[period==='monthly'?'monthly_amount':'annual_amount'])}</Text>
     </Pressable>)}
   {!!reference && <>
     <Text style={styles.copy}>A checkout is pending. Verify it before making another payment.</Text>
     <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={()=>void verify()}>
       <Text style={styles.accent}>Verify payment</Text>
     </Pressable>
     <Pressable disabled={busy} accessibilityRole="button" style={styles.button} onPress={()=>{
       void AsyncStorage.removeItem(key).then(()=>setReference('')).catch(()=>setError('Could not clear checkout.'));
     }}><Text style={styles.copy}>I cancelled without paying · Show plans</Text></Pressable>
   </>}
   {busy && <ActivityIndicator color={colors.primaryOrange}/>}
   {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
 </View>
}
const styles=StyleSheet.create({card:{padding:16,backgroundColor:colors.nightshade,borderRadius:10,marginVertical:12},heading:{fontSize:20,fontWeight:'800',color:colors.textPrimary},copy:{color:colors.textSecondary,lineHeight:21,marginVertical:8},button:{minHeight:44,padding:12,backgroundColor:colors.surfaceElevated,borderRadius:10,marginVertical:6},accent:{color:colors.primaryOrange,fontWeight:'700'},error:{color:colors.error}});
