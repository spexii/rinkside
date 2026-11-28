#!/bin/sh
# Brings the database up to date, then starts the app. Set MIGRATE_ON_START=false to migrate yourself.
set -e
if [ "${MIGRATE_ON_START:-true}" != "false" ]; then
  node migrate.cjs
fi
exec node server.js
