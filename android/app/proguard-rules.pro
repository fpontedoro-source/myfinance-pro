# R8 / ProGuard optimization rules for MyFinance Pro (com.pontedoro.myfinancepro)

# Preserve all classes & JavascriptInterface methods in the app package
-keep class com.pontedoro.myfinancepro.** { *; }
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Capacitor plugin metadata & reflective callbacks
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public <methods>;
}
-keep public class * extends com.getcapacitor.Plugin { *; }
