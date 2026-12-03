import { useState, useEffect, createContext, useContext, useCallback, type ReactNode } from "react";
import { getJSON, type ApiError } from "../api.ts";

/**
 * What the server says about AI for this account (GET /api/subscription). AI is free for now
 * (server/src/ai.ts AI_IS_FREE), and nothing in the app shows a price or takes a payment
 * (STORE_FIX_SPEC D18, App Store guideline 3.1.1): the paywall is gone, `showPaywall` does nothing
 * and `handleSubscriptionError` never claims an error, so the screen shows the server's own message.
 * The provider and its types stay so the screens that use them need no change.
 */
type SubState = { isPremium: boolean; plan: string; expiresAt: string | null; loading: boolean };

const noPaywall = () => {};

const SubContext = createContext<SubState & { refresh: () => void; showPaywall: () => void }>({
  isPremium: false,
  plan: "free",
  expiresAt: null,
  loading: true,
  refresh: () => {},
  showPaywall: noPaywall,
});

export function useSubscription() {
  return useContext(SubContext);
}

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SubState>({ isPremium: false, plan: "free", expiresAt: null, loading: true });

  const refresh = useCallback(() => {
    getJSON<{ plan: string; subscription: { expires_at: string } | null; isPremium: boolean }>("/api/subscription")
      .then((d) =>
        setState({ isPremium: d.isPremium, plan: d.plan, expiresAt: d.subscription?.expires_at ?? null, loading: false }),
      )
      .catch(() => setState((s) => ({ ...s, loading: false })));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <SubContext.Provider value={{ ...state, refresh, showPaywall: noPaywall }}>{children}</SubContext.Provider>;
}

/** Never handles the error any more (no paywall to open): callers show the server's message instead. */
export function handleSubscriptionError(_err: ApiError, _showPaywall: () => void): boolean {
  return false;
}
