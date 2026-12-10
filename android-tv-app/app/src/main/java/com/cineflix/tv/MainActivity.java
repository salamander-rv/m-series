package com.cineflix.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/**
 * M-Series — OpenWrt Home Cinema (Android TV / Google TV / Fire TV Client)
 *
 * Connects to your OpenWrt router's M-Series Home NAS (e.g. http://192.168.8.1:8090/),
 * auto-enables 10-foot Smart TV D-Pad Mode, supports native fullscreen HTML5 video,
 * file uploads to the router drive, and 1-click VLC/MX Player intent:// handoff.
 *
 * Press the TV Remote MENU key (or Long-Press BACK) anytime to change your Router IP.
 */
public class MainActivity extends Activity {

    private static final String PREFS_NAME = "cineflix_tv_prefs";
    private static final String KEY_ROUTER_URL = "router_url";
    private static final String DEFAULT_ROUTER_URL = "http://192.168.8.1:8090/";
    private static final int FILE_CHOOSER_REQ = 1001;

    private FrameLayout rootContainer;
    private WebView webView;
    private View customFullscreenView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private ValueCallback<Uri[]> filePathCallback;
    private SharedPreferences prefs;
    private long lastBackPressMs = 0L;
    private boolean backLongPressed = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#070709"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070709"));
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);

        rootContainer.addView(
            webView,
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        );
        setContentView(rootContainer);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUserAgentString(settings.getUserAgentString() + " Android TV CineFlixTV/1.0");

        webView.setWebViewClient(new CineFlixWebViewClient(this));
        webView.setWebChromeClient(new CineFlixWebChromeClient(this));

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new BackInvokedHandler(this)
            );
        }

        if (!prefs.contains(KEY_ROUTER_URL)) {
            showRouterUrlDialog(
                "Enter your OpenWrt Router URL (make sure your TV is on the same Wi-Fi):"
            );
        } else {
            loadRouterUrl(getSavedRouterUrl());
        }
    }

    private void hideSystemUI() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        );
    }

    String getSavedRouterUrl() {
        return prefs.getString(KEY_ROUTER_URL, DEFAULT_ROUTER_URL);
    }

    void loadRouterUrl(String rawUrl) {
        String clean = rawUrl.trim();
        if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
            clean = "http://" + clean;
        }
        prefs.edit().putString(KEY_ROUTER_URL, clean).apply();
        webView.loadUrl(clean);
        webView.requestFocus();
    }

    void enterFullscreenVideo(View view, WebChromeClient.CustomViewCallback callback) {
        if (customFullscreenView != null) {
            callback.onCustomViewHidden();
            return;
        }
        customFullscreenView = view;
        customViewCallback = callback;
        rootContainer.addView(
            view,
            new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        );
        webView.setVisibility(View.GONE);
        hideSystemUI();
    }

    void exitFullscreenVideo() {
        if (customFullscreenView != null) {
            rootContainer.removeView(customFullscreenView);
            customFullscreenView = null;
        }
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        webView.setVisibility(View.VISIBLE);
    }

    boolean openFilePicker(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
        }
        filePathCallback = callback;
        try {
            Intent intent = params.createIntent();
            startActivityForResult(intent, FILE_CHOOSER_REQ);
            return true;
        } catch (Exception e) {
            filePathCallback = null;
            Toast.makeText(this, "Cannot open file picker on this device", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    void showOfflineHelpPage(String failingUrl, String errorDesc) {
        String html = "<!DOCTYPE html><html><head><meta charset='utf-8'>"
            + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>"
            + "body{margin:0;background:#070709;color:#f5f6fa;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:32px;box-sizing:border-box}"
            + ".card{max-width:640px;background:#101118;border:1px solid rgba(255,183,3,.3);border-radius:16px;padding:32px}"
            + "h1{margin:0 0 8px;font-size:28px;color:#ffb703} p{color:#a4a6b5;line-height:1.6}"
            + "code{background:rgba(255,255,255,.08);padding:3px 7px;border-radius:5px;color:#ffb703}"
            + ".err{background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);padding:12px 14px;border-radius:10px;color:#fca5a5;margin:16px 0;font-size:14px}"
            + "ul{color:#d1d5db;line-height:1.7;padding-left:20px}"
            + ".hint{margin-top:20px;font-size:14px;color:#ffb703;font-weight:700}"
            + "</style></head><body><div class='card'>"
            + "<h1>M-Series &mdash; Connect to OpenWrt Router</h1>"
            + "<div class='err'>Could not reach <strong>" + escapeHtml(failingUrl) + "</strong><br>(" + escapeHtml(errorDesc) + ")</div>"
            + "<p>Check these 3 things on your home network:</p>"
            + "<ul>"
            + "<li>Your TV and OpenWrt router are on the same home Wi-Fi / LAN.</li>"
            + "<li>Your USB HDD is mounted at <code>/mnt/sda1</code> and CineFlix server is running (port <code>8090</code> for Python NAS or <code>8088</code> for lighttpd WebDAV).</li>"
            + "<li>The router IP matches your LAN gateway (usually <code>http://192.168.1.1:8090/</code>).</li>"
            + "</ul>"
            + "<div class='hint'>Press MENU on your TV remote (or hold BACK) to change the Router URL or retry.</div>"
            + "</div></body></html>";
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
        showRouterUrlDialog("Could not reach " + failingUrl + ". Update your OpenWrt Router URL or retry:");
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    void showRouterUrlDialog(String message) {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        layout.setPadding(pad, pad / 2, pad, 0);

        TextView hint = new TextView(this);
        hint.setText("Examples:\n• Python NAS: http://192.168.1.1:8090/\n• WebDAV: http://192.168.1.1:8088/");
        hint.setTextSize(13f);
        hint.setPadding(0, 0, 0, pad / 2);
        layout.addView(hint);

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(getSavedRouterUrl());
        input.setSelection(input.getText().length());
        layout.addView(input);

        new AlertDialog.Builder(this)
            .setTitle("OpenWrt Router URL")
            .setMessage(message)
            .setView(layout)
            .setPositiveButton("Connect", new ConnectClickListener(this, input, false))
            .setNeutralButton("Use :8088 (WebDAV)", new ConnectClickListener(this, input, true))
            .setNegativeButton("Cancel", null)
            .show();
    }

    void handleBackAfterJsCheck(String value) {
        if ("\"CLOSED\"".equals(value) || "\"SCROLLED_TOP\"".equals(value)) {
            return;
        }
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            long now = System.currentTimeMillis();
            if (now - lastBackPressMs < 2200L) {
                finish();
            } else {
                lastBackPressMs = now;
                Toast.makeText(
                    this,
                    "Press BACK again to exit M-Series · Hold BACK or press MENU for Router Settings",
                    Toast.LENGTH_SHORT
                ).show();
            }
        }
    }

    void triggerBackCheck() {
        if (customFullscreenView != null) {
            exitFullscreenVideo();
            return;
        }
        webView.evaluateJavascript(
            "(function(){"
                + "var open = document.querySelector('.player-modal.active, .modal-backdrop.active, .mobile-nav-overlay.active');"
                + "if(open){document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); return 'CLOSED';}"
                + "if(window.scrollY > 160){window.scrollTo({top:0,behavior:'auto'}); var hb=document.querySelector('.hero-slide.active-slide button'); if(hb) hb.focus({preventScroll:true}); return 'SCROLLED_TOP';}"
                + "return 'NONE';"
                + "})()",
            (ValueCallback) new BackCheckCallback(this)
        );
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        triggerBackCheck();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (dataString != null) {
                    results = new Uri[] { Uri.parse(dataString) };
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public boolean onKeyLongPress(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            backLongPressed = true;
            showRouterUrlDialog("Update your OpenWrt Router URL:");
            return true;
        }
        return super.onKeyLongPress(keyCode, event);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_MENU
                || keyCode == KeyEvent.KEYCODE_SETTINGS
                || keyCode == KeyEvent.KEYCODE_INFO) {
            showRouterUrlDialog("Update your OpenWrt Router URL:");
            return true;
        }

        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (event != null) {
                if (event.getRepeatCount() == 0) {
                    backLongPressed = false;
                }
                event.startTracking();
            }
            return true;
        }

        return super.onKeyDown(keyCode, event);
    }

    @Override
    public boolean onKeyUp(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (!backLongPressed && (event == null || !event.isCanceled())) {
                triggerBackCheck();
            }
            backLongPressed = false;
            return true;
        }
        return super.onKeyUp(keyCode, event);
    }

    static class CineFlixWebViewClient extends WebViewClient {
        private final MainActivity activity;

        CineFlixWebViewClient(MainActivity activity) {
            this.activity = activity;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request != null ? request.getUrl() : null;
            if (uri == null) return false;
            String url = uri.toString();

            if (url.startsWith("intent://")) {
                try {
                    Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                    intent.addCategory(Intent.CATEGORY_BROWSABLE);
                    intent.setComponent(null);
                    intent.setSelector(null);
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    activity.startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(
                        activity,
                        "Install VLC or MX Player on your TV to open external streams",
                        Toast.LENGTH_LONG
                    ).show();
                }
                return true;
            }
            return false;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request != null && request.isForMainFrame()) {
                String failing = request.getUrl() != null
                    ? request.getUrl().toString()
                    : activity.getSavedRouterUrl();
                String desc = error != null && error.getDescription() != null
                    ? error.getDescription().toString()
                    : "Router unreachable";
                activity.showOfflineHelpPage(failing, desc);
            }
        }
    }

    static class CineFlixWebChromeClient extends WebChromeClient {
        private final MainActivity activity;

        CineFlixWebChromeClient(MainActivity activity) {
            this.activity = activity;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            activity.enterFullscreenVideo(view, callback);
        }

        @Override
        public void onHideCustomView() {
            activity.exitFullscreenVideo();
        }

        @Override
        public boolean onShowFileChooser(
            WebView webView,
            ValueCallback<Uri[]> filePathCallback,
            FileChooserParams fileChooserParams
        ) {
            return activity.openFilePicker(filePathCallback, fileChooserParams);
        }
    }

    static class ConnectClickListener implements DialogInterface.OnClickListener {
        private final MainActivity activity;
        private final EditText input;
        private final boolean forceWebDavPort;

        ConnectClickListener(MainActivity activity, EditText input, boolean forceWebDavPort) {
            this.activity = activity;
            this.input = input;
            this.forceWebDavPort = forceWebDavPort;
        }

        @Override
        public void onClick(DialogInterface dialog, int which) {
            String entered = input.getText().toString().trim();
            if (forceWebDavPort) {
                String hostOnly = entered.replaceFirst(":\\d+/?$", "").replaceFirst("/+$", "");
                if (!hostOnly.startsWith("http://") && !hostOnly.startsWith("https://")) {
                    hostOnly = "http://192.168.1.1";
                }
                activity.loadRouterUrl(hostOnly + ":8088/");
            } else if (!entered.isEmpty()) {
                activity.loadRouterUrl(entered);
            }
        }
    }

    @SuppressWarnings("rawtypes")
    static class BackCheckCallback implements ValueCallback {
        private final MainActivity activity;

        BackCheckCallback(MainActivity activity) {
            this.activity = activity;
        }

        @Override
        public void onReceiveValue(Object value) {
            activity.handleBackAfterJsCheck(value != null ? String.valueOf(value) : null);
        }
    }

    static class BackInvokedHandler implements OnBackInvokedCallback {
        private final MainActivity activity;

        BackInvokedHandler(MainActivity activity) {
            this.activity = activity;
        }

        @Override
        public void onBackInvoked() {
            activity.triggerBackCheck();
        }
    }
}
