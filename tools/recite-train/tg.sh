#!/bin/bash
# Recite training: one Telegram message through the server's own update bot.
#   tg.sh "text"
. /home/hassan/.server-update-bot.env 2>/dev/null || exit 0
[ -n "${TG_BOT_TOKEN:-}" ] || exit 0
CHAT="${TG_CHAT_ID:-$(grep -o "chat_id=-\{0,1\}[0-9]\+" /usr/local/bin/notify-failure.sh | head -1 | cut -d= -f2)}"
[ -n "$CHAT" ] || exit 0
curl -fsS --max-time 30 -o /dev/null -X POST "https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage" \
  --data-urlencode "chat_id=${CHAT}" --data-urlencode "text=Recite: $1"
