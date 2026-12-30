# Clash Meow for Android

[Clash Meow 系列](https://github.com/Relic0Star/clash-meow)的 Android 客户端。使用 Meow 内核和 Android VPN 接口，在手机上管理订阅、选择节点、按应用分流。支持简体中文、繁體中文、English 和日本語。

[下载 Android APK](https://github.com/Relic0Star/clashmeow-for-Android/releases/latest) · [Windows 版](https://github.com/Relic0Star/clash-meow) · [构建与测试](#界面测试) · [反馈问题](https://github.com/Relic0Star/clashmeow-for-Android/issues)

![断开状态、节点测速与深色模式](docs/screenshots/overview.png)

> 截图来自界面测试，使用模拟节点和流量。安装包不附带订阅。当前为测试版，已验证界面交互和 APK 签名，尚未在 Android 真机验证 VPN 授权及转发。

## 开始使用

1. 从 [Android Releases](https://github.com/Relic0Star/clashmeow-for-Android/releases/latest) 下载通用 APK。支持 Android 7.0 及以上版本，需使用较新的 Android System WebView。可用同页的 `SHA256SUMS.txt` 核对文件。
2. 首次启动默认直连。点「导入订阅」，添加 HTTPS 订阅、选择本地文件，或粘贴 YAML 和节点分享链接。选中要使用的配置。
3. 点击底部导航栏上方的蓝色 ▶，按系统提示授权 VPN。进入「节点」选择代理组和节点，支持按地区搜索、批量测速和按延迟排序。绿色 ■ 可断开连接。
4. 在「分流」中选择哪些应用经过 VPN。保存前先断开连接。Android 同一用户通常只能同时使用一个 VPN，点击「加速器」并确认后会断开当前 VPN。

![订阅用量、应用分流和链式代理](docs/screenshots/features.png)

在可手选的代理组里完成「批量测速」后，点「复测优选」。应用从当前筛选结果中选出最多三个最快的订阅节点，各追加两次测试。只推荐连续三次成功且延迟中位数最低的节点，确认后才会切换。节点卡片显示最近一次结果。

首页按配置中的顺序显示默认策略组的选择，优先显示未隐藏的组。全局模式读取 GLOBAL。首页只查询组名、当前选择和最近一次延迟。节点页按需读取内核列表，点「加载更多」时保留已经显示的卡片。离线查看节点、设置代理链或进入安全保护时，应用才会解析配置中的节点详情。

使用 `proxy-providers` 的配置可在连接后查看动态节点的协议、测速并复测优选。只包含动态节点的新订阅会显示「动态节点」，已有订阅可在断开后刷新以更新标记。代理链和安全保护仍只使用能从本地配置核实的静态节点。

## 订阅兼容性

HTTPS 订阅、文件、粘贴内容和刷新共用导入逻辑。原有 Clash YAML 继续使用内核解析。升级后需刷新旧订阅或重新导入本地文件，才能补上旧版跳过的节点。

- sing-box JSON 仅转换 `outbounds` 中支持的节点，生成手动选择组。不会沿用原文件的规则、DNS、入站、选择组及自动测速策略。支持常用的 VLESS、VMess AEAD、Trojan、Shadowsocks、Hysteria 2、AnyTLS、SOCKS5 和 HTTP(S) 配置。带有无法映射的证书、前置代理或传输选项时会跳过对应节点。订阅卡片显示跳过数量。
- VLESS 分享链接新增 XHTTP 和 SplitHTTP 的 `stream-one` 模式。显式 `auto` 仅接受不分离下行的 REALITY 配置。暂不支持 `packet-up`、`stream-up` 和额外下载配置。VLESS 可识别 `websocket`、`http2`、`http-upgrade` 别名，Trojan 可识别 `websocket`。
- VMess 和 Trojan 支持标准 gRPC Gun 传输，可从 Clash YAML、分享链接和兼容的 sing-box JSON 导入。仅支持服务名选项，不支持 multi 模式。使用 TLS 且显式设置 ALPN 时，请把 `h2` 放在第一位。
- Android 内核新增 WireGuard、TrustTunnel（HTTP/2 和 HTTP/3）和 MASQUE 出站支持。三者使用 Clash YAML 配置，未添加对应的分享链接和 sing-box 转换。MASQUE 仅支持 Cloudflare WARP 的 QUIC `cf-connect-ip`。网络保护与链式代理仍按各自的条件筛选节点。
- 暂不支持 TUIC、SSR 和 Hysteria 1。Hysteria 2 使用内核的 BBRv2，上传带宽字段不会启用 Brutal。

## 连接与分流

批量测速最多同时测试 5 个节点，每个限时 6 秒。点「重测失败项」只重试本轮失败或超时的节点，保持原测速地址，最多同时测试 2 个节点，每个限时 10 秒。成功结果会保留。点停止、更改搜索条件、离开节点页、切换组或重连都会取消排队和进行中的手动测速。已取消的结果不会覆盖新一轮读数。

VPN 运行中可切换静态配置。应用先校验新配置，切换失败时尝试恢复原配置。涉及代理提供器、规则提供器、链式代理或网络保护时，请先断开并按提示操作。刷新其他订阅时，断开 VPN 无需等待下载完成。

「更多 → 网络设置」默认开启「统一延迟」，手动测速使用 Cloudflare 的 HTTPS 204 地址。内核复用同一条连接，计量第二次请求的响应时间。若第二次请求传输失败，内核可回退到第一次的完整耗时。关闭开关并选择 Google Gstatic 可对照旧版的完整连接耗时。两种方式都要求返回 204。测速方式会影响读数和自动选择组的排序，不会缩短线路本身的往返时间。

断开 VPN 后保存设置并重新连接。内核启动时直接应用统一延迟和 TCP 并发连接设置，首次启用或更改测速方式时只启动一次。节点页显示内核确认的模式。若无法确认，页面只显示测试地址。保护模式仍禁用测速。加载订阅详情时，内核会一次返回所有节点的保护模式兼容状态，避免按节点重复调用 JNI。

- **概览** 显示本次流量、实时网速、当前配置和节点。可切换规则、全局或直连模式。点流量区域可查看连接详情。
- **应用分流** 支持全部应用、仅选中、绕过和游戏分流。游戏分流需要 Android 10 以上和支持 UDP 的本机 SOCKS5 服务。
- **链式代理** 按入口、中继、出口的顺序添加节点。启用后使用规则模式，只转发 TCP，阻断 UDP。
- **网络保护** 可选择兼容的加密节点与 DoH 服务器。若需在 VPN 断开时阻止联网，请在 Android 系统设置里检查「始终开启 VPN」和「阻止未使用 VPN 的连接」。

## 版本与安装

当前版本为 `0.1.18-android.11`，包名 `io.github.relic0star.clashmeow`，versionCode 1018011。最低 API 24，目标 API 36。包含 arm64-v8a、armeabi-v7a、x86_64 三种架构。此 APK 使用与 android.10 相同的测试签名。签名不同的安装包无法直接覆盖，请先备份配置。

## 贡献者

感谢 [@Lhatage](https://github.com/Lhatage) 参与 Clash Meow for Android 项目。


## 界面测试

导入回归样例在 `test/ImportCompatTest.java`。使用 JDK 和 Android org.json 兼容库编译该文件及 `src/ImportCompat.java`，加 `-ea` 运行 `io.github.relic0star.clashmeow.ImportCompatTest`，首个参数为输出文件路径。原生源码的 `base/crates/meow-config/tests/fixtures/android-import.json` 保存该测试输出的合成配置。在 `base` 下运行以下命令检查配置解析和本机回环传输。测试不包含公网节点握手。

```bash
cargo test -p meow-config --features anytls,wireguard,masque,trusttunnel-h3 --lib proxy_parser::tests::
cargo test -p meow-config --features anytls,wireguard,masque,trusttunnel-h3 --test android_import
cargo test -p meow-transport --features grpc --test grpc_test
cargo test -p meow-proxy --features anytls,wireguard,masque,trusttunnel-h3,trojan --test wireguard_integration --test trusttunnel_integration --test trojan_integration
```

在 Windows 上用 `pwsh -File .\test\native-import.ps1` 直接测试归档里的 Rust 导入模块。脚本仅替换依赖运行中 VPN 的双跳预览函数，覆盖分享链接、混合列表和 1,200 个节点的批量判断。计时包含配置解析和 JSON 转换，不包含 JNI、界面渲染和网络请求。

可用 Node.js 20 以上版本运行 `node test/delay-core.cjs <Meow可执行文件路径>`。脚本在独立临时目录启动 Meow 0.32.0，用回环 HTTP 服务验证完整请求、同连接复测和关闭开关后的结果。此测试不包含 Android JNI、实际节点或公网 TLS 握手。

运行 `node test/latency.cjs` 测量 1,200 个模拟节点的首页响应字节数、分页创建的卡片数和切换开销。可追加 android.10 源码目录作为参数进行对照。运行 `node test/node-session.cjs` 检查动态节点、测速取消、失败回滚、跨配置隔离和空闲刷新。两项测试使用模拟接口，耗时不代表真机网络延迟。

安装 Node.js、Playwright 和 Microsoft Edge 后，在源码根目录执行 `node test/mobile-ui.cjs`。脚本用演示数据模拟 Android 接口，默认把截图写到 build/ui。测试覆盖页面切换、导入、测速取消、分流选择、深色模式、四种语言和多种屏幕宽度。设备上的 VPN 授权与转发请按下方模拟器步骤另行验证。

## 在 Windows 重建 APK

使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36.0.0。解压至短路径，设置 ANDROID_HOME 和 JAVA_HOME，进入包含 AndroidManifest.xml 的目录执行以下命令。

```powershell
pwsh -File .\build.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME
adb install -r .\build\Clash-Meow.apk
```

使用 SDK 的 aapt2、javac、D8、zipalign 和 apksigner。默认在 build 下产生测试签名 local.p12 与 local.pass。两者均需保密，切勿提交 build 目录。已有签名可在构建前通过环境变量 MEOW_KEYSTORE 和 MEOW_PASS 指定，使用仅含一个私钥条目、同一密钥库和条目密码的密钥库。新生成的测试签名无法覆盖其他签名的同包名应用。换签前先备份配置。发布时使用团队管理的正式签名并递增 versionCode。

## 重编译原生内核

一般修改 Java 或页面时可直接使用 lib 内的预编译库。请保持三套库与本版 Java 接口一致。准备 Rust 和 rustup、Android NDK r27d、C/C++ 构建工具、libclang、CMake、Perl 及可用的 crates.io 网络或缓存。使用不带空格的短路径。若 bindgen 找不到 libclang，设置 LIBCLANG_PATH。

Windows 使用 PowerShell 7 和 Visual Studio C++ 构建工具，将 Ninja、Perl、LLVM 和 CMake 加入 PATH。设置 ANDROID_NDK_HOME 后执行以下命令。默认解压到 build/native-win 下按归档哈希命名的子目录。已有完整源码目录时可传入 `-SourceDir`，目录中应包含 base 和 ffi。脚本成功后会更新 lib，再执行 build.ps1 生成 APK。

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
pwsh -File .\build-native.ps1
```

Linux x86_64 或 WSL 需安装 Make，并在 Linux 文件系统内构建。

```bash
export ANDROID_NDK_HOME="$HOME/android-ndk-r27d"
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
bash build-native.sh
# 只重建一个架构可执行
bash build-native.sh aarch64-linux-android
```

Linux 脚本将 native-source.tar.gz 解压至 build/android-native 下按归档哈希命名的子目录。base 为工作区源码，ffi 为 JNI 源码与 Cargo.lock。后续复用相同归档的解压目录，日志按 ABI 保存在该目录下。修改内核后同步 lib 目录至 Windows，再执行 build.ps1。更新原生源码归档时仅纳入 base、ffi/src、ffi/build.rs、ffi/Cargo.toml 和 ffi/Cargo.lock，排除 target、缓存和密钥。

## 代码入口

- src/Main.java 负责本地 WebView、页面桥接、文档选择器和 VPN 授权。assets/mobile.js 和 mobile.css 实现手机导航、状态、节点和管理页面。
- src/Tunnel.java 处理前台服务、VPN 接口、按包名分流、控制器令牌、网络切换与恢复。src/MeowCore.java 声明 JNI 接口。
- src/Config.java 负责清理桌面监听配置、组装链路、游戏策略和保护规则。src/Store.java 负责订阅、原子文件替换和偏好。src/Resolver.java 负责 DoH 探测。
- 原生源码中的 ffi/src/engine.rs 与 tun2socks.rs 负责启动内核和转发，ffi/src/import 包含导入逻辑。ffi/src/mobile.rs 提供只读节点数据，ffi/src/probe/mod.rs 复用内核的 HTTPS 测速和取消机制。
- 应用私有目录可能含订阅凭据和节点配置，未额外加密，禁止随包分发。不要在缺乏信任的设备上导入生产凭据。节点测速会访问外部测试地址。

## 在 AOSP 模拟器复测

设置好 SDK 和 JDK 后，使用独立的 AOSP 测试模拟器。将下面的序列号替换为 `adb devices` 中的模拟器序列号。

```powershell
pwsh -File .\test\android-core.ps1 -Serial emulator-5554
```

脚本使用对应架构的实际内核，在模拟器临时目录中运行测试 DEX，完成后删除该目录。默认只访问本地回环，测试 1,200 个静态节点、动态节点、控制器选择和取消连接。若要验证公网 HTTPS 204 响应，先在独立终端运行 `node test/local.cjs --https204`，再给测试脚本加 `-Online`。此时只转发两个固定测速服务的 TLS 连接。示例节点位于开发机，测量结果不能代表订阅线路。

手动复测时，在独立终端运行 `node test/local.cjs` 和 `node test/invalid.cjs`。这两个测试服务仅监听开发机回环地址，写入当前目录 traffic.log。默认节点为模拟 HTTP 响应端。可使用 `--stall` 挂起测速以验证停止行为。

1. 执行 `adb reverse tcp:18676 tcp:18676`，在订阅页添加 `http://127.0.0.1:18676/profile`。应显示两个示例节点。
   同一地址下的 `/second` 是另一份静态配置，`/provider` 只有动态节点，`/slow` 从第二次读取起延迟 8 秒返回，便于验证刷新时能否断开。
2. 开启 VPN 并授权。在 adb shell 内执行 `printf "GET / HTTP/1.0\r\n\r\n" | toybox nc -w 3 10.0.2.2 18676`。按选择的节点检查 MEOW-18677 或 MEOW-18678 响应，直连返回 MEOW-DIRECT-OK。双跳检查日志中 CONNECT 和 CHAIN 行的端口顺序。
3. 切到直连配置，执行 `adb reverse tcp:18676 tcp:18680`，刷新示例订阅应报错，重新选用原配置并验证节点仍可用。路径 /guard 返回两个虚拟 Trojan 节点，仅用于检查保护规则和恢复流程。
4. 执行 `adb shell dumpsys connectivity` 查看 VPN 路由和应用 UID 范围。结束后断开 VPN，执行 `adb reverse --remove tcp:18676`，停止两个 Node 进程。

## 版本和来源

- [Clash Meow v0.1.18](https://github.com/Relic0Star/clash-meow/tree/20fe653a978e36a631524ef6cc1ae50e6c4cebee) 的配置、分享链接解析、界面素材和 Meow 0.32.0 相关变更。内核基于 [meow-rs](https://github.com/meow-rs/meow-rs/tree/1409ded27b5c4c61ef68e96b4387102c9fc995d8)，合入发行源码中 meow-common 和 meow-proxy 的 src，并针对 Android 调整。
- JNI 基于 [meow-android](https://github.com/meow-rs/meow-android/tree/9f5fbc9cca3d6fada3ae87e81cc143b555b28986)。GeoIP 和 ASN 数据取自该项目 v1.0.11 通用 APK，原包 SHA-256 为 d54693cf7588b46177a757ec051cb070646de779dcc333be0fc85c8867a1b710。
- 许可和署名见 assets/NOTICE.txt、assets/LICENSE、assets/meow-LICENSE、assets/LICENSE.flag-icons.txt 及内核源码。This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com.
- 随附的地理数据库沿用上游数据。请阅读 [GeoLite 使用条款](https://www.maxmind.com/en/geolite/eula) 和 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
