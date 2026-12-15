import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { config } from "@/config";
import { useIsDark } from "@/theme";

export type TurnstileHandle = { reset: () => void };

/**
 * Cloudflare Turnstile, the captcha that Supabase Auth asks for on email sign-in, sign-up and
 * recovery. The widget runs in a WebView that presents the dashboard's origin, which the site
 * key allows. A token is good for one request, so callers reset the widget after each attempt.
 */
export const Turnstile = forwardRef<TurnstileHandle, { onToken: (token: string | null) => void; language: string }>(function Turnstile(props, ref) {
  const web = useRef<WebView<object>>(null);
  const [height, setHeight] = useState(72);
  const dark = useIsDark();

  useImperativeHandle(ref, () => ({
    reset: () => {
      props.onToken(null);
      web.current?.injectJavaScript("window.khReset && window.khReset(); true;");
    },
  }));

  const html = useMemo(() => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}#w{display:flex;justify-content:center}</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=khLoad" async defer></script>
</head><body><div id="w"></div><script>
var id=null;
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function size(){post({type:"height",value:document.getElementById("w").scrollHeight});}
window.khLoad=function(){
  id=turnstile.render("#w",{sitekey:${JSON.stringify(config.turnstileSiteKey)},theme:${JSON.stringify(dark ? "dark" : "light")},language:${JSON.stringify(props.language)},size:"flexible",
    callback:function(t){post({type:"token",value:t});},
    "expired-callback":function(){post({type:"token",value:null});turnstile.reset(id);},
    "error-callback":function(){post({type:"token",value:null});}});
  setTimeout(size,400);setTimeout(size,1500);
};
window.khReset=function(){if(id!==null){turnstile.reset(id);}};
</script></body></html>`, [dark, props.language]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { type: string; value: unknown };
      if (message.type === "token") props.onToken(typeof message.value === "string" ? message.value : null);
      if (message.type === "height" && typeof message.value === "number" && message.value > 0) setHeight(Math.min(160, Math.max(65, message.value)));
    } catch {
      // Ignore anything that is not ours.
    }
  };

  return (
    <View style={{ height, overflow: "hidden", borderRadius: 8 }}>
      <WebView<object>
        ref={web}
        originWhitelist={["*"]}
        source={{ html, baseUrl: config.turnstileOrigin }}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        style={{ backgroundColor: "transparent" }}
        setSupportMultipleWindows={false}
        incognito={false}
      />
    </View>
  );
});
