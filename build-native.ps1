param(
    [string]$Ndk = $env:ANDROID_NDK_HOME,
    [string]$SourceDir,
    [string]$TargetDir = $env:CARGO_TARGET_DIR,
    [ValidateSet('aarch64-linux-android','armv7-linux-androideabi','x86_64-linux-android')]
    [string[]]$Targets = @('aarch64-linux-android','armv7-linux-androideabi','x86_64-linux-android'),
    [int]$Jobs = 8
)
$ErrorActionPreference = 'Stop'
if (!$Ndk) { throw 'Set ANDROID_NDK_HOME to the extracted r27d directory.' }
$Ndk = (Resolve-Path $Ndk).Path
$bin = "$Ndk\toolchains\llvm\prebuilt\windows-x86_64\bin"
if (!(Test-Path "$bin\llvm-ar.exe")) { throw 'Windows Android NDK not found' }
foreach ($name in 'ninja','perl','cmake','cargo','rustc') { Get-Command $name | Out-Null }
$archive = "$PSScriptRoot\native-source.tar.gz"
$work = "$PSScriptRoot\build\native-win"
New-Item -ItemType Directory -Force $work | Out-Null
if (!$SourceDir) {
    $revision = (Get-FileHash $archive).Hash.Substring(0,16)
    $SourceDir = "$work\$revision"
    if (!(Test-Path "$SourceDir\.extracted")) {
        New-Item -ItemType Directory -Force $SourceDir | Out-Null
        tar -xzf $archive -C $SourceDir
        if ($LASTEXITCODE) { throw 'Native source extraction failed' }
        Set-Content "$SourceDir\.extracted" $revision
    }
}
$SourceDir = (Resolve-Path $SourceDir).Path
if (!$TargetDir) { $TargetDir = "$work\target" }
$env:CARGO_TARGET_DIR = [IO.Path]::GetFullPath($TargetDir)
$env:ANDROID_NDK_HOME = $env:NDK = $Ndk
$env:BORING_BSSL_RUST_CPPLIB = 'c++_static'
$env:CMAKE_GENERATOR = 'Ninja'
$env:CMAKE_POLICY_VERSION_MINIMUM = '3.5'
$env:CARGO_PROFILE_RELEASE_OPT_LEVEL = '2'
$env:CARGO_PROFILE_RELEASE_DEBUG = '0'
$env:CARGO_PROFILE_RELEASE_STRIP = 'symbols'
$abis = @{'aarch64-linux-android'='arm64-v8a';'x86_64-linux-android'='x86_64';'armv7-linux-androideabi'='armeabi-v7a'}
Push-Location "$SourceDir\ffi"
try {
    foreach ($target in $Targets) {
        $abi = $abis[$target]
        $t = $target.Replace('-','_')
        $u = $t.ToUpperInvariant()
        $triple = $target.Replace('armv7-','armv7a-')
        $env:BINDGEN_EXTRA_CLANG_ARGS = "--target=$($triple)24 --sysroot=$bin\..\sysroot -resource-dir=$bin\..\lib\clang\18".Replace('\','/')
        $tc = "$work\$target.cmake"
        @("set(ANDROID_ABI $abi)","set(ANDROID_PLATFORM android-24)","set(ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES ON)",
          "include(`"$($Ndk.Replace('\','/'))/build/cmake/android.toolchain.cmake`")") | Set-Content -Encoding utf8 $tc
        $clang = "$bin\$($triple)24-clang"
        [Environment]::SetEnvironmentVariable("CC_$t","$clang.cmd")
        [Environment]::SetEnvironmentVariable("CXX_$t","$clang++.cmd")
        [Environment]::SetEnvironmentVariable("AR_$t","$bin\llvm-ar.exe")
        [Environment]::SetEnvironmentVariable("CARGO_TARGET_$($u)_LINKER","$clang.cmd")
        [Environment]::SetEnvironmentVariable("CARGO_TARGET_$($u)_RUSTFLAGS",'-C link-arg=-Wl,-z,max-page-size=16384')
        [Environment]::SetEnvironmentVariable("CMAKE_TOOLCHAIN_FILE_$t",$tc)
        [Environment]::SetEnvironmentVariable("CMAKE_TOOLCHAIN_FILE_$target",$tc)
        cargo build --release --locked -j $Jobs --target $target
        if ($LASTEXITCODE) { throw "Native build failed for $abi" }
    }
    foreach ($target in $Targets) {
        $dest = "$PSScriptRoot\lib\$($abis[$target])"
        New-Item -ItemType Directory -Force $dest | Out-Null
        Copy-Item -LiteralPath "$env:CARGO_TARGET_DIR\$target\release\libmeow_android_ffi.so" -Destination $dest -Force
    }
} finally { Pop-Location }
