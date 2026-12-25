import { useEffect, useState } from "react";
import { useT } from "./i18n.tsx";
import Icon from "./components/Icon.tsx";

const STORAGE_KEY = "studyos.highlightKeyPoints";
const CHANGED_EVENT = "studyos:highlight-key-points";

function readStoredPreference(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setHighlightKeyPointsPreference(enabled: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      if (enabled) localStorage.setItem(STORAGE_KEY, "1");
      else localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* ignore storage failures */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }
}

export function useHighlightKeyPoints(): [boolean, () => void] {
  const [enabled, setEnabled] = useState(readStoredPreference);

  useEffect(() => {
    const sync = () => setEnabled(readStoredPreference());
    window.addEventListener(CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = () => {
    setHighlightKeyPointsPreference(!enabled);
  };

  return [enabled, toggle];
}

export function HighlightKeyPointsToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      data-highlight-toggle=""
      aria-pressed={enabled}
      aria-label={t("lec.highlightKeyPointsAria")}
      onClick={onToggle}
      className="no-print inline-flex items-center gap-1.5 rounded-lg border px-2.5 min-h-11 text-xs sm:text-sm font-medium transition-colors"
      style={
        enabled
          ? {
              backgroundColor: "var(--accent-light)",
              borderColor: "var(--accent)",
              color: "var(--accent-text)",
            }
          : {
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-light)",
              color: "var(--text-secondary)",
            }
      }
    >
      <Icon name="highlighter" size={16} />
      <span>{t("lec.highlightKeyPoints")}</span>
    </button>
  );
}
