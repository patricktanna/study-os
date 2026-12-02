type AppDictation = {
  start: (options: { language: string }) => Promise<{ text: string }>;
  stop: () => Promise<void>;
};

/**
 * Dictation through the app's own plugin: Apple's speech recognition in the iPhone app
 * (native/ios/App/App/AppDictation.swift), Android's speech recognizer in the Android app
 * (native/android/…/AppDictationPlugin.java, registered only on a phone that has one).
 * Older TestFlight builds, and a phone without a recognizer, have none: the Speak button is hidden.
 */
export function nativeDictation(): AppDictation | undefined {
  const cap = (window as { Capacitor?: { Plugins?: { AppDictation?: AppDictation } } }).Capacitor;
  return cap?.Plugins?.AppDictation;
}
