#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION="${1:-}"
OUT_DIR="${2:-$ROOT/artifacts}"
PUBLISH_OUT="${3:-}"

if [[ -z "$VERSION" ]]; then
  VERSION="$(sed -n 's:.*<Version>\([^<]*\)</Version>.*:\1:p' "$ROOT/desktop/SailwindChartroom.csproj" | head -n1)"
fi
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "Invalid version: $VERSION" >&2
  exit 1
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/chartroom-flatpak-XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

STAGE="$WORK/stage"
mkdir -p "$STAGE/publish" "$OUT_DIR"

echo "Publishing Sailwind Chartroom $VERSION (linux-x64)..."
dotnet publish "$ROOT/linux/SailwindChartroom.Linux.csproj" \
  -c Release \
  -r linux-x64 \
  --self-contained true \
  -p:Version="$VERSION" \
  -o "$STAGE/publish"

if [[ -n "$PUBLISH_OUT" ]]; then
  mkdir -p "$PUBLISH_OUT"
  cp -a "$STAGE/publish/." "$PUBLISH_OUT/"
fi

cp "$ROOT/linux/flatpak/com.skeptic043.SailwindChartroom.yml" "$STAGE/"
cp "$ROOT/linux/flatpak/com.skeptic043.SailwindChartroom.desktop" "$STAGE/"
cp "$ROOT/linux/flatpak/com.skeptic043.SailwindChartroom.metainfo.xml" "$STAGE/"
cp "$ROOT/macos/Resources/AppIcon.iconset/icon_128x128.png" "$STAGE/icon_128x128.png"
cp "$ROOT/macos/Resources/AppIcon.iconset/icon_256x256.png" "$STAGE/icon_256x256.png"

echo "Building Flatpak..."
flatpak-builder --user --force-clean --disable-rofiles-fuse \
  --repo="$WORK/repo" \
  "$WORK/build" \
  "$STAGE/com.skeptic043.SailwindChartroom.yml"

BUNDLE="$OUT_DIR/SailwindChartroom-linux-x64-$VERSION.flatpak"
# Naming Flathub lets installing the bundle fetch the GNOME runtime when the player doesn't have it.
flatpak build-bundle --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo "$WORK/repo" "$BUNDLE" com.skeptic043.SailwindChartroom

test -s "$BUNDLE"
echo "Built Flatpak bundle: $BUNDLE"
