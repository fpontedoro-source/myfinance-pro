package com.pontedoro.myfinancepro;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AndroidPrint")
public class AndroidPrintPlugin extends Plugin {

    private WebView activePrintWebView = null;
    private boolean jsBridgeAttached = false;

    @Override
    public void load() {
        super.load();
        attachPrintBridge();
    }

    public void attachPrintBridge() {
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }
        WebView webView = bridge.getWebView();
        WebSettings settings = webView.getSettings();
        settings.setTextZoom(100);
        if (!jsBridgeAttached) {
            webView.addJavascriptInterface(new AndroidPrintBridge(), "MyFinanceAndroidPrint");
            jsBridgeAttached = true;
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (activePrintWebView != null) {
            activePrintWebView.destroy();
            activePrintWebView = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void printHtml(PluginCall call) {
        String html = call.getString("html", "");
        String jobName = call.getString("jobName", "MyFinance Pro");
        if (html == null || html.trim().isEmpty()) {
            call.reject("Empty HTML content");
            return;
        }
        doPrintHtml(html, jobName);
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void printCurrentPage(PluginCall call) {
        String jobName = call.getString("jobName", "MyFinance Pro");
        doPrintCurrentPage(jobName);
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    private void doPrintHtml(final String html, final String jobName) {
        final Activity activity = getActivity();
        if (activity == null) return;

        activity.runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;

                if (activePrintWebView != null) {
                    activePrintWebView.destroy();
                    activePrintWebView = null;
                }

                final WebView printWebView = new WebView(activity);
                activePrintWebView = printWebView;
                WebSettings ws = printWebView.getSettings();
                ws.setJavaScriptEnabled(false);
                ws.setAllowFileAccess(false);
                ws.setAllowContentAccess(false);
                ws.setUseWideViewPort(true);
                ws.setLoadWithOverviewMode(true);
                printWebView.setBackgroundColor(Color.WHITE);

                // Provide explicit A4 pixel bounds so WebView lays out before PrintDocumentAdapter captures
                printWebView.measure(
                    View.MeasureSpec.makeMeasureSpec(794, View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(1123, View.MeasureSpec.EXACTLY)
                );
                printWebView.layout(0, 0, 794, 1123);

                final String safeJobName = (jobName != null && !jobName.trim().isEmpty())
                    ? jobName.trim()
                    : "MyFinance Pro";

                final boolean[] printTriggered = { false };

                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (printTriggered[0]) return;
                        printTriggered[0] = true;
                        view.post(() -> {
                            try {
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJobName);
                                PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                    .build();
                                printManager.print(safeJobName, adapter, attrs);
                            } catch (Exception ignored) {
                            }
                        });
                    }
                });

                printWebView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
            } catch (Exception ignored) {
            }
        });
    }

    private void doPrintCurrentPage(final String jobName) {
        final Activity activity = getActivity();
        if (activity == null || bridge == null || bridge.getWebView() == null) return;

        activity.runOnUiThread(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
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

    private class AndroidPrintBridge {
        @JavascriptInterface
        public void printHtml(final String html, final String jobName) {
            doPrintHtml(html, jobName);
        }

        @JavascriptInterface
        public void printCurrentPage(final String jobName) {
            doPrintCurrentPage(jobName);
        }
    }
}
