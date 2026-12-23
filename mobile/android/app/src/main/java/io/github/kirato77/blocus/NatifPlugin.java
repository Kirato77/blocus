package io.github.kirato77.blocus;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Resources;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.MimeTypeMap;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONException;
import org.json.JSONTokener;

/** What the page cannot do by itself: atomic writes, a safe place for the API key, files for other apps, the student's sites. */
@CapacitorPlugin(name = "Natif", permissions = @Permission(alias = "reseau", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }))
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
            clipboard.setPrimaryClip(ClipData.newUri(getContext().getContentResolver(), "Énoncé", sharedFile(call)));
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    /** A text, for « Coller » in another app. */
    @PluginMethod
    public void copyText(PluginCall call) {
        ClipboardManager clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        clipboard.setPrimaryClip(ClipData.newPlainText("Blocus", call.getString("text", "")));
        call.resolve();
    }

    /** What the student has copied in another app, when they ask to paste it: a WebView does not let the page read it. */
    @PluginMethod
    public void pasteText(PluginCall call) {
        ClipboardManager clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        ClipData clip = clipboard.getPrimaryClip();
        CharSequence text = clip == null || clip.getItemCount() == 0 ? null : clip.getItemAt(0).getText();
        call.resolve(new JSObject().put("text", text == null ? "" : text.toString()));
    }

    /** The apps the student can open, by name; first the ones that take what is sent to them (a picture, a text). */
    @PluginMethod
    public void apps(PluginCall call) {
        PackageManager manager = getContext().getPackageManager();
        Set<String> takers = new HashSet<>();
        for (ResolveInfo info : manager.queryIntentActivities(new Intent(Intent.ACTION_SEND).setType(call.getString("type", "image/png")), 0)) {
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

    /** As the student left it: an AI app comes back on the same conversation. */
    @PluginMethod
    public void launch(PluginCall call) {
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage(call.getString("id", ""));
        if (intent == null) {
            call.reject("app introuvable");
            return;
        }
        start(call, intent);
    }

    /** A text and files, straight to one app. Refused when that app does not take them: the page then opens the share sheet. */
    @PluginMethod
    public void send(PluginCall call) {
        try {
            ArrayList<Uri> uris = new ArrayList<>();
            Set<String> types = new HashSet<>();
            for (Object path : call.getArray("files", new JSArray()).toList()) {
                File file = new File(getContext().getDataDir(), path.toString());
                uris.add(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file));
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(Uri.fromFile(file).toString()).toLowerCase());
                types.add(type == null ? "application/octet-stream" : type);
            }
            Intent intent = new Intent(uris.size() > 1 ? Intent.ACTION_SEND_MULTIPLE : Intent.ACTION_SEND)
                .setPackage(call.getString("id", ""))
                .setType(uris.isEmpty() ? "text/plain" : types.size() == 1 ? types.iterator().next() : "*/*")
                .putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
            if (uris.size() > 1) intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            else if (!uris.isEmpty()) intent.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            if (!uris.isEmpty()) {
                // The right to read them goes with the clip, not with the extras.
                ClipData clip = ClipData.newRawUri("", uris.get(0));
                for (Uri uri : uris.subList(1, uris.size())) clip.addItem(new ClipData.Item(uri));
                intent.setClipData(clip);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            List<ResolveInfo> takers = getContext().getPackageManager().queryIntentActivities(intent, 0);
            if (takers.isEmpty()) throw new IOException("cette app ne prend pas ces fichiers");
            intent.setClassName(takers.get(0).activityInfo.packageName, takers.get(0).activityInfo.name);
            start(call, intent);
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    /**
     * Next to Blocus on a tablet, or when the screen is already shared between two apps; in its place on a phone. Android
     * splits the screen by itself since version 12L; an older one, or a maker that does not follow, opens the app in full.
     */
    private void start(PluginCall call, Intent intent) {
        boolean tablet = Resources.getSystem().getConfiguration().smallestScreenWidthDp >= 600;
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (getActivity().isInMultiWindowMode() || (tablet && call.getBoolean("beside", true))) intent.addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT);
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    // What another app has shared with Blocus, until the page takes it.
    private Intent shared = null;

    @Override
    public void load() {
        take(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (take(intent)) notifyListeners("shared", new JSObject());
    }

    private boolean take(Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return false;
        // Opened again from the list of recent apps: this was taken the first time.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        shared = intent;
        return true;
    }

    /** Gives it once: its text, and its files copied into the cache, since the right to read them does not last. */
    @PluginMethod
    public void received(PluginCall call) {
        Intent intent = shared;
        shared = null;
        JSArray files = new JSArray();
        JSObject result = new JSObject().put("files", files);
        if (intent == null) {
            call.resolve(result);
            return;
        }
        getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(intent.getAction())) uris.add(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class));
        else uris.addAll(Objects.requireNonNullElse(IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class), new ArrayList<>()));
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        result.put("text", text == null ? "" : text.toString());
        File folder = new File(getContext().getCacheDir(), "recus");
        File[] before = folder.listFiles();
        if (before != null) for (File file : before) file.delete();
        folder.mkdirs();
        ContentResolver resolver = getContext().getContentResolver();
        for (Uri uri : uris) {
            // Only what another app hands over itself: an address into Blocus's own files is refused.
            if (uri == null || files.length() == 20 || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) continue;
            if (String.valueOf(uri.getAuthority()).startsWith(getContext().getPackageName())) continue;
            File target = new File(folder, String.valueOf(files.length()));
            String name = "";
            try (Cursor cursor = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
            } catch (Exception error) {
                // Without a name.
            }
            try (InputStream input = resolver.openInputStream(uri); OutputStream output = new FileOutputStream(target)) {
                byte[] piece = new byte[65536];
                long size = 0;
                for (int count; (count = input.read(piece)) > 0; ) {
                    size += count;
                    if (size > 100_000_000) throw new IOException("plus de 100 Mo");
                    output.write(piece, 0, count);
                }
                files.put(new JSObject().put("path", "recus/" + target.getName()).put("name", name).put("type", resolver.getType(uri)));
            } catch (Exception error) {
                target.delete();
                result.put("error", String.valueOf(error.getMessage()));
            }
        }
        call.resolve(result);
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

    private Uri sharedFile(PluginCall call) {
        return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", cached(call));
    }

    private SharedPreferences store() {
        return getContext().getSharedPreferences("cle", Context.MODE_PRIVATE);
    }

    // ---------- The student's computer, on the same network: it calls, the page answers ----------

    private static final int LONGEST_MESSAGE = 32_000_000;
    private final Map<String, CompletableFuture<byte[]>> answers = new ConcurrentHashMap<>();
    // Two at a time: anyone on the network can connect, and must not be able to fill the memory.
    private final ExecutorService callers = Executors.newFixedThreadPool(2);
    private ServerSocket listener = null;

    @PluginMethod
    public void listen(PluginCall call) {
        if (Build.VERSION.SDK_INT < 37 || getPermissionState("reseau") == PermissionState.GRANTED) startListening(call);
        else if (call.getBoolean("ask", false)) requestPermissionForAlias("reseau", call, "networkAnswered");
        else call.reject("autorisation absente");
    }

    @PermissionCallback
    private void networkAnswered(PluginCall call) {
        if (getPermissionState("reseau") == PermissionState.GRANTED) startListening(call);
        else call.reject("Android n’autorise pas Blocus à utiliser le réseau local. Change-le dans Paramètres → Applications → Blocus → Autorisations.");
    }

    private synchronized void startListening(PluginCall call) {
        try {
            if (listener == null || listener.isClosed()) {
                ServerSocket opened = new ServerSocket();
                opened.setReuseAddress(true);
                opened.bind(new InetSocketAddress(call.getInt("port", 47636)));
                listener = opened;
                new Thread(() -> {
                    while (!opened.isClosed()) {
                        try {
                            Socket socket = opened.accept();
                            callers.execute(() -> serve(socket));
                        } catch (IOException error) {
                            // Closed, or a caller that left at once.
                        }
                    }
                }).start();
            }
            JSArray addresses = new JSArray();
            for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!network.isUp() || network.isLoopback()) continue;
                for (InetAddress address : Collections.list(network.getInetAddresses())) if (address instanceof Inet4Address) addresses.put(address.getHostAddress());
            }
            String name = Settings.Global.getString(getContext().getContentResolver(), Settings.Global.DEVICE_NAME);
            call.resolve(new JSObject().put("addresses", addresses).put("name", name == null ? Build.MODEL : name));
        } catch (Exception error) {
            call.reject(String.valueOf(error.getMessage()), error);
        }
    }

    @PluginMethod
    public synchronized void unlisten(PluginCall call) {
        try {
            if (listener != null) listener.close();
        } catch (IOException error) {
            // Closed all the same.
        }
        listener = null;
        call.resolve();
    }

    /** One question, one answer: each is its length on 4 bytes, then its bytes, sealed by the page. */
    private void serve(Socket socket) {
        String id = UUID.randomUUID().toString();
        CompletableFuture<byte[]> answer = new CompletableFuture<>();
        try (Socket open = socket) {
            open.setSoTimeout(15_000);
            DataInputStream input = new DataInputStream(open.getInputStream());
            int size = input.readInt();
            if (size < 1 || size > LONGEST_MESSAGE) return;
            // Grows with what really arrives, not with the length that was announced.
            ByteArrayOutputStream message = new ByteArrayOutputStream();
            byte[] piece = new byte[65536];
            while (message.size() < size) {
                int count = input.read(piece, 0, Math.min(piece.length, size - message.size()));
                if (count < 0) return;
                message.write(piece, 0, count);
            }
            answers.put(id, answer);
            notifyListeners("call", new JSObject().put("id", id).put("data", Base64.encodeToString(message.toByteArray(), Base64.NO_WRAP)));
            byte[] reply = answer.get(50, TimeUnit.SECONDS);
            if (reply.length == 0) return;
            DataOutputStream output = new DataOutputStream(open.getOutputStream());
            output.writeInt(reply.length);
            output.write(reply);
            output.flush();
        } catch (Exception error) {
            // The caller left, or nothing answered it: it will call again.
        } finally {
            answers.remove(id);
        }
    }

    @PluginMethod
    public void answer(PluginCall call) {
        CompletableFuture<byte[]> waiting = answers.get(call.getString("id", ""));
        if (waiting != null) waiting.complete(Base64.decode(call.getString("data", ""), Base64.NO_WRAP));
        call.resolve();
    }
}
