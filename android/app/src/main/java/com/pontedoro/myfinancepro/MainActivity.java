package com.pontedoro.myfinancepro;

import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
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
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setTextZoom(100);
        }
    }
}
