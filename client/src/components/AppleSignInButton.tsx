import type { CSSProperties } from "react";
import { useT } from "../i18n.tsx";

/**
 * "Sign in with Apple" (STORE_FIX_SPEC D27): Apple's WHITE style in every theme (white background,
 * black logo and black text), the same size, corners, weight and shadow as the Google button above it:
 * Login passes the Google button's own class and style, and only the colours are set here.
 *
 * The Thai label "ลงชื่อเข้าด้วย Apple" was checked against iOS 27.2's own strings (review fix 2026-12-03).
 * owner: compare the logo with Apple's Sign in with Apple resources before submission (white style: the card is always on a dark sky)
 */
export default function AppleSignInButton({ onClick, disabled, className, style }: {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${className ?? "w-full flex items-center justify-center gap-3 font-semibold rounded-2xl py-3.5"} min-h-11 disabled:opacity-60`}
      style={{ ...style, background: "#fff", color: "#000" }}
    >
      <AppleLogo />
      {t("auth.apple")}
    </button>
  );
}

/** Apple's logo, solid black, the height of the Google mark beside the other button. */
function AppleLogo() {
  return (
    <svg width="17" height="20" viewBox="0 0 814 1000" aria-hidden="true" focusable="false">
      <path
        fill="#000"
        d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z"
      />
    </svg>
  );
}
