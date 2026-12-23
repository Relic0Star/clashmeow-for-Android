#!/usr/bin/env bash
set -euo pipefail
W="$(cd "$(dirname "$0")" && pwd)"
D="$W/build/android-native/$(sha256sum "$W/native-source.tar.gz" | cut -c1-16)"
mkdir -p "$D"
if ! test -f "$D/.extracted"; then
  tar -xzf "$W/native-source.tar.gz" -C "$D"
  touch "$D/.extracted"
fi
cd "$D/ffi"
export NDK="$ANDROID_NDK_HOME" BORING_BSSL_RUST_CPPLIB=c++_static CMAKE_POLICY_VERSION_MINIMUM=3.5
export CARGO_PROFILE_RELEASE_OPT_LEVEL=2 CARGO_PROFILE_RELEASE_DEBUG=0 CARGO_PROFILE_RELEASE_STRIP=symbols
if [ "$#" -eq 0 ]; then set -- aarch64-linux-android armv7-linux-androideabi x86_64-linux-android; fi
B=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin
for target in "$@"; do
case $target in
aarch64-linux-android) abi=arm64-v8a; triple=$target;;
x86_64-linux-android) abi=x86_64; triple=$target;;
armv7-linux-androideabi) abi=armeabi-v7a; triple=armv7a-linux-androideabi;;
*) echo "Unsupported target $target" >&2; exit 2;;
esac
t=$(echo "$target"|tr '-' '_')
u=$(echo "$t"|tr a-z A-Z)
export BINDGEN_EXTRA_CLANG_ARGS="--target=${triple}24 --sysroot=$B/../sysroot -resource-dir=$B/../lib/clang/18"
cc=$B/${triple}24-clang
printf 'set(ANDROID_ABI %s)\nset(ANDROID_PLATFORM android-24)\nset(ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES ON)\ninclude(%s/build/cmake/android.toolchain.cmake)\n' "$abi" "$NDK" >"$D/$target.cmake"
export "CC_$t=$cc" "CXX_$t=$cc++" "AR_$t=$B/llvm-ar" "CARGO_TARGET_${u}_LINKER=$cc" "CARGO_TARGET_${u}_RUSTFLAGS=-C link-arg=-Wl,-z,max-page-size=16384"
export "CMAKE_TOOLCHAIN_FILE_$t=$D/$target.cmake"
env "CMAKE_TOOLCHAIN_FILE_$target=$D/$target.cmake" cargo build --locked -j "${JOBS:-8}" --release --target "$target" >"$D/$abi.log" 2>&1
mkdir -p "$W/lib/$abi"
cp "${CARGO_TARGET_DIR:-target}/$target/release/libmeow_android_ffi.so" "$W/lib/$abi/"
done
