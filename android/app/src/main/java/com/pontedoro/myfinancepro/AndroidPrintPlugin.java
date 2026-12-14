package com.pontedoro.myfinancepro;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

@CapacitorPlugin(name = "AndroidPrint")
public class AndroidPrintPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private WebView activePrintWebView = null;
    private boolean jsBridgeAttached = false;

    @Override
    public void load() {
        super.load();
        attachPrintBridge();
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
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
            webView.addJavascriptInterface(new AndroidPrintBridge(this), "MyFinanceAndroidPrint");
            jsBridgeAttached = true;
        }
    }

    @Override
    protected void handleOnDestroy() {
        cleanupActivePrintWebView();
        super.handleOnDestroy();
    }

    private void cleanupActivePrintWebView() {
        if (activePrintWebView != null) {
            try {
                ViewParent parent = activePrintWebView.getParent();
                if (parent instanceof ViewGroup) {
                    ((ViewGroup) parent).removeView(activePrintWebView);
                }
                activePrintWebView.stopLoading();
                activePrintWebView.destroy();
            } catch (Exception ignored) {
            }
            activePrintWebView = null;
        }
    }

    @PluginMethod
    public void printHtml(PluginCall call) {
        String html = call.getString("html", "");
        String jobName = call.getString("jobName", "MyFinance Pro");
        if (html == null || html.trim().isEmpty()) {
            call.reject("Empty HTML content");
            return;
        }
        doPrintHtml(html, jobName, call);
    }

    @PluginMethod
    public void printCurrentPage(PluginCall call) {
        String jobName = call.getString("jobName", "MyFinance Pro");
        doPrintCurrentPage(jobName, call);
    }

    private void doPrintHtml(final String html, final String jobName, final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            if (call != null) call.reject("Activity unavailable");
            return;
        }

        mainHandler.post(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    if (call != null) call.reject("PrintManager unavailable");
                    return;
                }

                cleanupActivePrintWebView();

                final WebView printWebView = new WebView(activity);
                activePrintWebView = printWebView;

                WebSettings ws = printWebView.getSettings();
                ws.setJavaScriptEnabled(false);
                ws.setAllowFileAccess(false);
                ws.setAllowContentAccess(false);
                ws.setUseWideViewPort(true);
                ws.setLoadWithOverviewMode(true);
                ws.setTextZoom(100);
                printWebView.setBackgroundColor(Color.WHITE);
                printWebView.setVisibility(View.INVISIBLE);
                printWebView.setAlpha(0f);
                printWebView.setTranslationX(-10000f);
                printWebView.setFocusable(false);
                printWebView.setClickable(false);

                // Attach off-screen to the Activity content view so Chromium WebView attaches, lays out, and paints cleanly
                View contentRoot = activity.findViewById(android.R.id.content);
                if (contentRoot instanceof ViewGroup) {
                    FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(794, 1123);
                    ((ViewGroup) contentRoot).addView(printWebView, 0, params);
                }

                final String safeJobName = (jobName != null && !jobName.trim().isEmpty())
                    ? jobName.trim()
                    : "MyFinance Pro";

                final boolean[] printTriggered = { false };

                printWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (printTriggered[0]) return;
                        printTriggered[0] = true;
                        mainHandler.postDelayed(() -> {
                            try {
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(safeJobName);
                                PrintAttributes attrs = new PrintAttributes.Builder()
                                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                    .build();
                                printManager.print(safeJobName, adapter, attrs);
                                if (call != null) {
                                    JSObject ret = new JSObject();
                                    ret.put("started", true);
                                    call.resolve(ret);
                                }
                            } catch (Exception err) {
                                if (call != null) {
                                    call.reject("Print failed: " + err.getMessage());
                                }
                            }
                        }, 150);
                    }
                });

                printWebView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
            } catch (Exception err) {
                if (call != null) {
                    call.reject("Print setup failed: " + err.getMessage());
                }
            }
        });
    }

    private void doPrintCurrentPage(final String jobName, final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null || bridge == null || bridge.getWebView() == null) {
            if (call != null) call.reject("WebView unavailable");
            return;
        }

        mainHandler.post(() -> {
            try {
                PrintManager printManager = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    if (call != null) call.reject("PrintManager unavailable");
                    return;
                }

                String safeJobName = (jobName != null && !jobName.trim().isEmpty())
                    ? jobName.trim()
                    : "MyFinance Pro";
                PrintDocumentAdapter adapter = bridge.getWebView().createPrintDocumentAdapter(safeJobName);
                PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .build();
                printManager.print(safeJobName, adapter, attrs);
                if (call != null) {
                    JSObject ret = new JSObject();
                    ret.put("started", true);
                    call.resolve(ret);
                }
            } catch (Exception err) {
                if (call != null) {
                    call.reject("Current page print failed: " + err.getMessage());
                }
            }
        });
    }

    public static class AndroidPrintBridge {
        private final WeakReference<AndroidPrintPlugin> pluginRef;

        public AndroidPrintBridge(AndroidPrintPlugin plugin) {
            this.pluginRef = new WeakReference<>(plugin);
        }

        @JavascriptInterface
        public void printHtml(final String html, final String jobName) {
            AndroidPrintPlugin plugin = pluginRef.get();
            if (plugin != null) {
                plugin.doPrintHtml(html, jobName, null);
            }
        }

        @JavascriptInterface
        public void printCurrentPage(final String jobName) {
            AndroidPrintPlugin plugin = pluginRef.get();
            if (plugin != null) {
                plugin.doPrintCurrentPage(jobName, null);
            }
        }
    }
}
