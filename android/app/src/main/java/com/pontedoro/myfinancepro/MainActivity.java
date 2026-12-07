package com.pontedoro.myfinancepro;

import android.content.Context;
import android.graphics.Color;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private boolean printBridgeRegistered = false;
    private WebView activePrintWebView = null;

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

    @Override
    public void onDestroy() {
        if (activePrintWebView != null) {
            activePrintWebView.destroy();
            activePrintWebView = null;
        }
        super.onDestroy();
    }

    private void applyWebViewDefaults() {
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#020617"));
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);
            if (!printBridgeRegistered) {
                webView.addJavascriptInterface(new AndroidPrintBridge(), "MyFinanceAndroidPrint");
                printBridgeRegistered = true;
            }
        }
    }

    private class AndroidPrintBridge {
        @JavascriptInterface
        public void printHtml(final String html, final String jobName) {
            runOnUiThread(() -> {
                try {
                    PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (printManager == null) return;

                    if (activePrintWebView != null) {
                        activePrintWebView.destroy();
                        activePrintWebView = null;
                    }

                    final WebView printWebView = new WebView(MainActivity.this);
                    activePrintWebView = printWebView;
                    WebSettings ws = printWebView.getSettings();
                    ws.setJavaScriptEnabled(false);
                    ws.setAllowFileAccess(false);
                    ws.setAllowContentAccess(false);

                    final String safeJobName = (jobName != null && !jobName.trim().isEmpty())
                        ? jobName.trim()
                        : "MyFinance Pro";

                    printWebView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJobName);
                            PrintAttributes attrs = new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                .build();
                            printManager.print(safeJobName, adapter, attrs);
                        }
                    });

                    printWebView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void printCurrentPage(final String jobName) {
            runOnUiThread(() -> {
                try {
                    if (bridge == null || bridge.getWebView() == null) return;
                    PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (printManager == null) return;

                    String safeJobName = (jobName != null && !jobName.trim().isEmpty())
                        ? jobName.trim()
                        : "MyFinance Pro";
                    PrintDocumentAdapter adapter = bridge.getWebView().createPrintDocumentAdapter(safeJobName);
                    PrintAttributes attrs = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build();
                    printManager.print(safeJobName, adapter, attrs);
                } catch (Exception ignored) {
                }
            });
        }
    }
}
