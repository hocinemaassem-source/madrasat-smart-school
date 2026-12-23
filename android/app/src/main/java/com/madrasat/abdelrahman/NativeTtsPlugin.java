package com.madrasat.abdelrahman;

import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import java.util.UUID;

/**
 * Native Android TextToSpeech Capacitor Plugin for offline Arabic/English narration.
 * Solves Android System WebView's silent window.speechSynthesis limitation.
 */
@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {

    private TextToSpeech tts;
    private boolean initialized = false;
    private boolean initFailed = false;
    private PluginCall pendingSpeakCall = null;

    @Override
    public void load() {
        super.load();
        initEngine();
    }

    private void initEngine() {
        if (tts != null) return;
        try {
            tts = new TextToSpeech(getContext().getApplicationContext(), this);
        } catch (Exception e) {
            initFailed = true;
        }
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS && tts != null) {
            initialized = true;
            initFailed = false;
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String utteranceId) {
                    JSObject ev = new JSObject();
                    ev.put("utteranceId", utteranceId);
                    notifyListeners("ttsStart", ev);
                }

                @Override
                public void onDone(String utteranceId) {
                    JSObject ev = new JSObject();
                    ev.put("utteranceId", utteranceId);
                    notifyListeners("ttsDone", ev);
                }

                @Override
                public void onError(String utteranceId) {
                    JSObject ev = new JSObject();
                    ev.put("utteranceId", utteranceId);
                    notifyListeners("ttsError", ev);
                }
            });

            if (pendingSpeakCall != null) {
                PluginCall call = pendingSpeakCall;
                pendingSpeakCall = null;
                executeSpeak(call);
            }
        } else {
            initFailed = true;
            if (pendingSpeakCall != null) {
                PluginCall call = pendingSpeakCall;
                pendingSpeakCall = null;
                JSObject res = new JSObject();
                res.put("ok", false);
                res.put("reason", "tts_init_failed");
                call.resolve(res);
            }
        }
    }

    private boolean applyBestLocale(String langTag) {
        if (tts == null) return false;
        Locale[] candidates;
        if (langTag != null && langTag.toLowerCase(Locale.ROOT).startsWith("en")) {
            candidates = new Locale[] { Locale.US, Locale.UK, Locale.ENGLISH };
        } else {
            candidates = new Locale[] {
                new Locale("ar", "DZ"),
                new Locale("ar", "SA"),
                new Locale("ar", "EG"),
                new Locale("ar")
            };
        }

        for (Locale loc : candidates) {
            int res = tts.setLanguage(loc);
            if (res != TextToSpeech.LANG_MISSING_DATA && res != TextToSpeech.LANG_NOT_SUPPORTED) {
                return true;
            }
        }
        return false;
    }

    private void executeSpeak(PluginCall call) {
        String text = call.getString("text", "");
        String lang = call.getString("lang", "ar-SA");
        float pitch = call.getFloat("pitch", 1.0f);
        float rate = call.getFloat("rate", 1.0f);

        if (tts == null || text == null || text.trim().isEmpty()) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("reason", "empty_or_uninitialized");
            call.resolve(res);
            return;
        }

        boolean localeOk = applyBestLocale(lang);
        if (!localeOk) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("reason", "locale_missing");
            call.resolve(res);
            return;
        }

        try {
            tts.setPitch(Math.max(0.5f, Math.min(2.0f, pitch)));
            tts.setSpeechRate(Math.max(0.5f, Math.min(1.6f, rate)));

            String utteranceId = "utt_" + UUID.randomUUID().toString();
            int speakRes;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                Bundle params = new Bundle();
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                speakRes = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            } else {
                speakRes = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
            }

            JSObject res = new JSObject();
            res.put("ok", speakRes == TextToSpeech.SUCCESS);
            res.put("utteranceId", utteranceId);
            call.resolve(res);
        } catch (Exception e) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("reason", e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        if (initFailed) {
            JSObject res = new JSObject();
            res.put("ok", false);
            res.put("reason", "tts_unavailable");
            call.resolve(res);
            return;
        }
        if (!initialized) {
            initEngine();
            pendingSpeakCall = call;
            return;
        }
        executeSpeak(call);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (tts != null) {
                tts.stop();
            }
        } catch (Exception ignored) {}
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {}
            tts = null;
        }
        super.handleOnDestroy();
    }
}
