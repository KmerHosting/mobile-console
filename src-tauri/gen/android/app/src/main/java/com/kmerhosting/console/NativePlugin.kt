// KmerHosting: the Kotlin side of the Rust `native` bridge. It does only what needs
// Android: the Turnstile security check that Supabase Auth asks for on email sign-in,
// and saving documents (invoices) to Downloads.
package com.kmerhosting.console

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

@InvokeArg
class CaptchaArgs {
  var siteKey: String = ""
  var baseUrl: String = "https://dash.kmerhosting.com/"
  var language: String = "en"
  var theme: String = "light"
}

@InvokeArg
class SaveArgs {
  var name: String = "kmerhosting-document.pdf"
  var mime: String = "application/pdf"
  var data: String = ""
}

@TauriPlugin
class NativePlugin(private val activity: Activity) : Plugin(activity) {
  companion object {
    private const val TAG = "KmerHosting"
  }

  /**
   * Shows Cloudflare Turnstile in a dialog. The page is loaded with the dashboard's address as
   * its base, a host the site key allows, so the widget accepts it. Answers with the token, or
   * fails with "cancelled" when the user closes the dialog.
   */
  @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
  @Command
  fun captcha(invoke: Invoke) {
    val args = invoke.parseArgs(CaptchaArgs::class.java)
    if (!args.baseUrl.startsWith("https://dash.kmerhosting.com/")) {
      invoke.reject("This security check is not for KmerHosting.")
      return
    }
    val key = args.siteKey.filter { it.isLetterOrDigit() || it == '_' || it == '-' }
    val theme = if (args.theme == "dark") "dark" else "light"
    val language = if (args.language == "fr") "fr" else "en"
    activity.runOnUiThread {
      val answered = AtomicBoolean(false)
      val web = WebView(activity)
      web.setBackgroundColor(Color.TRANSPARENT)
      web.settings.javaScriptEnabled = true
      web.settings.domStorageEnabled = true
      web.settings.setSupportMultipleWindows(false)
      CookieManager.getInstance().setAcceptCookie(true)
      CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)
      web.webViewClient = WebViewClient()
      web.webChromeClient = WebChromeClient()
      val frame = FrameLayout(activity)
      val density = activity.resources.displayMetrics.density
      frame.setPadding((12 * density).toInt(), (8 * density).toInt(), (12 * density).toInt(), 0)
      frame.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (150 * density).toInt()))

      val dark = theme == "dark" ||
        (activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
      val dialog = AlertDialog.Builder(activity, if (dark) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
        .setTitle(R.string.captcha_title)
        .setView(frame)
        .setNegativeButton(R.string.captcha_cancel, null)
        .create()

      web.addJavascriptInterface(object {
        @JavascriptInterface
        fun token(value: String) {
          if (value.isNotEmpty() && answered.compareAndSet(false, true)) {
            invoke.resolve(JSObject().put("token", value))
            activity.runOnUiThread { dialog.dismiss() }
          }
        }
      }, "KhNative")

      dialog.setOnDismissListener {
        if (answered.compareAndSet(false, true)) invoke.reject("cancelled", "cancelled")
        web.destroy()
      }

      val html = """<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;padding:0;background:transparent}#w{display:flex;justify-content:center;padding-top:6px}</style>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=khLoad" async defer></script>
</head><body><div id="w"></div><script>
window.khLoad=function(){turnstile.render("#w",{sitekey:"$key",theme:"$theme",language:"$language",size:"flexible",
callback:function(t){KhNative.token(t);},"expired-callback":function(){},"error-callback":function(){}});};
</script></body></html>"""
      web.loadDataWithBaseURL(args.baseUrl, html, "text/html", "utf-8", null)
      dialog.show()
    }
  }

  /** Saves a document to Downloads/KmerHosting and opens it with the user's PDF viewer. */
  @Command
  fun saveDocument(invoke: Invoke) {
    val args = invoke.parseArgs(SaveArgs::class.java)
    thread(name = "kh-save") {
      try {
        val bytes = Base64.decode(args.data, Base64.DEFAULT)
        val name = args.name.replace(Regex("[/\\\\:*?\"<>|]"), "_").ifBlank { "kmerhosting-document.pdf" }
        val folder = Environment.DIRECTORY_DOWNLOADS + "/KmerHosting"
        val values = ContentValues().apply {
          put(MediaStore.Downloads.DISPLAY_NAME, name)
          put(MediaStore.Downloads.MIME_TYPE, args.mime)
          put(MediaStore.Downloads.RELATIVE_PATH, folder)
          put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val resolver = activity.contentResolver
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
          ?: throw IllegalStateException("Unable to save this document.")
        resolver.openOutputStream(uri)?.use { it.write(bytes) } ?: throw IllegalStateException("Unable to save this document.")
        values.clear()
        values.put(MediaStore.Downloads.IS_PENDING, 0)
        resolver.update(uri, values, null, null)
        activity.runOnUiThread {
          try {
            activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, args.mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
          } catch (e: ActivityNotFoundException) {
            Log.i(TAG, "no viewer for ${args.mime}")
          }
        }
        invoke.resolve(JSObject().put("location", "$folder/$name"))
      } catch (e: Exception) {
        Log.w(TAG, "saveDocument: $e")
        invoke.reject(e.message ?: "Unable to save this document.")
      }
    }
  }
}
