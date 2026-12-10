#!/bin/zsh
cd "$(dirname "$0")"
if [ ! -d "dist" ]; then
  echo "Building NetWorth Tracker..."
  npm run build
fi
OPEN_BROWSER=1 node server/index.js
