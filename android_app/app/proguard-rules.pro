# Mantener interfaz JavaScript expuesta al WebView
-keepclassmembers class com.horasmedicas.app.MainActivity$WebAppBridge {
    @android.webkit.JavascriptInterface <methods>;
}
