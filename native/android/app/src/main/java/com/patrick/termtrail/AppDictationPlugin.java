package com.patrick.termtrail;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * Dictation for notes: the iOS app's AppDictation.swift, on Android, with Android's own speech
 * recognizer (Google's speech service on most phones). An Android web view has no working web
 * speech recognition, so the note form's Speak button uses this instead (client/src/nativeDictation.ts).
 *
 * One tap starts an utterance; Android ends it by itself after a pause, or Stop ends it and lets
 * the recognizer finish the last words. The page calls
 *   Capacitor.Plugins.AppDictation.start({ language: "th-TH" | "en-US" }) -> { text }
 *   Capacitor.Plugins.AppDictation.stop()
 * Errors: DENIED (no microphone permission), UNAVAILABLE, BUSY, MIC, SPEECH.
 * MainActivity registers it only on a phone that has a speech recognizer, so on one without, the
 * Speak button is not shown. Nothing is stored here.
 */
@CapacitorPlugin(name = "AppDictation", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone") })
public class AppDictationPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private PluginCall pending;
    private SpeechRecognizer recognizer;
    private String lastText = "";

    @PluginMethod
    public void start(PluginCall call) {
        if (pending != null) {
            call.reject("Already listening", "BUSY");
            return;
        }
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphoneAnswered");
            return;
        }
        listen(call);
    }

    @PermissionCallback
    private void microphoneAnswered(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) listen(call);
        else call.reject("Dictation unavailable", "DENIED");
    }

    private static String first(Bundle results) {
        ArrayList<String> texts = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return texts == null || texts.isEmpty() || texts.get(0) == null ? "" : texts.get(0);
    }

    private void listen(PluginCall call) {
        main.post(() -> {
            if (pending != null) {
                call.reject("Already listening", "BUSY");
                return;
            }
            pending = call;
            lastText = "";
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                finish("UNAVAILABLE");
                return;
            }
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onEvent(int eventType, Bundle params) {}

                @Override
                public void onPartialResults(Bundle partial) {
                    String text = first(partial);
                    if (pending == call && !text.isEmpty()) lastText = text;
                }

                @Override
                public void onResults(Bundle results) {
                    if (pending != call) return;
                    String text = first(results);
                    if (!text.isEmpty()) lastText = text;
                    finish(null);
                }

                @Override
                public void onError(int error) {
                    if (pending != call) return;
                    switch (error) {
                        case SpeechRecognizer.ERROR_NO_MATCH:
                        case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                            finish(null); // nothing (more) was said: whatever was heard is the answer
                            break;
                        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                            finish("DENIED");
                            break;
                        case SpeechRecognizer.ERROR_AUDIO:
                            finish(lastText.isEmpty() ? "MIC" : null);
                            break;
                        default:
                            finish(lastText.isEmpty() ? "SPEECH" : null);
                    }
                }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US".equals(call.getString("language")) ? "en-US" : "th-TH");
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
            try {
                recognizer.startListening(intent);
            } catch (RuntimeException e) {
                finish("MIC");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            PluginCall original = pending;
            if (original != null && recognizer != null) {
                recognizer.stopListening();
                // The recognizer answers with the last words; if it never does, give what was heard.
                main.postDelayed(() -> {
                    if (pending == original) finish(null);
                }, 2000);
            }
            call.resolve();
        });
    }

    /** Leaving the app ends the utterance, as on iOS: she keeps what was heard. */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        main.post(() -> {
            if (pending != null) finish(null);
        });
    }

    private void finish(String error) {
        PluginCall call = pending;
        pending = null;
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (call == null) return;
        if (error != null) {
            call.reject("Dictation unavailable", error);
        } else {
            JSObject result = new JSObject();
            result.put("text", lastText);
            call.resolve(result);
        }
    }
}
