#!/bin/zsh
cd "$(dirname "$0")"
if [ ! -d "dist" ]; then
  if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
  fi
  echo "Building NetWorth Tracker..."
  npm run build
fi
OPEN_BROWSER=1 node server/index.js
