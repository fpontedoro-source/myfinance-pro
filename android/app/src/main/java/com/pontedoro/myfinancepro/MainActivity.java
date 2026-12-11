package com.pontedoro.myfinancepro;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        // Register native print plugin before super.onCreate() so it loads prior to WebView URL load
        registerPlugin(AndroidPrintPlugin.class);
        super.onCreate(savedInstanceState);
        applyWebViewDefaults();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyWebViewDefaults();
    }

    private void applyWebViewDefaults() {
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#020617"));
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);
        }
    }
}
