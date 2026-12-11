#!/bin/sh
# Downloads the OpenIDEA plugin SDK of one release into .sdk/ (sparse and shallow: a few megabytes).
# The component is built against this SDK, so it imports only what that release's IDE provides.
set -eu
tag="${1:-v0.1.58}"
root="$(cd "$(dirname "$0")/.." && pwd)"
dir="$root/.sdk"
if [ -f "$dir/TAG" ] && [ "$(cat "$dir/TAG")" = "$tag" ]; then
  echo "SDK $tag is already in .sdk"
  exit 0
fi
rm -rf "$dir"
git clone --quiet --depth 1 --branch "$tag" --filter=blob:none --sparse https://github.com/l0ng-ai/openidea.git "$dir"
git -C "$dir" sparse-checkout set sdk/rust/openidea-plugin wit
echo "$tag" > "$dir/TAG"
echo "SDK $tag in .sdk"
