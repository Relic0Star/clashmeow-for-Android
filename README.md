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

## 连接与分流

批量测速最多同时测试 5 个节点，每个限时 6 秒。点「重测失败项」只重试本轮失败或超时的节点，保持原测速地址，最多同时测试 2 个节点，每个限时 10 秒。成功结果会保留。更改搜索条件、切换组或重连会停止排队，已发出的请求可能继续运行至超时。

「更多 → 网络设置」默认开启「统一延迟」，手动测速使用 Cloudflare 的 HTTPS 204 地址。内核复用同一条连接，计量第二次请求的响应时间。若第二次请求传输失败，内核可回退到第一次的完整耗时。关闭开关并选择 Google Gstatic 可对照旧版的完整连接耗时。两种方式都要求返回 204。测速方式会影响读数和自动选择组的排序，不会缩短线路本身的往返时间。

断开 VPN 后保存设置并重新连接。节点页显示内核确认的模式。当前预编译 Android 内核没有在启动时应用统一延迟，因此首次启用或变更模式时，应用在建立 VPN 前用临时的本地空配置初始化内核开关，随后再启动实际配置。若内核无法确认模式，页面只显示测试地址。保护模式仍禁用测速。

- **概览** 显示本次流量、实时网速、当前配置和节点。可切换规则、全局或直连模式。点流量区域可查看连接详情。
- **应用分流** 支持全部应用、仅选中、绕过和游戏分流。游戏分流需要 Android 10 以上和支持 UDP 的本机 SOCKS5 服务。
- **链式代理** 按入口、中继、出口的顺序添加节点。启用后使用规则模式，只转发 TCP，阻断 UDP。
- **网络保护** 可选择兼容的加密节点与 DoH 服务器。若需在 VPN 断开时阻止联网，请在 Android 系统设置里检查「始终开启 VPN」和「阻止未使用 VPN 的连接」。

## 版本与安装

当前版本为 `0.1.18-android.8`，包名 `io.github.relic0star.clashmeow`，versionCode 1018008。最低 API 24，目标 API 36。包含 arm64-v8a、armeabi-v7a、x86_64 三种架构。此 APK 使用与 android.6 相同的测试签名。签名不同的安装包无法直接覆盖，请先备份配置。

## 贡献者

