package io.github.kirato77.blocus;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.MimeTypeMap;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONTokener;

/** What the page cannot do by itself: atomic writes, a safe place for the API key, files for other apps, the student's sites. */
@CapacitorPlugin(name = "Natif")
public class NatifPlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "blocus-cle-api";
    private static final String CIPHER = "AES/GCM/NoPadding";

    /** On disk before it takes the old file's place: a crash or an empty battery leaves the old file or the new one. */
    @PluginMethod
    public void write(PluginCall call) {
        File target = file(call);
        File next = new File(target.getPath() + ".tmp");
        try {
            target.getParentFile().mkdirs();
            try (FileOutputStream output = new FileOutputStream(next)) {
                output.write(call.getString("data", "").getBytes(StandardCharsets.UTF_8));
                output.getFD().sync();
            }
            if (!next.renameTo(target)) throw new IOException("remplacement impossible");
            call.resolve();
        } catch (IOException error) {
            next.delete();
            call.reject(error.getMessage(), error);
        }
    }

    /** Encrypted with a key that never leaves the Android Keystore. Any failure is reported: nothing is ever kept in clear. */
    @PluginMethod
    public void setKey(PluginCall call) {
        try {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
            generator.init(
                new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build()
            );
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.ENCRYPT_MODE, generator.generateKey());
            byte[] encrypted = cipher.doFinal(call.getString("value", "").getBytes(StandardCharsets.UTF_8));
            boolean saved = store()
                .edit()
                .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("value", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .commit();
            if (!saved) throw new IOException("écriture impossible");
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    @PluginMethod
    public void getKey(PluginCall call) {
        String value = store().getString("value", null);
        JSObject result = new JSObject();
        if (value == null) {
            call.resolve(result);
            return;
        }
        try {
            KeyStore keys = KeyStore.getInstance(KEYSTORE);
            keys.load(null);
            SecretKey key = (SecretKey) keys.getKey(ALIAS, null);
            if (key == null) throw new IOException("clé de chiffrement absente");
            Cipher cipher = Cipher.getInstance(CIPHER);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(store().getString("iv", ""), Base64.NO_WRAP)));
            result.put("value", new String(cipher.doFinal(Base64.decode(value, Base64.NO_WRAP)), StandardCharsets.UTF_8));
            call.resolve(result);
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    @PluginMethod
    public void removeKey(PluginCall call) {
        try {
            if (!store().edit().clear().commit()) throw new IOException("écriture impossible");
            KeyStore keys = KeyStore.getInstance(KEYSTORE);
            keys.load(null);
            keys.deleteEntry(ALIAS);
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    /** Word, PowerPoint, sound…: in the app the phone uses for them. */
    @PluginMethod
    public void open(PluginCall call) {
        File target = file(call);
        String name = target.getName();
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(name.lastIndexOf('.') + 1).toLowerCase());
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", target);
        try {
            getActivity().startActivity(
                new Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            );
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    /** The picture itself, for « Coller » in another app: a lasting copy of the file, readable by the app that pastes it. */
    @PluginMethod
    public void copyImage(PluginCall call) {
        try {
            ClipboardManager clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
            clipboard.setPrimaryClip(ClipData.newUri(getContext().getContentResolver(), "Énoncé", shared(call)));
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    /** The apps the student can open, by name; the ones that take a picture first, since a handwriting app is one of them. */
    @PluginMethod
    public void apps(PluginCall call) {
        PackageManager manager = getContext().getPackageManager();
        Set<String> takers = new HashSet<>();
        for (ResolveInfo info : manager.queryIntentActivities(new Intent(Intent.ACTION_SEND).setType("image/png"), 0)) {
            takers.add(info.activityInfo.packageName);
        }
        Map<String, String> labels = new TreeMap<>();
        for (ResolveInfo info : manager.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            labels.put(info.activityInfo.packageName, info.loadLabel(manager).toString());
        }
        labels.remove(getContext().getPackageName());
        List<String> ids = new ArrayList<>(labels.keySet());
        ids.sort(Comparator.comparing((String id) -> !takers.contains(id)).thenComparing(labels::get, String.CASE_INSENSITIVE_ORDER));
        JSArray apps = new JSArray();
        for (String id : ids) apps.put(new JSObject().put("id", id).put("label", labels.get(id)));
        call.resolve(new JSObject().put("apps", apps));
    }

    /** Next to Blocus when the screen is already shared between two apps, in its place otherwise. */
    @PluginMethod
    public void launch(PluginCall call) {
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage(call.getString("id", ""));
        if (intent == null) {
            call.reject("app introuvable");
            return;
        }
        if (getActivity().isInMultiWindowMode()) intent.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT);
        getActivity().startActivity(intent);
        call.resolve();
    }

    /** Where the student wants it, in the system's own window: for an app that only opens files from its own menus. */
    @PluginMethod
    public void saveAs(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/pdf"))
            .putExtra(Intent.EXTRA_TITLE, cached(call).getName());
        try {
            startActivityForResult(call, intent, "savedAs");
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    @ActivityCallback
    private void savedAs(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri target = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || target == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        try (
            InputStream input = new FileInputStream(cached(call));
            OutputStream output = getContext().getContentResolver().openOutputStream(target, "w")
        ) {
            byte[] piece = new byte[65536];
            for (int count; (count = input.read(piece)) > 0; ) output.write(piece, 0, count);
            call.resolve(new JSObject().put("saved", true));
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    private SitePanel site;

    /** Opens an address in the web view of the student's sites, and answers once it is loaded. */
    @PluginMethod
    public void site(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://")) {
            call.reject("adresse refusée");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (site == null) site = new SitePanel(getActivity(), (ViewGroup) getBridge().getWebView().getParent(), this::removeSite);
            site.load(url, error -> {
                if (error == null) call.resolve();
                else call.reject(error);
            });
        });
    }

    /** Runs a script there; a text is given back, anything else counts as nothing. */
    @PluginMethod
    public void evaluate(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (site == null) {
                call.resolve();
                return;
            }
            site.web.evaluateJavascript(call.getString("script", ""), answer -> {
                JSObject result = new JSObject();
                try {
                    if (new JSONTokener(answer).nextValue() instanceof String text) result.put("value", text);
                } catch (JSONException error) {
                    // Not a text.
                }
                call.resolve(result);
            });
        });
    }

    /** In front of the page, for the student to log in; answers when they are done. */
    @PluginMethod
    public void showSite(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (site == null) call.reject("aucun site ouvert");
            else site.show(call.getString("host", ""), call::resolve);
        });
    }

    @PluginMethod
    public void closeSite(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            removeSite();
            call.resolve();
        });
    }

    private void removeSite() {
        if (site != null) site.remove();
        site = null;
    }

    private File file(PluginCall call) {
        return new File(getContext().getFilesDir(), call.getString("path", ""));
    }

    private File cached(PluginCall call) {
        return new File(getContext().getCacheDir(), call.getString("path", ""));
    }

    private Uri shared(PluginCall call) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", cached(call));
    }

    private SharedPreferences store() {
        return getContext().getSharedPreferences("cle", Context.MODE_PRIVATE);
    }
}
