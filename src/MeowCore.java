package io.github.madeye.meow.core;
public final class MeowCore {
    static { System.loadLibrary("meow_android_ffi"); nativeInit(); }
    public static native void nativeInit();
    public static native String nativeConvert(String input,int task);
    public static native String nativeProxySnapshot(boolean summary,boolean global);
    public static native String nativeProbeProxy(long id,String name,String kind,String host);
    public static native void nativeCancelProxyProbe(long id);
    public static native void nativeSetHomeDir(String path);
    public static native int nativeStartEngine(String addr,String secret,String mode,boolean builtin,boolean ipv6);
    public static native String nativeApiSecret();
    public static native void nativeStopEngine();
    public static native boolean nativeIsRunning();
    public static native int nativeStartTun2Socks(Object service,int fd,int port);
    public static native long nativeGetUploadTraffic();
    public static native long nativeGetDownloadTraffic();
    public static native int nativeValidateConfig(String yaml);
    public static native String nativeGetLastError();
    public static native String nativeVersion();
    public static native String nativeGetLogs();
    public static native void nativeResetOutbound(String network);
}

