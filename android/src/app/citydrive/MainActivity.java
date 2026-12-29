package app.citydrive;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.*;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shows the bundled page full screen and gives it GPS and a photo picker. */
public class MainActivity extends Activity {
    // Reserved by Google for in-app pages. GPS needs an https address; nothing is fetched from it.
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;
    private ValueCallback<Uri[]> fileCallback;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF101214);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " CityDriveApp");
        web.setWebViewClient(new WebViewClient() {
            // Maps, YouTube and the like open in their own apps
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                Uri to = Uri.parse(url);
                if (HOST.equals(to.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, to));
                } catch (ActivityNotFoundException | SecurityException e) { /* nothing here can open it */ }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String path = r.getUrl().getPath();
                if (path == null || path.length() < 2 || !HOST.equals(r.getUrl().getHost())) return null;
                String name = path.substring(1); // keeps the folder, as in fonts/
                String type = name.endsWith(".html") ? "text/html" : name.endsWith(".js") ? "text/javascript"
                        : name.endsWith(".jpg") ? "image/jpeg" : name.endsWith(".png") ? "image/png" : name.endsWith(".woff2") ? "font/woff2" : "application/json";
                try {
                    return new WebResourceResponse(type, "utf-8", getAssets().open(name));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (hasLocation()) { cb.invoke(origin, true, false); return; }
                geoOrigin = origin;
                geoCallback = cb;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(p.createIntent(), 2);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Device(), "Device"); // only the bundled page ever loads here
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** Lets the page show and open the apps on this device. */
    private class Device {
        @JavascriptInterface public String apps() {
            PackageManager pm = getPackageManager();
            JSONArray out = new JSONArray();
            List<ResolveInfo> found = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
            Collections.sort(found, new ResolveInfo.DisplayNameComparator(pm));
            for (ResolveInfo r : found) try {
                if (getPackageName().equals(r.activityInfo.packageName)) continue;
                Bitmap b = Bitmap.createBitmap(84, 84, Bitmap.Config.ARGB_8888);
                Drawable d = r.loadIcon(pm);
                d.setBounds(0, 0, 84, 84);
                d.draw(new Canvas(b));
                ByteArrayOutputStream png = new ByteArrayOutputStream();
                b.compress(Bitmap.CompressFormat.PNG, 100, png);
                out.put(new JSONObject().put("id", r.activityInfo.packageName).put("name", r.loadLabel(pm).toString())
                        .put("icon", Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP)));
            } catch (JSONException e) { /* leave this app out */ }
            return out.toString();
        }
        @JavascriptInterface public void open(String id) {
            Intent i = getPackageManager().getLaunchIntentForPackage(id);
            if (i != null) startActivity(i);
        }
    }

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (geoCallback != null) geoCallback.invoke(geoOrigin, hasLocation(), false);
        geoCallback = null;
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != 2 || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
