package io.github.kirato77.blocus;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.MimeTypeMap;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONTokener;

/** What the page cannot do by itself: atomic writes, a safe place for the API key, opening a file in another app, the student's sites. */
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

    private SharedPreferences store() {
        return getContext().getSharedPreferences("cle", Context.MODE_PRIVATE);
    }
}
