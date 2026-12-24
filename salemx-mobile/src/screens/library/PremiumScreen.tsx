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
 return <Screen>
  <Text style={styles.title}>SalemX Premium</Text>
  <View style={styles.card}>
    <Text style={styles.accent}>{premium.active ? "✦ Premium active" : "Listen without ads"}</Text>
    <Text style={styles.copy}>Enjoy ad-free music and Reels, original audio quality and offline music on mobile.</Text>
    {premium.active && premium.status?.expires_at && <Text style={styles.copy}>
      {google ? "Google Play" : "Paystack"} · Access until {new Date(premium.status.expires_at).toLocaleString()}
      {premium.status.auto_renew ? " · Auto-renew on" : " · Manual renewal"}
    </Text>}
  </View>
  {Platform.OS !== "web" && <Downloads />}
  {auth.status !== "authenticated" ? <Text style={styles.copy}>
    {auth.offlineOwner ? "Offline access only. Reconnect and sign in to refresh Premium." : "Sign in to view your plans."}
  </Text> : <>
    {direct && !google && <PaystackPremiumOptions key={auth.user?.id} />}
    {!direct && Platform.OS === "android" && <>
 {!configured&&<Text style={styles.copy}>Plans are not on sale yet. Prices will appear here after they are configured in Google Play.</Text>}
 {Platform.OS!=='android'?<Text style={styles.copy}>Subscriptions are available through the Android app.</Text>:!premium.nativeAvailable&&<Text style={styles.copy}>Google Play billing requires the updated Android build installed through Google Play.</Text>}
 {(['monthly','annual'] as const).map(period=>{const id=period==='monthly'?premium.config?.monthly_product:premium.config?.annual_product;const product=premium.products.find(item=>item.id===id);return <View key={period} style={styles.card}><Text style={styles.title}>{period==='monthly'?'Monthly':'Annual'}</Text><Text style={styles.copy}>{product?.displayPrice??'Price not configured'}</Text><Pressable accessibilityRole="button" disabled={!configured||!product||!premium.nativeAvailable||premium.busy||premium.active} style={[styles.button,(!configured||!product||premium.active)&&{opacity:0.4}]} onPress={()=>{if(id)void premium.buy(id)}}><Text style={styles.accent}>Subscribe {period==='monthly'?'monthly':'annually'}</Text></Pressable></View>})}
 <Text style={styles.copy}>Google Play subscriptions renew automatically unless canceled in Google Play. The Google Play purchase screen shows your price, billing period and renewal terms before you confirm.</Text>
 <Pressable accessibilityRole="button" disabled={!premium.nativeAvailable||premium.busy} style={styles.button} onPress={()=>void premium.restore()}><Text style={styles.accent}>Restore purchases</Text></Pressable>
    </>}
    {(!direct && Platform.OS === "android" && !premium.active || google) &&
      <Pressable accessibilityRole="button" style={styles.button} onPress={()=>void Linking.openURL('https://play.google.com/store/account/subscriptions').catch(()=>{})}>
        <Text style={styles.accent}>Manage in Google Play</Text>
      </Pressable>}
    {premium.active && premium.status?.provider === "paystack" &&
      <Text style={styles.copy}>Prepaid access. Renew manually through Paystack.</Text>}
 <Pressable accessibilityRole="button" disabled={premium.busy} style={styles.button} onPress={()=>void premium.refresh()}><Text style={styles.accent}>Refresh status</Text></Pressable>
 </>}{premium.busy&&<ActivityIndicator color={colors.primaryOrange}/>} {!!premium.error&&<Text accessibilityRole="alert" style={styles.error}>{premium.error}</Text>}
 </Screen>}
const styles=StyleSheet.create({title:{color:colors.textPrimary,fontSize:22,fontWeight:'800'},copy:{color:colors.textSecondary,lineHeight:21,marginVertical:8},card:{backgroundColor:colors.nightshade,padding:16,borderRadius:10,marginVertical:10},button:{backgroundColor:colors.surfaceElevated,borderRadius:10,padding:12,minHeight:44,justifyContent:'center',marginVertical:6},accent:{color:colors.primaryOrange,fontWeight:'700'},error:{color:colors.error}});
