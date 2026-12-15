import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import { Button } from "@/components/ui";
import { config } from "@/config";
import { useI18n } from "@/lib/i18n";
import { lxc } from "@/lib/lxc";
import { space } from "@/theme";

const XTERM = "https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0";
const FIT = "https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0.10.0";

// The terminal gateway only accepts WebSockets whose Origin is the portal, so the page runs in a
// WebView that presents the portal's origin. The single-use ticket comes from the portal API.
function terminalHtml(ticket: string, wsUrl: string) {
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="${XTERM}/css/xterm.css">
<style>html,body{margin:0;height:100%;background:#0d1117}#t{position:absolute;inset:6px}</style>
<script src="${XTERM}/lib/xterm.js"></script><script src="${FIT}/lib/addon-fit.js"></script>
</head><body><div id="t"></div><script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
var term=new Terminal({cursorBlink:true,fontSize:13,fontFamily:"Menlo, monospace",theme:{background:"#0d1117",foreground:"#e6edf3"},scrollback:5000});
var fit=new FitAddon.FitAddon();term.loadAddon(fit);term.open(document.getElementById("t"));fit.fit();
var ws=new WebSocket(${JSON.stringify(wsUrl)},${JSON.stringify(ticket)});
function send(o){if(ws.readyState===1)ws.send(JSON.stringify(o));}
function resize(){try{fit.fit();}catch(e){}send({type:"resize",cols:term.cols,rows:term.rows});}
ws.onopen=function(){post({type:"open"});resize();term.focus();};
ws.onmessage=function(e){try{var m=JSON.parse(e.data);if(m.type==="output")term.write(m.data);else if(m.type==="exit"){post({type:"closed"});}}catch(_){term.write(String(e.data));}};
ws.onclose=function(){post({type:"closed"});term.write("\\r\\n\\x1b[90m[session closed]\\x1b[0m\\r\\n");};
ws.onerror=function(){post({type:"error"});};
term.onData(function(d){send({type:"input",data:d});});
window.addEventListener("resize",resize);
window.khSend=function(d){send({type:"input",data:d});term.focus();};
window.khFocus=function(){term.focus();};
</script></body></html>`;
}

const keysRow: Array<{ label: string; data: string }> = [
  { label: "Esc", data: "\u001b" },
  { label: "Tab", data: "\t" },
  { label: "Ctrl+C", data: "\u0003" },
  { label: "Ctrl+D", data: "\u0004" },
  { label: "Ctrl+Z", data: "\u001a" },
  { label: "←", data: "\u001b[D" },
  { label: "↑", data: "\u001b[A" },
  { label: "↓", data: "\u001b[B" },
  { label: "→", data: "\u001b[C" },
  { label: "|", data: "|" },
  { label: "~", data: "~" },
  { label: "/", data: "/" },
  { label: "-", data: "-" },
];

export default function Terminal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView<object>>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [state, setState] = useState<"connecting" | "open" | "closed" | "error">("connecting");
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setState("connecting");
    setError(null);
    setTicket(null);
    try {
      const result = await lxc<{ ticket: string }>(`/api/instances/${encodeURIComponent(id)}/terminal-ticket`, { method: "POST", body: {} });
      setTicket(result.ticket);
    } catch (cause) {
      setState("error");
      setError(cause instanceof Error ? cause.message : "Unable to open the terminal.");
    }
  }, [id]);

  useEffect(() => {
    void connect();
  }, [connect]);

  const html = useMemo(() => {
    if (!ticket) return null;
    const ws = `${config.lxcUrl.replace(/^http/, "ws")}/terminal-ws`;
    return terminalHtml(ticket, ws);
  }, [ticket]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { type: string };
      if (message.type === "open") setState("open");
      if (message.type === "closed") setState((current) => (current === "error" ? current : "closed"));
      if (message.type === "error") {
        setState("error");
        setError("The terminal connection failed. Another terminal may already be open on this server.");
      }
    } catch {
      // Not ours.
    }
  };

  const send = (data: string) => web.current?.injectJavaScript(`window.khSend && window.khSend(${JSON.stringify(data)}); true;`);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#0d1117" }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}>
      {html ? (
        <WebView<object>
          ref={web}
          originWhitelist={["*"]}
          source={{ html, baseUrl: config.lxcUrl }}
          onMessage={onMessage}
          style={{ flex: 1, backgroundColor: "#0d1117" }}
          keyboardDisplayRequiresUserAction={false}
          hideKeyboardAccessoryView
          setSupportMultipleWindows={false}
          automaticallyAdjustContentInsets={false}
          bounces={false}
          overScrollMode="never"
        />
      ) : <View style={{ flex: 1 }} />}
      {state !== "open" ? (
        <View style={styles.overlay} pointerEvents="box-none">
          <Text style={styles.overlayText}>
            {state === "connecting" ? t("Connecting to the server…") : state === "closed" ? t("The terminal session ended.") : t(error || "Unable to open the terminal.")}
          </Text>
          {state === "closed" || state === "error" ? <Button compact label={t("Reconnect")} onPress={connect} /> : null}
        </View>
      ) : null}
      <View style={[styles.keys, { paddingBottom: Math.max(insets.bottom, 6) }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 6, paddingHorizontal: space.sm }}>
          {keysRow.map((key) => (
            <Pressable key={key.label} onPress={() => send(key.data)} style={({ pressed }) => [styles.key, pressed && { opacity: 0.6 }]}>
              <Text style={styles.keyText}>{key.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 60, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  overlayText: { color: "#c9d1d9", textAlign: "center", fontSize: 14 },
  keys: { backgroundColor: "#161b22", paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#30363d" },
  key: { backgroundColor: "#21262d", borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8, minWidth: 40, alignItems: "center" },
  keyText: { color: "#e6edf3", fontSize: 13, fontWeight: "600" },
});
