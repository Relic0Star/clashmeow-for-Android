param(
    [Parameter(Mandatory)] [ValidatePattern('^emulator-[0-9]+$')] [string] $Serial,
    [string] $Adb = 'adb',
    [string] $Sdk = $env:ANDROID_HOME,
    [string] $Jdk = $env:JAVA_HOME,
    [string] $Library,
    [int] $AdbPort = 5037,
    [switch] $Online
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = "$root\build\android-core-test"
$jar = "$Sdk\platforms\android-36\android.jar"
if (!(Test-Path $jar)) { $jar = "$Sdk\android-36\android.jar" }
$d8 = "$Sdk\build-tools\36.0.0\lib\d8.jar"
if (!(Test-Path $d8)) { $d8 = "$Sdk\android-16\lib\d8.jar" }
function Invoke-CoreTestDevice {
    & $Adb -P $AdbPort -s $Serial @args
    if ($LASTEXITCODE) { throw 'Android emulator test command failed' }
}
$abi = (Invoke-CoreTestDevice shell getprop ro.product.cpu.abi).Trim()
if ($abi -notin @('x86_64','arm64-v8a','armeabi-v7a')) { throw 'Unsupported ABI' }
if (!$Library) { $Library = "$root\lib\$abi\libmeow_android_ffi.so" }
New-Item -ItemType Directory -Force "$out\classes" | Out-Null
$stubs = Join-Path (Split-Path (Split-Path $d8)) 'core-lambda-stubs.jar'
& "$Jdk\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$stubs" -d "$out\classes" "$root\src\MeowCore.java" "$root\src\Config.java" "$root\src\Resolver.java" "$PSScriptRoot\AndroidCoreTest.java"
if ($LASTEXITCODE) { throw 'Test compile failed' }
& "$Jdk\bin\jar.exe" cf "$out\core.jar" -C "$out\classes" .
if ($LASTEXITCODE) { throw 'Test JAR failed' }
& "$Jdk\bin\java.exe" -Xmx256m -cp "$d8" com.android.tools.r8.D8 --release --lib "$jar" --min-api 24 --output "$out" "$out\core.jar"
if ($LASTEXITCODE) { throw 'D8 failed' }
$test = '/data/local/tmp/meow-core-' + [guid]::NewGuid().ToString('N')
Invoke-CoreTestDevice shell mkdir $test
try {
    Invoke-CoreTestDevice push "$out\classes.dex" "$test/classes.dex"
    Invoke-CoreTestDevice push $Library "$test/libmeow_android_ffi.so"
    Invoke-CoreTestDevice shell chmod 444 "$test/classes.dex"
    $mode = if ($Online) { 'online' } else { 'local' }
    Invoke-CoreTestDevice shell dalvikvm "-Djava.library.path=$test" -cp "$test/classes.dex" io.github.relic0star.clashmeow.AndroidCoreTest $test $mode
} finally {
    if ($test -match '^/data/local/tmp/meow-core-[a-f0-9]{32}$') {
        Invoke-CoreTestDevice shell rm -r $test
    }
}
