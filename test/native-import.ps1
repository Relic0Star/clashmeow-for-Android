# Run the Rust mobile importer on the build machine, without Android or a VPN.
param([string]$SourceDir)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$test = "$root\build\import-host"
New-Item -ItemType Directory -Force "$test\src\import" | Out-Null
if (!$SourceDir) {
    $SourceDir = "$test\input"
    New-Item -ItemType Directory -Force $SourceDir | Out-Null
    tar -xzf "$root\native-source.tar.gz" -C $SourceDir ffi/src/lib.rs ffi/src/import/mod.rs ffi/src/import/links.rs
    if ($LASTEXITCODE) { throw 'Cannot extract importer' }
}
$src = (Resolve-Path "$SourceDir\ffi\src").Path
$lib = [IO.File]::ReadAllText("$src\lib.rs")
$start = $lib.IndexOf('mod config {')
$end = $lib.IndexOf('mod import;', $start)
if ($start -lt 0 -or $end -lt $start) { throw 'Cannot find native ProxyConfig' }
[IO.File]::WriteAllText("$test\src\lib.rs", $lib.Substring($start,$end-$start) + 'mod import;')
$module = [IO.File]::ReadAllText("$src\import\mod.rs")
# The preview function contacts a running Android VPN and is outside these tests.
$start = $module.IndexOf('fn preview(')
$end = $module.IndexOf('#[cfg(test)]', $start)
if ($start -lt 0 -or $end -lt $start) { throw 'Cannot isolate the preview function' }
[IO.File]::WriteAllText("$test\src\import\mod.rs", $module.Substring(0,$start) +
    'fn preview(_: &str) -> Option<String> { panic!("VPN unavailable in import tests") }' +
    [Environment]::NewLine + $module.Substring($end))
Copy-Item "$src\import\links.rs" "$test\src\import\links.rs" -Force
@"
[package]
name = "meow-mobile-validation"
version = "0.1.0"
edition = "2021"

[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
serde_yaml = "0.9"
percent-encoding = "2"
base64 = "0.22"
url = "2"
once_cell = { version = "1", features = ["std"] }
hickory-proto = { version = "=0.26.3", default-features = false, features = ["std"] }
"@ | Set-Content -Encoding utf8 "$test\Cargo.toml"
cargo test --manifest-path "$test\Cargo.toml" --lib -- --nocapture
if ($LASTEXITCODE) { throw 'Import tests failed' }
