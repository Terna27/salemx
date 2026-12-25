import {useEffect,useRef} from 'react';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {RootStackParamList} from '../../navigation/types';
import {musicHome} from '../../utils/premiumCheckout';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import {Downloads} from '../../components/premium/Downloads';
import {directCheckout} from '../../utils/premiumAccess';
import {PaystackPremiumOptions} from '../../components/premium/PaystackPremiumOptions';
import {ActivityIndicator,Linking,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {Screen} from '../../components/layout/Screen';
import {usePremium} from '../../context/PremiumContext';
import {useAuth} from '../../context/AuthContext';
import {colors} from '../../theme';
export function PremiumScreen() {
 const premium = usePremium();
 const auth = useAuth();
 const configured = premium.config?.enabled;
 const direct = directCheckout(Platform.OS, process.env.EXPO_PUBLIC_APP_DISTRIBUTION);
 const google = premium.active && premium.status?.provider === "google_play";
 const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
 const initialPurchase = useRef<number | null>(null);
 const redirected = useRef(false);
 function goHome() {
   if (!nav.isFocused() || redirected.current) return;
   redirected.current = true;
   nav.reset(musicHome());
 }
 useEffect(()=>{
   if (google && initialPurchase.current !== null && premium.purchaseVersion > initialPurchase.current) goHome();
 },[google,premium.purchaseVersion]);
 const member = premium.active;
 return <Screen backgroundColor={colors.darkCharcoal}>
  <LinearGradient colors={[colors.cardGraphite,colors.cardGraphiteElevated,colors.cardGraphiteSubtle]} start={{x:0,y:0}} end={{x:1,y:1}} style={hero.panel}>
    <View pointerEvents="none" accessible={false} style={hero.vinyl}>
      {Array.from({length:17},(_,i)=><View key={i} style={[hero.groove,{width:218-i*8,height:218-i*8}]}/>)}
      <LinearGradient colors={[colors.accentTurquoise,colors.accentCyan]} style={hero.label}>
        <View style={{width:12,height:12,borderRadius:6,backgroundColor:colors.darkCharcoal}}/>
      </LinearGradient>
    </View>
    <Text style={hero.word}>Salem<Text style={{color:colors.accentTurquoise}}>X</Text>   /   PREMIUM</Text>
    <Text style={hero.head}>{member?'Premium\nis yours.':'More music.\nZero ads.'}</Text>
    {member && premium.status?.expires_at ?
      <Text style={hero.sub}>{google?'Google Play':'Paystack'} · {premium.status.auto_renew?'Renews':'Valid until'} {new Date(premium.status.expires_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</Text>
      : <Text style={hero.sub}>Your music, uninterrupted.</Text>}
  </LinearGradient>
  <View style={hero.benefits}>
    {([['headset-outline','Ad-free music and Reels'],['cloud-download-outline','Offline listening on mobile'],['pulse-outline','Original audio quality']] as const).map(([icon,label])=>
      <View style={hero.row} key={label}>
        <Ionicons name={icon} size={21} color={colors.accentTurquoise}/>
        <Text style={hero.benefit}>{label}</Text>
        <Ionicons name="checkmark" size={18} color={colors.accentTurquoise}/>
      </View>)}
  </View>
  {Platform.OS !== "web" && (member || !!auth.offlineOwner || !premium.status) && <Downloads />}
  {auth.status !== "authenticated" ? <Text style={styles.copy}>
    {auth.offlineOwner ? "Offline access only. Reconnect and sign in to refresh Premium." : "Sign in to view your plans."}
  </Text> : <>
    {direct && !google && <PaystackPremiumOptions key={auth.user?.id} onPaid={goHome} />}
    {!direct && Platform.OS === "android" && <>
 {!configured&&<Text style={styles.copy}>Plans are not on sale yet. Prices will appear here after they are configured in Google Play.</Text>}
 {Platform.OS!=='android'?<Text style={styles.copy}>Subscriptions are available through the Android app.</Text>:!premium.nativeAvailable&&<Text style={styles.copy}>Google Play billing requires the updated Android build installed through Google Play.</Text>}
 {(['monthly','annual'] as const).map(period=>{const id=period==='monthly'?premium.config?.monthly_product:premium.config?.annual_product;const product=premium.products.find(item=>item.id===id);return <View key={period} style={styles.card}><Text style={styles.title}>{period==='monthly'?'Monthly':'Annual'}</Text><Text style={styles.copy}>{product?.displayPrice??'Price not configured'}</Text><Pressable accessibilityRole="button" disabled={!configured||!product||!premium.nativeAvailable||premium.busy||premium.active} style={[styles.button,(!configured||!product||premium.active)&&{opacity:0.4}]} onPress={()=>{if(id){initialPurchase.current=premium.purchaseVersion;void premium.buy(id)}}}><Text style={styles.accent}>Subscribe {period==='monthly'?'monthly':'annually'}</Text></Pressable></View>})}
 <Text style={styles.copy}>Google Play subscriptions renew automatically unless canceled in Google Play. The Google Play purchase screen shows your price, billing period and renewal terms before you confirm.</Text>
 <Pressable accessibilityRole="button" disabled={!premium.nativeAvailable||premium.busy} style={styles.button} onPress={()=>void premium.restore()}><Text style={styles.accent}>Restore purchases</Text></Pressable>
    </>}
    {(!direct && Platform.OS === "android" && !premium.active || google) &&
      <Pressable accessibilityRole="button" style={styles.button} onPress={()=>void Linking.openURL('https://play.google.com/store/account/subscriptions').catch(()=>{})}>
        <Text style={styles.accent}>Manage in Google Play</Text>
      </Pressable>}
    {premium.active && premium.status?.provider === "paystack" &&
      <Text style={styles.copy}>Prepaid access. Renew manually through Paystack.</Text>}
 {Platform.OS !== "web" && !member && !!premium.status && <Downloads />}
 <Pressable accessibilityRole="button" disabled={premium.busy} style={styles.button} onPress={()=>void premium.refresh()}><Text style={styles.accent}>Refresh status</Text></Pressable>
 </>}{premium.busy&&<ActivityIndicator color={colors.accentTurquoise}/>} {!!premium.error&&<Text accessibilityRole="alert" style={styles.error}>{premium.error}</Text>}
 </Screen>}
const styles=StyleSheet.create({title:{color:colors.textPrimary,fontSize:22,fontWeight:'800'},copy:{color:colors.textSecondary,lineHeight:21,marginVertical:8},card:{backgroundColor:colors.cardGraphite,padding:16,borderRadius:10,marginVertical:10},button:{backgroundColor:colors.cardGraphiteElevated,borderRadius:10,padding:12,minHeight:44,justifyContent:'center',marginVertical:6},accent:{color:colors.accentTurquoise,fontWeight:'700'},error:{color:colors.error}});

const hero=StyleSheet.create({
 panel:{borderWidth:1,borderColor:colors.cardBorderTurquoise,padding:22,minHeight:205,borderRadius:24,overflow:'hidden',justifyContent:'space-between',gap:18,marginVertical:8},
 vinyl:{width:230,height:230,borderRadius:115,position:'absolute',right:-96,top:-14,alignItems:'center',justifyContent:'center',backgroundColor:colors.darkCharcoal,transform:[{rotate:'-25deg'}]},
 groove:{position:'absolute',borderRadius:120,borderWidth:1,borderColor:colors.cardGraphite,borderTopColor:colors.cardBorderTurquoise,borderBottomColor:colors.accentCyanMuted},
 label:{height:72,width:72,borderRadius:36,alignItems:'center',justifyContent:'center'},
 word:{color:colors.textPrimary,fontWeight:'800',fontSize:12,letterSpacing:1.3},
 head:{fontWeight:'900',fontSize:35,lineHeight:38,letterSpacing:-1.4,color:colors.textPrimary,textShadowColor:colors.darkCharcoal,textShadowRadius:5},
 sub:{color:colors.textPrimary,fontWeight:'600',fontSize:14},
 benefits:{gap:13,paddingVertical:14,paddingHorizontal:6},
 row:{flexDirection:'row',alignItems:'center',gap:12},
 benefit:{color:colors.textPrimary,fontSize:15,fontWeight:'500',flex:1},
});