感谢 [@Lhatage](https://github.com/Lhatage) 参与 Clash Meow for Android 项目。


## 界面测试

可用 Node.js 20 以上版本运行 `node test/delay-core.cjs <Meow可执行文件路径>`。脚本在独立临时目录启动 Meow 0.32.0，用回环 HTTP 服务验证完整请求、同连接复测和关闭开关后的结果。此测试不包含 Android JNI、实际节点或公网 TLS 握手。

运行 `node test/latency.cjs` 测量 1,200 个模拟节点的界面开销。可追加旧版源码目录作为参数进行对照。测试使用模拟接口，耗时不代表真机网络延迟。

安装 Node.js、Playwright 和 Microsoft Edge 后，在源码根目录执行 `node test/mobile-ui.cjs`。脚本用演示数据模拟 Android 接口，默认把截图写到 build/ui。测试覆盖页面切换、导入、测速取消、分流选择、深色模式、四种语言和多种屏幕宽度。设备上的 VPN 授权与转发请按下方模拟器步骤另行验证。

## 在 Windows 重建 APK

使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36.0.0。解压至短路径，设置 ANDROID_HOME 和 JAVA_HOME，进入包含 AndroidManifest.xml 的目录执行以下命令。

```powershell
pwsh -File .\build.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME
adb install -r .\build\Clash-Meow.apk
```

使用 SDK 的 aapt2、javac、D8、zipalign 和 apksigner。默认在 build 下产生测试签名 local.p12 与 local.pass。两者均需保密，切勿提交 build 目录。已有签名可在构建前通过环境变量 MEOW_KEYSTORE 和 MEOW_PASS 指定，使用仅含一个私钥条目、同一密钥库和条目密码的密钥库。新生成的测试签名无法覆盖其他签名的同包名应用。换签前先备份配置。发布时使用团队管理的正式签名并递增 versionCode。

## 重编译原生内核

一般修改 Java 或页面时可直接使用 lib 内的预编译库。修改内核时在 Linux x86_64 或 WSL 的 Linux 文件系统中构建，路径避免空格。准备 Rust 和 rustup、Android NDK r27d、C/C++ 构建工具、libclang、CMake、Perl、Make 及可用的 crates.io 网络或缓存。若 bindgen 找不到 libclang，设置 LIBCLANG_PATH。

```bash
export ANDROID_NDK_HOME="$HOME/android-ndk-r27d"
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
bash build-native.sh
# 只重建一个架构可执行
bash build-native.sh aarch64-linux-android
```

脚本首次解压 native-source.tar.gz 至 build/android-native。base 为工作区源码，ffi 为 JNI 源码与 Cargo.lock。后续使用解压后的源码，日志位于 build/android-native 下各 ABI 的 log 文件。修改内核后同步 lib 目录至 Windows，再执行 build.ps1。更新原生源码归档时仅纳入 base、ffi/src、ffi/build.rs、ffi/Cargo.toml 和 ffi/Cargo.lock，排除 target、缓存和密钥。

## 代码入口

- src/Main.java 负责本地 WebView、页面桥接、文档选择器和 VPN 授权。assets/mobile.js 和 mobile.css 实现手机导航、状态、节点和管理页面。
- src/Tunnel.java 处理前台服务、VPN 接口、按包名分流、控制器令牌、网络切换与恢复。src/MeowCore.java 声明 JNI 接口。
- src/Config.java 负责清理桌面监听配置、组装链路、游戏策略和保护规则。src/Store.java 负责订阅、原子文件替换和偏好。src/Resolver.java 负责 DoH 探测。
- 原生源码中的 ffi/src/engine.rs 与 tun2socks.rs 负责启动内核和转发，ffi/src/import 包含导入逻辑。
- 应用私有目录可能含订阅凭据和节点配置，未额外加密，禁止随包分发。不要在缺乏信任的设备上导入生产凭据。节点测速会访问外部测试地址。

## 在 AOSP 模拟器复测

在独立终端运行 `node test/local.cjs` 和 `node test/invalid.cjs`。这两个测试服务仅监听开发机回环地址，写入当前目录 traffic.log。测试节点为模拟 HTTP 响应端，不能当作实际代理。

1. 执行 `adb reverse tcp:18676 tcp:18676`，在订阅页添加 `http://127.0.0.1:18676/profile`。应显示两个示例节点。
2. 开启 VPN 并授权。在 adb shell 内执行 `printf "GET / HTTP/1.0\r\n\r\n" | toybox nc -w 3 10.0.2.2 18676`。按选择的节点检查 MEOW-18677 或 MEOW-18678 响应，直连返回 MEOW-DIRECT-OK。双跳检查日志中 CONNECT 和 CHAIN 行的端口顺序。
3. 切到直连配置，执行 `adb reverse tcp:18676 tcp:18680`，刷新示例订阅应报错，重新选用原配置并验证节点仍可用。路径 /guard 返回两个虚拟 Trojan 节点，仅用于检查保护规则和恢复流程。
4. 执行 `adb shell dumpsys connectivity` 查看 VPN 路由和应用 UID 范围。结束后断开 VPN，执行 `adb reverse --remove tcp:18676`，停止两个 Node 进程。

## 版本和来源

- [Clash Meow v0.1.18](https://github.com/Relic0Star/clash-meow/tree/20fe653a978e36a631524ef6cc1ae50e6c4cebee) 的配置、分享链接解析、界面素材和 Meow 0.32.0 相关变更。内核基于 [meow-rs](https://github.com/meow-rs/meow-rs/tree/1409ded27b5c4c61ef68e96b4387102c9fc995d8)，合入发行源码中 meow-common 和 meow-proxy 的 src，并针对 Android 调整。
- JNI 基于 [meow-android](https://github.com/meow-rs/meow-android/tree/9f5fbc9cca3d6fada3ae87e81cc143b555b28986)。GeoIP 和 ASN 数据取自该项目 v1.0.11 通用 APK，原包 SHA-256 为 d54693cf7588b46177a757ec051cb070646de779dcc333be0fc85c8867a1b710。
- 许可和署名见 assets/NOTICE.txt、assets/LICENSE、assets/meow-LICENSE、assets/LICENSE.flag-icons.txt 及内核源码。This product includes GeoLite2 data created by MaxMind, available from https://www.maxmind.com.
- 随附的地理数据库沿用上游数据。请阅读 [GeoLite 使用条款](https://www.maxmind.com/en/geolite/eula) 和 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
