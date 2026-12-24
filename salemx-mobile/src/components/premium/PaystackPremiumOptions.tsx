import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getPaystackPremiumConfig,startPaystackPremium,verifyPaystackPremium,type PaystackPremiumConfig} from '../../api/premium';
import {useAuth} from '../../context/AuthContext';
import {usePremium} from '../../context/PremiumContext';
import {getAPIErrorMessage} from '../../api/errorMessages';
import {directCheckout} from '../../utils/premiumAccess';
import {annualSaving,confirmedPayment} from '../../utils/premiumCheckout';

export const paystackCheckoutVisible = directCheckout;
type Period = 'monthly'|'annual';
export function PaystackPremiumOptions({onPaid}:{onPaid:()=>void}) {
  const premium = usePremium();
  const account = String(useAuth().user?.id ?? '');
  const key = '@salemx:paystack-premium:' + account;
  const allowed = directCheckout(Platform.OS,process.env.EXPO_PUBLIC_APP_DISTRIBUTION);
  const [config,setConfig] = useState<PaystackPremiumConfig|null>(null);
  const [period,setPeriod] = useState<Period>('monthly');
  const [reference,setReference] = useState('');
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const current = useRef('');
  const locked = useRef(false);
  const verifyRef = useRef(verify);
  verifyRef.current = verify;
  const blocked = __DEV__ && config?.mode !== 'test';

  useEffect(()=>{
    if (!allowed || !account) return;
    current.current = account;
    let live = true;
    void getPaystackPremiumConfig().then(c=>{if(live)setConfig(c);})
      .catch(e=>{if(live)setError(getAPIErrorMessage(e));});
    void AsyncStorage.getItem(key).then(saved=>{
      if (!live) return;
      setReady(true);
      if (saved) {setReference(saved); void verifyRef.current(saved);}
    }).catch(()=>{if(live)setError('Unable to check previous payments. Reopen Premium.');});
    const listener = AppState.addEventListener('change',state=>{
      if (state==='active') void verifyRef.current();
    });
    const link = Linking.addEventListener('url',({url})=>{
      if (/^salemx(?:-dev)?:\/\/premium-return\/?$/.test(url)) void verifyRef.current();
    });
    return ()=>{live=false;current.current='';listener.remove();link.remove();};
  },[allowed,account,key]);

  async function verify(ref=reference) {
    if (!ref || locked.current || current.current!==account) return;
    locked.current=true; setBusy(true); setError('');
    try {
      const result = await verifyPaystackPremium(ref);
      if (!confirmedPayment(account,current.current,ref,result)) {
        if (current.current===account) setError('Payment is still pending. Check again shortly.');
        return;
      }
      await premium.refresh();
      if(current.current!==account)return;
      await AsyncStorage.removeItem(key);
      if(current.current===account){setReference('');onPaid();}
    } catch(e) {if(current.current===account)setError(getAPIErrorMessage(e));}
    finally {locked.current=false;if(current.current===account)setBusy(false);}
  }

  async function checkout() {
    if (locked.current || !ready || reference || blocked || !config?.enabled || !premium.status) return;
    locked.current=true;setBusy(true);setError('');
    try {
      const client = Platform.OS==='android'
        ? Constants.expoConfig?.android?.package==='com.salemx.music.dev' ? 'development' : 'android'
        : undefined;
      const result = await startPaystackPremium(period,client);
      if (!/^https:\/\/checkout\.paystack\.com\//.test(result.authorization_url) || !result.reference)
        throw Error('Checkout unavailable.');
      await AsyncStorage.setItem(key,result.reference);
      if (current.current!==account) return;
      setReference(result.reference);
      await Linking.openURL(result.authorization_url);
    } catch(e) {if(current.current===account)setError(getAPIErrorMessage(e));}
    finally {locked.current=false;if(current.current===account)setBusy(false);}
  }

  if (!allowed) return null;
  const price = (amount:number)=>{
    const currency = config?.currency || 'NGN';
    const digits = (amount/100).toLocaleString('en-NG',{maximumFractionDigits:2});
    return (currency==='NGN'?'₦':currency+' ')+digits;
  };
  const savings = config ? annualSaving(config.monthly_amount,config.annual_amount) : 0;
  return <View style={{gap:12,marginVertical:16}}>
    <View style={s.line}>
      <Text style={s.title}>{reference?'Confirm payment':premium.active?'Extend your pass':'Choose your plan'}</Text>
      {config?.mode==='test' && <Text style={s.tag}>TEST MODE</Text>}
    </View>
    {reference ? <>
      <Text style={s.muted}>Checking your Paystack payment. You can verify again without paying twice.</Text>
      <Pressable disabled={busy} accessibilityRole="button" style={s.pay} onPress={()=>void verify()}>
        <Text style={s.cta}>{busy?'Verifying…':'Verify payment'}</Text>
      </Pressable>
      <Pressable disabled={busy} onPress={()=>void AsyncStorage.removeItem(key).then(()=>{setReference('');setError('');}).catch(()=>setError('Try again.'))}>
        <Text style={[s.muted,{textAlign:'center',padding:12}]}>I cancelled without paying</Text>
      </Pressable>
    </> : !config || !ready ? (!error && <ActivityIndicator color="#ff934e"/>) :
      !config.enabled ? <Text style={s.muted}>Plans are temporarily unavailable.</Text> :
      blocked ? <Text style={s.muted}>Development checkout requires Paystack test mode.</Text> : <>
      {(['monthly','annual'] as const).map(value=>{
        const selected = period===value;
        const annual = value==='annual';
        return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected}} disabled={busy}
          key={value} onPress={()=>setPeriod(value)} style={[s.plan,selected && s.selected]}>
          <Ionicons name={selected?'radio-button-on':'radio-button-off'} size={22} color={selected?'#ff9053':'#9896a7'}/>
          <View style={{flex:1}}>
            <Text style={s.planTitle}>{annual?'Annual':'Monthly'}</Text>
            <Text style={annual && savings ? s.save : s.muted}>{annual && savings ? 'Save '+price(savings) : annual?'12 months':'1 month'}</Text>
          </View>
          <Text style={s.amount}>{price(annual?config.annual_amount:config.monthly_amount)}</Text>
        </Pressable>;
      })}
      <Pressable accessibilityRole="button" disabled={busy || !premium.status} onPress={()=>void checkout()}
        style={({pressed})=>({opacity:pressed || busy || !premium.status ? 0.6 : 1})}>
        <LinearGradient colors={['#ffb85b','#ff7944']} start={{x:0,y:0}} end={{x:1,y:1}} style={s.pay}>
          <Text style={s.cta}>{busy?'Opening Paystack…':!premium.status?'Checking membership…':'Continue with '+(period==='annual'?'annual':'monthly')}</Text>
          <Ionicons name="arrow-forward" size={20} color="#231407"/>
        </LinearGradient>
      </Pressable>
      <Text style={[s.muted,{textAlign:'center'}]}>Paystack  ·  One payment  ·  No automatic renewal</Text>
    </>}
    {!!error && <Text accessibilityRole="alert" style={{color:'#ff9c90'}}>{error}</Text>}
  </View>;
}
const s=StyleSheet.create({
  line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8},
  title:{fontSize:21,fontWeight:'800',color:'#fff'},
  tag:{backgroundColor:'#35291e',color:'#ffc283',padding:7,borderRadius:8,fontWeight:'800',fontSize:10,letterSpacing:1},
  plan:{flexDirection:'row',alignItems:'center',gap:12,padding:16,borderRadius:18,borderWidth:1,borderColor:'#383743',backgroundColor:'#1c1c25'},
  selected:{backgroundColor:'#30211e',borderColor:'#ff915c'},
  planTitle:{color:'white',fontSize:17,fontWeight:'700'},
  muted:{color:'#bdb9c6',fontSize:13,lineHeight:20},
  save:{color:'#95ecc2',fontSize:13,lineHeight:20,fontWeight:'600'},
  amount:{color:'#fff',fontSize:20,fontWeight:'800',letterSpacing:-0.6,flexShrink:1},
  pay:{minHeight:54,borderRadius:27,backgroundColor:'#ffa452',alignItems:'center',justifyContent:'center',gap:10,flexDirection:'row'},
  cta:{fontWeight:'800',fontSize:16,color:'#241304'},
});
