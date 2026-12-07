#!/usr/bin/env bash
# External Termtrail Mac mini watchdog — runs independently via launchd every 60s
# so total Node event-loop freezes, crashes, high CPU, or low disk are detected
# even when Node itself cannot answer or send an alert.
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
ENV_FILE="${TERMTRAIL_ENV:-$HOME/termtrail/termtrail.env}"
if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

PORT="${PORT:-3300}"
LOG_DIR="${LOG_DIR:-$HOME/termtrail-logs}"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/watchdog.log"
STATE_FILE="/tmp/termtrail-watchdog.state"

TS="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
HEALTH_URL="http://127.0.0.1:${PORT}/api/health"

# 1. Probe /api/health with a strict 3-second timeout
HTTP_CODE="000"
LATENCY_MS="0"
CURL_OUT="$(curl -s -o /dev/null -w '%{http_code} %{time_total}' --max-time 3 "$HEALTH_URL" 2>/dev/null || echo '000 3.000')"
HTTP_CODE="$(awk '{print $1}' <<< "$CURL_OUT")"
LATENCY_MS="$(awk '{printf "%.0f", $2 * 1000}' <<< "$CURL_OUT")"

# 2. Measure Node process CPU % and RSS MB
NODE_LINE="$(ps -Ao pcpu,rss,command | grep -E "src/index\.ts" | grep -v grep | sort -k1 -rn | head -n 1 || true)"
NODE_CPU="$(awk '{printf "%.1f", $1+0}' <<< "${NODE_LINE:-0 0}")"
NODE_RSS_MB="$(awk '{printf "%.0f", ($2+0)/1024}' <<< "${NODE_LINE:-0 0}")"

# 3. Measure root/data disk usage %
DATA_DIR="$(dirname "${DB_PATH:-$HOME/termtrail-data/studyos.db}")"
[[ -d "$DATA_DIR" ]] || DATA_DIR="$HOME"
DISK_PCT="$(df -Pk "$DATA_DIR" | awk 'NR==2 {gsub(/%/, "", $5); print $5+0}')"
DISK_FREE_GB="$(df -Pk "$DATA_DIR" | awk 'NR==2 {printf "%.1f", $4/1048576}')"

# 4. Track consecutive failures in state file (hysteresis = 2 consecutive checks)
PREV_STREAK=0
LAST_ALERT_TS=0
if [[ -f "$STATE_FILE" ]]; then
  PREV_STREAK="$(awk -F= '/^STREAK=/{print $2}' "$STATE_FILE" || echo 0)"
  LAST_ALERT_TS="$(awk -F= '/^LAST_ALERT_TS=/{print $2}' "$STATE_FILE" || echo 0)"
fi

ISSUES=()
if [[ "$HTTP_CODE" != "200" ]]; then
  ISSUES+=("health_failed(code=${HTTP_CODE},ms=${LATENCY_MS})")
elif (( LATENCY_MS >= 2000 )); then
  ISSUES+=("health_slow(${LATENCY_MS}ms)")
fi
if awk "BEGIN{exit !($NODE_CPU >= 90)}"; then
  ISSUES+=("node_cpu_high(${NODE_CPU}%)")
fi
if (( DISK_PCT >= 90 )); then
  ISSUES+=("disk_high(${DISK_PCT}%,${DISK_FREE_GB}GB_free)")
fi

STATUS="OK"
NEW_STREAK=0
NOW_EPOCH="$(date +%s)"

send_alert() {
  local subject="$1"
  local body="$2"
  # Email via Cloudflare Email Service if configured
  if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" && -n "${CLOUDFLARE_EMAIL_TOKEN:-}" && -n "${STATS_OWNER_EMAILS:-}" ]]; then
    local from_addr="${MAIL_FROM:-noreply@termtrail.com}"
    IFS=',' read -ra RECIPIENTS <<< "$STATS_OWNER_EMAILS"
    for to_addr in "${RECIPIENTS[@]}"; do
      to_addr="$(echo "$to_addr" | xargs)"
      [[ -z "$to_addr" ]] && continue
      curl -s -o /dev/null --max-time 8 \
        -X POST "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/email/sending/send" \
        -H "Authorization: Bearer ${CLOUDFLARE_EMAIL_TOKEN}" \
        -H "Content-Type: application/json" \
        -d "{\"from\":\"${from_addr}\",\"to\":[\"${to_addr}\"],\"subject\":\"${subject}\",\"text\":\"${body}\"}" || true
    done
  fi
  # Optional webhook (Discord / Slack / custom) if ALERT_WEBHOOK_URL is set in termtrail.env
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    local escaped_msg="${subject}: ${body}"
    escaped_msg="${escaped_msg//\"/\\\"}"
    escaped_msg="${escaped_msg//$'\n'/ }"
    curl -s -o /dev/null --max-time 8 \
      -X POST "$ALERT_WEBHOOK_URL" \
      -H "Content-Type: application/json" \
      -d "{\"content\":\"${escaped_msg}\",\"text\":\"${escaped_msg}\"}" || true
  fi
}

if (( ${#ISSUES[@]} > 0 )); then
  NEW_STREAK=$((PREV_STREAK + 1))
  ISSUE_STR="$(IFS=','; echo "${ISSUES[*]}")"
  if (( NEW_STREAK >= 2 )); then
    STATUS="ALERT"
    if (( NOW_EPOCH - LAST_ALERT_TS >= 900 )); then
      LAST_ALERT_TS="$NOW_EPOCH"
      send_alert "[Termtrail WATCHDOG ALERT] ${ISSUE_STR}" "Host $(hostname) at ${TS}: http=${HTTP_CODE} latency=${LATENCY_MS}ms node_cpu=${NODE_CPU}% rss=${NODE_RSS_MB}MB disk=${DISK_PCT}% (${DISK_FREE_GB}GB free)"
    fi
  else
    STATUS="WARN"
  fi
  echo "${TS} ${STATUS} http=${HTTP_CODE} latency=${LATENCY_MS}ms node_cpu=${NODE_CPU}% rss=${NODE_RSS_MB}MB disk=${DISK_PCT}% free=${DISK_FREE_GB}GB issues=${ISSUE_STR}" >> "$LOG_FILE"
else
  if (( PREV_STREAK >= 2 )); then
    send_alert "[Termtrail WATCHDOG RECOVERED] Server healthy again" "Host $(hostname) at ${TS}: http=${HTTP_CODE} latency=${LATENCY_MS}ms node_cpu=${NODE_CPU}% rss=${NODE_RSS_MB}MB disk=${DISK_PCT}%"
  fi
  echo "${TS} OK http=${HTTP_CODE} latency=${LATENCY_MS}ms node_cpu=${NODE_CPU}% rss=${NODE_RSS_MB}MB disk=${DISK_PCT}% free=${DISK_FREE_GB}GB" >> "$LOG_FILE"
fi

cat > "$STATE_FILE" <<EOF
STREAK=${NEW_STREAK}
LAST_ALERT_TS=${LAST_ALERT_TS}
EOF

# Keep watchdog.log bounded to last 2,000 lines (~33 hours)
if [[ -f "$LOG_FILE" ]] && (( $(wc -l < "$LOG_FILE") > 2500 )); then
  tail -n 2000 "$LOG_FILE" > "${LOG_FILE}.tmp" && mv "${LOG_FILE}.tmp" "$LOG_FILE"
fi
