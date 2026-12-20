#!/bin/zsh
set -eu
cd "${0:A:h}"
if [[ ! -f dist/packages/cli/index.js ]]; then
  echo '首次使用请在此目录执行 npm ci && npm run build'
  read '?按回车退出'
  exit 1
fi
node bin/wx-review.mjs launcher &
REVIEW_LAUNCHER_PID=$!
trap 'kill $REVIEW_LAUNCHER_PID 2>/dev/null || true' EXIT INT TERM
open 'http://127.0.0.1:4317'
wait $REVIEW_LAUNCHER_PID
