package io.github.kirato77.blocus;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Bitmap;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * The student's sites (Moodle, shared documents), behind Blocus's page and in front of it only while they log in.
 * This web view has no bridge: a site cannot reach the phone or the API key through it.
 */
@SuppressLint({ "SetJavaScriptEnabled", "ViewConstructor" })
class SitePanel extends LinearLayout {

    interface Loaded {
        void done(String error);
    }

    final WebView web;
    private final ViewGroup parent;
    private final TextView label;
    private Loaded loading;
    private String failure;
    private boolean started;
    private Runnable closed;
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            if (web.canGoBack()) web.goBack();
            else hide();
        }
    };

    SitePanel(Activity activity, ViewGroup parent, Runnable crashed) {
        super(activity);
        this.parent = parent;
        setOrientation(VERTICAL);
        setBackgroundColor(activity.getColor(R.color.fond));
        LinearLayout bar = new LinearLayout(activity);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int space = Math.round(12 * getResources().getDisplayMetrics().density);
        bar.setPadding(space, 0, space, 0);
        label = new TextView(activity);
        bar.addView(label, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1));
        Button done = new Button(activity);
        done.setText("Terminé");
        done.setOnClickListener(view -> hide());
        bar.addView(done);
        addView(bar, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        web = new WebView(activity);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(
            new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    return !"https".equals(request.getUrl().getScheme());
                }

                @Override
                public void onPageStarted(WebView view, String url, Bitmap icon) {
                    started = true;
                }

                @Override
                public void onPageFinished(WebView view, String url) {
                    // Android can say it again about the page before this one. A page that failed never starts.
                    if (!started && failure == null) return;
                    // « Back » must not lead to the site asked for before this one.
                    if (loading != null) view.clearHistory();
                    finish(failure);
                }

                @Override
                public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                    // Its error page is still to come: answering now would take the end of that one for the next site's.
                    if (request.isForMainFrame()) failure = String.valueOf(error.getDescription());
                }

                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    finish("la page s’est arrêtée");
                    crashed.run();
                    return true;
                }
            }
        );
        web.setDownloadListener((url, agent, disposition, type, length) -> finish("c’est un fichier, pas une page"));
        addView(web, new LayoutParams(LayoutParams.MATCH_PARENT, 0, 1));
        ViewCompat.setOnApplyWindowInsetsListener(this, (view, insets) -> {
            // Not the keyboard: Capacitor already takes its height off the whole window.
            Insets edges = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return insets;
        });
        ((ComponentActivity) activity).getOnBackPressedDispatcher().addCallback(back);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        parent.addView(this, 0, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    void load(String url, Loaded loaded) {
        finish("remplacé");
        loading = loaded;
        failure = null;
        // An address inside the page already open (« #… ») starts nothing: it finishes at once.
        started = url.contains("#") && url.split("#")[0].equals(String.valueOf(web.getUrl()).split("#")[0]);
        web.loadUrl(url);
    }

    private void finish(String error) {
        Loaded waiting = loading;
        loading = null;
        if (waiting != null) waiting.done(error);
    }

    void show(String host, Runnable closed) {
        this.closed = closed;
        label.setText("Connecte-toi sur " + host + ", puis touche « Terminé ».");
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        back.setEnabled(true);
        bringToFront();
        ViewCompat.requestApplyInsets(this);
        web.requestFocus();
    }

    private void hide() {
        if (closed == null) return;
        back.setEnabled(false);
        setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        // Blocus's page, the only other view here, comes back in front.
        parent.getChildAt(0).bringToFront();
        // The login must outlive the app.
        CookieManager.getInstance().flush();
        Runnable waiting = closed;
        closed = null;
        waiting.run();
    }

    void remove() {
        hide();
        finish("fermé");
        back.remove();
        parent.removeView(this);
        web.destroy();
    }
}
