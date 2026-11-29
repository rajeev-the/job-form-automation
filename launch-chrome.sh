#!/usr/bin/env bash
# Launch Google Chrome with remote debugging enabled on port 9222

CHROME_APP="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PROFILE_DIR="$HOME/.chrome-automation-profile"

if [ ! -f "$CHROME_APP" ]; then
  echo "Error: Google Chrome not found at $CHROME_APP"
  exit 1
fi

echo "Launching Google Chrome with Remote Debugging on port 9222..."
"$CHROME_APP" --remote-debugging-port=9222 --user-data-dir="$PROFILE_DIR" --no-first-run &
echo "Chrome started. Open any job application page in Chrome, then run 'node fill.js'."
