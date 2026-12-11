package io.github.arthur671.planets;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;

/**
 * Shows the planet simulation, which is a small web page stored inside the app.
 * The app has no internet permission: every request is answered from the app's own files
 * and anything else is refused.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";

    private WebView web;
    private String insetScript = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // only ever runs the app's own script, see the client below
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return answer(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost()); // never leave the app's own page
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(insetScript, null);
            }
        });

        web.setOnApplyWindowInsetsListener((view, insets) -> {
            tellPageAboutNotch(insets);
            return insets;
        });

        setContentView(web);
        hideBars();
        web.loadUrl(START);
    }

    /** Hands out files from assets/www and nothing else. */
    private WebResourceResponse answer(Uri url) {
        if (HOST.equals(url.getHost()) && url.getPath() != null && !url.getPath().contains("..")) {
            String path = url.getPath().equals("/") ? "/index.html" : url.getPath();
            try {
                return new WebResourceResponse(mimeType(path), "utf-8", getAssets().open("www" + path));
            } catch (IOException missing) {
                // fall through to "not found"
            }
        }
        WebResourceResponse none = new WebResourceResponse("text/plain", "utf-8",
                new ByteArrayInputStream(new byte[0]));
        none.setStatusCodeAndReasonPhrase(404, "Not Found");
        return none;
    }

    private static String mimeType(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html")) {
            return "text/html";
        } else if (p.endsWith(".js")) {
            return "text/javascript";
        } else if (p.endsWith(".css")) {
            return "text/css";
        } else if (p.endsWith(".png")) {
            return "image/png";
        }
        return "application/octet-stream";
    }

    /** Tells the page how much room a camera notch takes, so no button hides behind it. */
    private void tellPageAboutNotch(WindowInsets insets) {
        int left = 0, top = 0, right = 0, bottom = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Insets cut = insets.getInsets(WindowInsets.Type.displayCutout());
            left = cut.left;
            top = cut.top;
            right = cut.right;
            bottom = cut.bottom;
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            DisplayCutout cut = insets.getDisplayCutout();
            if (cut != null) {
                left = cut.getSafeInsetLeft();
                top = cut.getSafeInsetTop();
                right = cut.getSafeInsetRight();
                bottom = cut.getSafeInsetBottom();
            }
        }
        float density = getResources().getDisplayMetrics().density;
        insetScript = String.format(Locale.ROOT,
                "(function(e){if(!e)return;var s=e.style;s.setProperty('--il','%.1fpx');s.setProperty('--it','%.1fpx');"
                        + "s.setProperty('--ir','%.1fpx');s.setProperty('--ib','%.1fpx');"
                        + "window.dispatchEvent(new Event('resize'));})(document.documentElement)",
                left / density, top / density, right / density, bottom / density);
        web.evaluateJavascript(insetScript, null);
    }

    /** Full screen: hide the status and navigation bars; a swipe from the edge brings them back briefly. */
    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideBars();
        }
    }

    @Override
    protected void onPause() {
        web.onPause(); // stops the animation while the app is in the background
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
