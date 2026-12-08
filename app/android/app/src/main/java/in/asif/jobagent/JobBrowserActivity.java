package in.asif.jobagent;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;

/** In-app job page browser. Auto-fill only types into fields; the user always reviews and taps Submit. */
public class JobBrowserActivity extends AppCompatActivity {
    private static final int FILE_REQ = 4711;
    private WebView web;
    private TextView titleView;
    private ProgressBar progress;
    private ValueCallback<Uri[]> fileCb;
    private String script = "";
    private JSONArray fields = new JSONArray();
    private int filledTotal = 0;

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String url = getIntent().getStringExtra("url");
        script = getIntent().getStringExtra("script");
        if (script == null) script = "";
        try { fields = new JSONArray(getIntent().getStringExtra("fields")); } catch (Exception ignored) {}

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0F3D5E"));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(4), dp(4), dp(4), dp(4));
        bar.setBackgroundColor(Color.parseColor("#0F3D5E"));
        Button close = barButton("✕");
        close.setOnClickListener(v -> finishWithResult());
        titleView = new TextView(this);
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(14);
        titleView.setSingleLine(true);
        titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titleView.setText(getIntent().getStringExtra("title"));
        Button fieldsBtn = barButton("Copy fields");
        fieldsBtn.setOnClickListener(v -> showFields());
        Button ext = barButton("↗");
        ext.setOnClickListener(v -> { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(web.getUrl()))); } catch (Exception ignored) {} });
        bar.addView(close, new LinearLayout.LayoutParams(dp(44), dp(44)));
        bar.addView(titleView, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(fieldsBtn, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(44)));
        bar.addView(ext, new LinearLayout.LayoutParams(dp(44), dp(44)));
        root.addView(bar);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.WHITE);
        web = new WebView(this);
        frame.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        Button fill = new Button(this);
        fill.setText("✨ Auto-fill");
        fill.setAllCaps(false);
        fill.setTextColor(Color.parseColor("#2A1D00"));
        fill.setTextSize(16);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#F2B33D"));
        bg.setCornerRadius(dp(28));
        fill.setBackground(bg);
        fill.setElevation(dp(6));
        fill.setPadding(dp(20), 0, dp(20), 0);
        FrameLayout.LayoutParams fp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(52), Gravity.BOTTOM | Gravity.END);
        fp.setMargins(dp(16), dp(16), dp(16), dp(20));
        fill.setOnClickListener(v -> runFill());
        frame.addView(fill, fp);
        root.addView(frame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);

        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets s = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            v.setPadding(s.left, s.top, s.right, s.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setSupportMultipleWindows(false);
        ws.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String u = req.getUrl().toString();
                if (u.startsWith("http://") || u.startsWith("https://")) return false;
                try {
                    Intent it = u.startsWith("intent:") ? Intent.parseUri(u, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                    startActivity(it);
                } catch (Exception e) { Toast.makeText(JobBrowserActivity.this, "Can't open this link here", Toast.LENGTH_SHORT).show(); }
                return true;
            }
            @Override
            public void onPageFinished(WebView view, String u) {
                String t = view.getTitle();
                titleView.setText(t != null && !t.isEmpty() ? t : u);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) { progress.setProgress(p); progress.setVisibility(p >= 100 ? View.INVISIBLE : View.VISIBLE); }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                String p = getSharedPreferences(JobBrowserPlugin.PREFS, MODE_PRIVATE).getString("cvPath", null);
                final File cv = p != null ? new File(p) : null;
                if (cv != null && cv.exists()) {
                    new AlertDialog.Builder(JobBrowserActivity.this)
                        .setTitle("Upload a file")
                        .setItems(new String[]{"Use my saved CV (" + cv.getName() + ")", "Choose another file…"}, (d, which) -> {
                            if (which == 0) {
                                Uri u = FileProvider.getUriForFile(JobBrowserActivity.this, getPackageName() + ".fileprovider", cv);
                                deliverFile(new Uri[]{u});
                            } else pickFile(params);
                        })
                        .setOnCancelListener(d -> deliverFile(null))
                        .show();
                } else pickFile(params);
                return true;
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { if (web.canGoBack()) web.goBack(); else finishWithResult(); }
        });

        web.loadUrl(url);
        Toast.makeText(this, "Tap Auto-fill, check every field, then tap Submit yourself.", Toast.LENGTH_LONG).show();
    }

    private Button barButton(String t) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(15);
        b.setBackgroundColor(Color.TRANSPARENT);
        b.setPadding(dp(8), 0, dp(8), 0);
        b.setMinWidth(0); b.setMinimumWidth(0);
        return b;
    }

    private void pickFile(WebChromeClient.FileChooserParams params) {
        try { startActivityForResult(params.createIntent(), FILE_REQ); }
        catch (Exception e) { deliverFile(null); }
    }

    private void deliverFile(Uri[] uris) { if (fileCb != null) { fileCb.onReceiveValue(uris); fileCb = null; } }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == FILE_REQ) deliverFile(WebChromeClient.FileChooserParams.parseResult(res, data));
    }

    private void runFill() {
        if (script.isEmpty()) { Toast.makeText(this, "Nothing to fill — add your profile first.", Toast.LENGTH_LONG).show(); return; }
        web.evaluateJavascript(script, value -> {
            int n = 0; String note = "";
            try {
                String s = value;
                if (s != null && s.startsWith("\"")) s = new JSONArray("[" + s + "]").getString(0);
                JSONObject o = new JSONObject(s);
                n = o.optInt("count", 0); note = o.optString("note", "");
            } catch (Exception ignored) {}
            filledTotal += n;
            String msg = n > 0 ? "Filled " + n + " field(s). Check them, then tap Submit yourself." :
                "No matching fields found here. Use “Copy fields” to paste manually.";
            if (!note.isEmpty()) msg += "\n" + note;
            Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
        });
    }

    private void showFields() {
        int n = fields.length();
        if (n == 0) { Toast.makeText(this, "Your profile is empty.", Toast.LENGTH_SHORT).show(); return; }
        String[] items = new String[n];
        for (int i = 0; i < n; i++) {
            JSONObject f = fields.optJSONObject(i);
            String v = f != null ? f.optString("value") : "";
            items[i] = (f != null ? f.optString("label") : "") + ":  " + (v.length() > 60 ? v.substring(0, 60) + "…" : v);
        }
        new AlertDialog.Builder(this)
            .setTitle("Tap a field to copy")
            .setItems(items, (d, which) -> {
                JSONObject f = fields.optJSONObject(which);
                if (f == null) return;
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText(f.optString("label"), f.optString("value")));
                Toast.makeText(this, f.optString("label") + " copied — long-press a field to paste", Toast.LENGTH_SHORT).show();
            })
            .setNegativeButton("Close", null)
            .show();
    }

    private void finishWithResult() {
        Intent r = new Intent();
        r.putExtra("filled", filledTotal);
        r.putExtra("lastUrl", web != null ? web.getUrl() : null);
        setResult(RESULT_OK, r);
        finish();
    }

    @Override
    protected void onDestroy() { if (web != null) { web.stopLoading(); web.destroy(); } super.onDestroy(); }
}
