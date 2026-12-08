package in.asif.jobagent;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/** Opens a job page in an in-app WebView with an Auto-fill button. Never submits anything. */
@CapacitorPlugin(name = "JobBrowser")
public class JobBrowserPlugin extends Plugin {
    static final String PREFS = "jobagent";

    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) { call.reject("Invalid URL"); return; }
        Intent i = new Intent(getContext(), JobBrowserActivity.class);
        i.putExtra("url", url);
        i.putExtra("script", call.getString("script", ""));
        i.putExtra("fields", call.getString("fields", "[]"));
        i.putExtra("title", call.getString("title", ""));
        startActivityForResult(call, i, "onBrowserClosed");
    }

    @ActivityCallback
    private void onBrowserClosed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        Intent d = result.getData();
        r.put("filled", d != null ? d.getIntExtra("filled", 0) : 0);
        r.put("lastUrl", d != null ? d.getStringExtra("lastUrl") : null);
        call.resolve(r);
    }

    @PluginMethod
    public void saveCv(PluginCall call) {
        try {
            String b64 = call.getString("base64");
            String name = call.getString("name", "CV.pdf").replaceAll("[^A-Za-z0-9._ -]", "_");
            if (b64 == null) { call.reject("No data"); return; }
            File dir = new File(getContext().getFilesDir(), "cv");
            if (dir.exists()) { File[] old = dir.listFiles(); if (old != null) for (File f : old) f.delete(); } else dir.mkdirs();
            File out = new File(dir, name);
            try (FileOutputStream fo = new FileOutputStream(out)) { fo.write(Base64.decode(b64, Base64.DEFAULT)); }
            prefs().edit().putString("cvPath", out.getAbsolutePath()).apply();
            JSObject r = new JSObject(); r.put("name", name); call.resolve(r);
        } catch (Exception e) { call.reject("Could not save CV: " + e.getMessage()); }
    }

    @PluginMethod
    public void deleteCv(PluginCall call) {
        String p = prefs().getString("cvPath", null);
        if (p != null) new File(p).delete();
        prefs().edit().remove("cvPath").apply();
        call.resolve();
    }

    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
