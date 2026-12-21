#!/bin/sh
# Runs install.sh from the latest omar-os/omar release, so this site never needs
# a copy and unreleased changes on main never reach users.
# The release comes from the /releases/latest redirect, not the rate-limited
# API, and is handed to install.sh as --version so it installs that same release.
# Downloaded in full before running: a dropped connection can't run half of it.
#
# Options pass through to install.sh:
#   curl -fsSL https://omar.rs/install.sh | sh -s -- --dir ~/bin
# --dev builds main from source, so it runs main's install.sh: no release lookup.
set -eu

REPO="omar-os/omar"

dev=0 pinned=0
for arg in "$@"; do
  case "$arg" in
    --dev) dev=1 ;;
    --version|--version=*) pinned=1 ;;
  esac
done

if [ "$dev" -eq 1 ]; then
  REF=main
else
  latest="$(curl -fsS -o /dev/null -w '%{redirect_url}' "https://github.com/$REPO/releases/latest")" || latest=""
  REF="${latest##*/}"
  case "$REF" in
    v*) ;;
    *) echo "Error: could not determine the latest omar release"; exit 1 ;;
  esac
fi

URL="https://raw.githubusercontent.com/$REPO/$REF/install.sh"
script="$(curl -fsSL "$URL")" || {
  echo "Error: could not download $URL"
  exit 1
}

# Releases before flags read OMAR_VERSION and ignore arguments, so options
# would be dropped without a word.
case "$script" in
  *--dir*) ;;
  *)
    if [ "$#" -gt 0 ]; then
      echo "Error: the $REF installer takes no options; run it without any"
      exit 1
    fi
    ;;
esac

if [ "$dev" -eq 1 ] || [ "$pinned" -eq 1 ]; then
  exec sh -c "$script" sh "$@"
fi
# OMAR_VERSION is for those older releases; current ones take --version.
OMAR_VERSION="${REF#v}" exec sh -c "$script" sh --version "${REF#v}" "$@"
