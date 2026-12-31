#!/usr/bin/env bash
# Gets Dekko and opens its settings page: https://github.com/Aryan-Techie/phonebox-dekko
#
#   curl -fsSL https://raw.githubusercontent.com/Aryan-Techie/phonebox-dekko/main/install.sh | bash
#
# It puts Dekko's newest release in ~/.dekko and a command `dekko` in ~/.local/bin. Nothing goes on the phone and nothing is
# started before you press Apply on the settings page. It never asks for a password. Later `dekko update` says what is new, and
# gets it after your yes.
set -eu

say() { printf '%s\n' "$@"; }
stop() { printf '%s\n' "$*" >&2; exit 1; }

# the files of a commit, in a folder that has none yet
fill() {
  git -C "$1" config core.sparseCheckout true &&
    mkdir -p "$1/.git/info" &&
    printf '%s\n' '/*' '!/docs/media/' '!/site/' '!/tests/' > "$1/.git/info/sparse-checkout" &&
    git -C "$1" checkout --quiet --force -B main "$2" &&
    # so that git knows where main comes from, for whoever wants to pull by hand
    git -C "$1" config remote.origin.fetch '+refs/heads/main:refs/remotes/origin/main' &&
    git -C "$1" config branch.main.remote origin &&
    git -C "$1" config branch.main.merge refs/heads/main
}

# the line that brings missing programs, for the systems whose names for them are known
get() {
  local with packages="" run python=python3 sound=pulseaudio-utils
  if command -v apt-get > /dev/null; then with="apt install"
  elif command -v dnf > /dev/null; then with="dnf install"
  elif command -v zypper > /dev/null; then with="zypper install"
  elif command -v pacman > /dev/null; then with="pacman -S" python=python sound=libpulse
  else return 0; fi
  for run in "$@"; do
    case $run in python3) run=$python ;; pactl) run=$sound ;; esac
    packages="$packages $run"
  done
  printf '\nThis gets them: sudo %s%s\nThen run it again.' "$with" "$packages"
}

# all of it is one function, so that half a download does nothing
main() {
  local from=${DEKKO_FROM:-https://github.com/Aryan-Techie/phonebox-dekko} releases=${DEKKO_RELEASES:-https://github.com/Aryan-Techie/phonebox-dekko/releases} tag="" commit="" place=${DEKKO_DIR:-$HOME/.dekko} link=$HOME/.local/bin/dekko missing="" run
  [ "$(id -u)" != 0 ] || stop "Run this as yourself, not as root."

  case $(uname -s) in
    Darwin)
      [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 14 ] || stop "Dekko needs macOS 14 or later."
      if ! xcode-select -p > /dev/null 2>&1; then
        xcode-select --install > /dev/null 2>&1 || true
        stop "Dekko builds its tools on your Mac and needs Apple's command line tools. macOS is asking you to install them now. Run this again when that is done."
      fi ;;
    Linux)
      command -v systemctl > /dev/null || stop "Dekko's helpers run as services of systemd, and this system has none."
      for run in curl git python3 pactl; do command -v "$run" > /dev/null || missing="$missing $run"; done
      [ -z "$missing" ] || stop "Dekko needs these programs, which are not here:$missing$(get $missing)" ;;
    *) stop "Dekko runs on macOS and Linux." ;;
  esac
  python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))' || stop "Dekko needs Python 3.9 or later."

  # which one is the newest, and which commit it is
  read -r tag commit <<EOF
$(curl -fsSL "$releases/latest/download/release.json" | python3 -c 'import json, re, sys
r = json.load(sys.stdin)
if re.fullmatch(r"\d+\.\d+\.\d+", r["version"]) and re.fullmatch("[0-9a-f]{40}", r["commit"]): print("v" + r["version"], r["commit"])' 2> /dev/null)
EOF
  [ -n "$commit" ] || stop "GitHub does not say which release is the newest. Nothing was changed. Try again in a while."

  if [ -d "$place/.git" ] && [ ! -e "$place/dekko" ] && [ "$(git -C "$place" config remote.origin.url)" = "$from" ]; then
    say "Finishing what was interrupted in $place"
    { git -C "$place" fetch --quiet --no-tags --depth 1 --filter=blob:none origin "refs/tags/$tag" 2> /dev/null || git -C "$place" fetch --quiet --no-tags --depth 1 origin "refs/tags/$tag"; } &&
      [ "$(git -C "$place" rev-parse 'FETCH_HEAD^{commit}')" = "$commit" ] && fill "$place" "$commit" ||
      stop "$place could not be finished. If that stays so, move it away and run this again."
  elif [ -d "$place/.git" ]; then
    say "Updating $place to $tag"
    git -C "$place" fetch --quiet --no-tags origin "refs/tags/$tag" && [ "$(git -C "$place" rev-parse 'FETCH_HEAD^{commit}')" = "$commit" ] && git -C "$place" merge --quiet --ff-only "$commit" ||
      stop "$place could not be updated. If you changed files in it, move it away and run this again."
  elif [ -e "$place" ]; then
    stop "$place is there already and is not Dekko. Set DEKKO_DIR to another folder."
  else
    say "Getting Dekko ${tag#v} into $place"
    # without the website, its pictures and the tests: they are nearly all of it, and nothing here needs them
    git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$tag" --no-checkout --filter=blob:none "$from" "$place" 2> /dev/null ||
      git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$tag" --no-checkout "$from" "$place"
    if [ "$(git -C "$place" rev-parse HEAD)" != "$commit" ]; then
      rm -rf "$place"
      stop "What came as $tag is not what the release says. Nothing was changed."
    fi
    fill "$place" "$commit" || stop "The rest of Dekko did not come. Run this again to finish."
  fi

  place=$(CDPATH='' cd "$place" && pwd)
  run=$place/dekko
  if [ -L "$link" ] || [ ! -e "$link" ]; then
    mkdir -p "${link%/*}"
    ln -sf "$place/dekko" "$link"
    case ":$PATH:" in *":${link%/*}:"*) run=dekko ;; esac
  fi

  if ! curl -fs --noproxy '*' -m 3 -o /dev/null http://127.0.0.1:8765/api/state; then
    say "" "Dekko is here. It needs PhoneBox, which does not answer on this computer yet. Dekko's settings page leads you there, in three steps." \
      "To look around first, without a phone: $run demo" ""
  fi
  say "Opening Dekko's settings. Later: $run settings, $run update, $run rollback, $run uninstall"
  [ -n "${DEKKO_NO_OPEN:-}" ] || "$place/dekko" settings < /dev/null
}

main
