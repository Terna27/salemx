import {useRef} from "react";
import {ActivityIndicator, Modal, Pressable, Text, View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {WebView} from "react-native-webview";
import {colors} from "../../theme";
import {env} from "../../config/env";
import {checkoutNavigation} from "../../utils/checkoutNavigation";

export function PaymentWindow({url, onFinish}: {url:string; onFinish:()=>void}) {
  const done = useRef(false);
  const browser = useRef<WebView>(null);
  function finish() {
    if (done.current) return;
    done.current = true;
    onFinish();
  }
  function allow(next:string) {
    if (done.current) return false;
    const action = checkoutNavigation(next,env.apiUrl);
    if (action === "verify" || action === "close") finish();
    return action === "continue";
  }
  return <Modal visible presentationStyle="fullScreen" animationType="slide" onRequestClose={finish}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.darkCharcoal}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:18}}>
        <Text style={{fontWeight:"800",color:colors.textPrimary}}>SalemX  ·  Paystack</Text>
        <Pressable accessibilityRole="button" onPress={finish} style={{paddingVertical:16,paddingLeft:12}}>
          <Text style={{color:colors.accentTurquoise,fontWeight:"700"}}>Close</Text>
        </Pressable>
      </View>
      <WebView ref={browser} source={{uri:url}} incognito cacheEnabled={false}
        startInLoadingState renderLoading={()=> <ActivityIndicator color={colors.accentTurquoise} />}
        allowFileAccess={false} mixedContentMode="never" javaScriptCanOpenWindowsAutomatically={false}
        originWhitelist={["*"]} onShouldStartLoadWithRequest={request=>allow(request.url)}
        onOpenWindow={()=>{}}
        onLoadStart={({nativeEvent})=>{
          if (!allow(nativeEvent.url)) browser.current?.stopLoading();
        }}
        onNavigationStateChange={state=>{
          if (!allow(state.url)) browser.current?.stopLoading();
        }}
        onError={finish} onRenderProcessGone={finish}
      />
    </SafeAreaView>
  </Modal>;
}
