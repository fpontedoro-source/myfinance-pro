# R8 / ProGuard optimization rules for MyFinance Pro (com.pontedoro.myfinancepro)

# Preserve annotations and WebView JavascriptInterface bridges
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class com.pontedoro.myfinancepro.AndroidPrintPlugin$AndroidPrintBridge {
    public *;
}

# Preserve MainActivity and custom Capacitor plugins
-keep class com.pontedoro.myfinancepro.MainActivity { *; }
-keep class com.pontedoro.myfinancepro.AndroidPrintPlugin { *; }

# Keep Capacitor plugin metadata & reflective callbacks
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public <methods>;
}
-keep public class * extends com.getcapacitor.Plugin { *; }
