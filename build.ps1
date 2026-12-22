param([string]$Sdk=$env:ANDROID_HOME,[string]$Jdk=$env:JAVA_HOME,[string]$Destination="$PSScriptRoot\build\Clash-Meow.apk",[switch]$Quick)
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$bt="$Sdk\build-tools\36.0.0"
if(!(Test-Path $bt)){$bt="$Sdk\android-16"}
$jar="$Sdk\platforms\android-36\android.jar"
if(!(Test-Path $jar)){$jar="$Sdk\android-36\android.jar"}
function Confirm-Exit {if($LASTEXITCODE){throw "Build failed ($LASTEXITCODE)"}}
$java="$Jdk\bin\java.exe"
New-Item build,build\gen,build\classes,build\dex -Type Directory -Force|Out-Null
& "$bt\aapt2.exe" compile --dir res -o build\res.zip
Confirm-Exit
& "$bt\aapt2.exe" link --manifest AndroidManifest.xml -I $jar --java build\gen -o build\base.apk build\res.zip
Confirm-Exit
if(!$Quick) {
  $src=(Get-ChildItem src,build\gen -Recurse -Filter '*.java').FullName
  & "$Jdk\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$bt\core-lambda-stubs.jar" -d build\classes $src
  Confirm-Exit
  & "$Jdk\bin\jar.exe" cf build\program.jar -C build\classes .
  Confirm-Exit
  & $java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --release --lib $jar --min-api 24 --output build\dex build\program.jar
  Confirm-Exit
}
if(!(Test-Path lib\*\libmeow_android_ffi.so)){throw "No native engine"}
& "$Jdk\bin\jar.exe" uf build\base.apk -C build\dex classes.dex lib assets
Confirm-Exit
& "$bt\zipalign.exe" -f -P 16 4 build\base.apk build\aligned.apk
Confirm-Exit
if(!$env:MEOW_KEYSTORE){
  $env:MEOW_KEYSTORE="$pwd\build\local.p12"
  if(!(Test-Path $env:MEOW_KEYSTORE)){
    $env:MEOW_PASS=[guid]::NewGuid().ToString("N")
    $env:MEOW_PASS|Set-Content build\local.pass
    & "$Jdk\bin\keytool.exe" -genkeypair -alias meow -keystore $env:MEOW_KEYSTORE -storepass:env MEOW_PASS -keyalg RSA -keysize 3072 -validity 7300 -dname "CN=Clash Meow Android Local Test"
    Confirm-Exit
  }else{$env:MEOW_PASS=Get-Content build\local.pass}
}
& $java -jar "$bt\lib\apksigner.jar" sign --ks $env:MEOW_KEYSTORE --ks-pass env:MEOW_PASS --v4-signing-enabled false --out $Destination build\aligned.apk
Confirm-Exit
& $java -jar "$bt\lib\apksigner.jar" verify --verbose --print-certs $Destination
Confirm-Exit
Get-FileHash $Destination


