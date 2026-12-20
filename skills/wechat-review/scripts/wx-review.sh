#!/bin/sh
set -eu
if [ -z "${WX_REVIEW_HOME:-}" ]; then
  echo '请设置 WX_REVIEW_HOME 为 wechat-review 仓库的绝对路径。' >&2
  exit 1
fi
exec node "$WX_REVIEW_HOME/bin/wx-review.mjs" "$@"
