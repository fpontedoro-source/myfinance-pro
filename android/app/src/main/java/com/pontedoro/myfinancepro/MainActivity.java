package com.pontedoro.myfinancepro;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.view.ViewParent;
import android.view.Window;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Ensure full-document WebView capture works for native Android PrintManager
        try {
            WebView.enableSlowWholeDocumentDraw();
        } catch (Throwable ignored) {
        }

        // Switch to dark AppTheme.NoActionBar before enabling edge-to-edge system bars
        setTheme(R.style.AppTheme_NoActionBar);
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

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyWebViewDefaults();
        }
    }

    private void applyWebViewDefaults() {
        int bgColor = Color.parseColor("#020617");
        Window window = getWindow();
        if (window != null) {
            View decor = window.getDecorView();
            decor.setBackgroundColor(bgColor);
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
            if (controller != null) {
                controller.setAppearanceLightStatusBars(false);
                controller.setAppearanceLightNavigationBars(false);
            }
        }
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setBackgroundColor(bgColor);
            ViewParent parent = webView.getParent();
            if (parent instanceof View) {
                ((View) parent).setBackgroundColor(bgColor);
            }
            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);
        }
    }
}
