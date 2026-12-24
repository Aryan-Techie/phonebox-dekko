#!/usr/bin/env bash
# Gets Dekko and opens its settings page: https://github.com/Aryan-Techie/phonebox-dekko
#
#   curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
#
# It puts Dekko in ~/.dekko and a command `dekko` in ~/.local/bin. Nothing goes on the phone and nothing is started before
# you press Apply on the settings page. It never asks for a password.
set -eu

say() { printf '%s\n' "$@"; }
stop() { printf '%s\n' "$*" >&2; exit 1; }

# all of it is one function, so that half a download does nothing
main() {
  local from=${DEKKO_FROM:-https://github.com/Aryan-Techie/phonebox-dekko} place=${DEKKO_DIR:-$HOME/.dekko} link=$HOME/.local/bin/dekko missing="" run
  [ "$(id -u)" != 0 ] || stop "Run this as yourself, not as root."

  case $(uname -s) in
    Darwin)
      [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || stop "Dekko needs macOS 14 or later."
      if ! xcode-select -p > /dev/null 2>&1; then
        xcode-select --install > /dev/null 2>&1 || true
        stop "Dekko builds its tools on your Mac and needs Apple's command line tools. macOS is asking you to install them now. Run this again when that is done."
      fi ;;
    Linux)
      for run in git python3 systemctl pactl; do command -v "$run" > /dev/null || missing="$missing $run"; done
      [ -z "$missing" ] || stop "Dekko needs these programs, which are not here:$missing" ;;
    *) stop "Dekko runs on macOS and Linux." ;;
  esac
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' || stop "Dekko needs Python 3.9 or later."

  if [ -d "$place/.git" ]; then
    say "Updating $place"
    git -C "$place" pull --quiet --ff-only || stop "$place could not be updated. If you changed files in it, move it away and run this again."
  elif [ -e "$place" ]; then
    stop "$place is there already and is not Dekko. Set DEKKO_DIR to another folder."
  else
    say "Getting Dekko into $place"
    # without the website, its pictures and the tests: they are nearly all of it, and nothing here needs them
    git clone --quiet --depth 1 --no-checkout --filter=blob:none "$from" "$place" 2> /dev/null || git clone --quiet --depth 1 --no-checkout "$from" "$place"
    git -C "$place" config core.sparseCheckout true
    mkdir -p "$place/.git/info"
    printf '%s\n' '/*' '!/docs/media/' '!/site/' '!/tests/' > "$place/.git/info/sparse-checkout"
    git -C "$place" checkout --quiet
  fi

  place=$(CDPATH='' cd "$place" && pwd)
  run=$place/dekko
  if [ -L "$link" ] || [ ! -e "$link" ]; then
    mkdir -p "${link%/*}"
    ln -sf "$place/dekko" "$link"
    case ":$PATH:" in *":${link%/*}:"*) run=dekko ;; esac
  fi

  if ! curl -fs --noproxy '*' -m 3 -o /dev/null http://127.0.0.1:8765/api/state; then
    say "" "Dekko is here. It needs PhoneBox, which does not answer on this computer yet:" \
      "  1. Install PhoneBox and connect your phone: https://github.com/ersinkoc/phonebox" \
      "  2. $run settings" "" "To look around first, without a phone: $run demo"
    return
  fi
  say "Opening Dekko's settings. Later: $run settings, $run update, $run uninstall"
  [ -n "${DEKKO_NO_OPEN:-}" ] || "$place/dekko" settings < /dev/null
}

main
