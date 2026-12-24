package com.kelvindt.mytravel.app;

import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Locale;

public class MainActivity extends BridgeActivity {

    private int lastTopDp;
    private int lastRightDp;
    private int lastBottomDp;
    private int lastLeftDp;
    private volatile boolean webAppReady = false;
    private final Handler splashHandler = new Handler(Looper.getMainLooper());
    private final Runnable releaseSplash = () -> webAppReady = true;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !webAppReady);
        // shortcut: cap native splash at 1800ms so offline/WebView errors never hang launch
        splashHandler.postDelayed(releaseSplash, 1800L);

        super.onCreate(savedInstanceState);

        if (bridge != null && bridge.getWebView() != null) {
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    super.onPageCommitVisible(view, url);
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                        injectSafeAreaCss();
                    }
                }

                @Override
                public void onPageLoaded(WebView webView) {
                    super.onPageLoaded(webView);
                    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
                        injectSafeAreaCss();
                    }
                    if (!webAppReady) {
                        splashHandler.postDelayed(releaseSplash, 250L);
                    }
                }
            });
        }

        // Capacitor 8 SystemBars only injects --safe-area-inset-* on API 35+; bridge API < 35 here.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM && bridge != null && bridge.getWebView() != null) {
            View target = (View) bridge.getWebView().getParent();
            ViewCompat.setOnApplyWindowInsetsListener(target, (v, insets) -> {
                updateSafeAreaInsets(insets);
                return insets;
            });
            WindowInsetsCompat current = ViewCompat.getRootWindowInsets(target);
            if (current != null) {
                updateSafeAreaInsets(current);
            }
            ViewCompat.requestApplyInsets(target);
        }
    }

    @Override
    public void onDestroy() {
        splashHandler.removeCallbacks(releaseSplash);
        super.onDestroy();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM && bridge != null && bridge.getWebView() != null) {
            View target = (View) bridge.getWebView().getParent();
            WindowInsetsCompat current = ViewCompat.getRootWindowInsets(target);
            if (current != null) {
                updateSafeAreaInsets(current);
            }
        }
    }

    private void updateSafeAreaInsets(WindowInsetsCompat insets) {
        Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        float density = getResources().getDisplayMetrics().density;
        lastTopDp = (int) Math.ceil(safe.top / density);
        lastRightDp = (int) Math.ceil(safe.right / density);
        lastBottomDp = (int) Math.ceil(safe.bottom / density);
        lastLeftDp = (int) Math.ceil(safe.left / density);
        injectSafeAreaCss();
    }

    private void injectSafeAreaCss() {
        if (bridge == null || bridge.getWebView() == null) return;
        final String js = String.format(
            Locale.US,
            "try{var r=document.documentElement.style;"
                + "r.setProperty('--safe-area-inset-top','%dpx');"
                + "r.setProperty('--safe-area-inset-right','%dpx');"
                + "r.setProperty('--safe-area-inset-bottom','%dpx');"
                + "r.setProperty('--safe-area-inset-left','%dpx');}catch(e){}",
            lastTopDp,
            lastRightDp,
            lastBottomDp,
            lastLeftDp
        );
        bridge.executeOnMainThread(() -> {
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }
}
