package io.github.relic0star.clashmeow;
import android.app.*;
import android.net.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import static io.github.madeye.meow.core.MeowCore.*;
import static io.github.relic0star.clashmeow.Config.*;

public final class Tunnel extends VpnService {
    static volatile String state="off",error="",secure="",mode="rule",base="",token="";
    static volatile long since;
    static volatile Boolean unified;
    static volatile String probeHost="cp.cloudflare.com";
    // Meow v0.32 starts the process with UNIFIED_DELAY=false.
    private static Boolean installedDelayMode=Boolean.FALSE;
    static final ExecutorService serial=Executors.newSingleThreadExecutor();
    private ParcelFileDescriptor fd;
    static volatile Tunnel active;
    // Keep the existing OS route and descriptor while replacing a static profile.
    // Validate before touching the engine, and commit the selection only after startup.
    static void switchProfile(Store store,String target)throws Exception {
        Tunnel service=active;
        check(service!=null&&state.equals("on")&&secure.isEmpty(),"请先关闭网络保护或等待 VPN 就绪");
        JSONObject prefs=store.settings();
        check(prefs.optJSONArray("chain")==null||prefs.getJSONArray("chain").length()==0,"切换前请先关闭链式代理");
        String old=store.id();
        check(target.equals("direct")||store.catalog().has(target),"找不到指定配置");
        JSONObject conf=parse(store.source(target)),prev=parse(store.source(old));
        for(JSONObject o:new JSONObject[]{conf,prev})check(!o.has("proxy-providers")&&!o.has("rule-providers"),"含外部提供器时，请先断开再切换");
        String config=effective(conf,prefs,"").toString();
        Store.validate(config);
        String rollback=effective(prev,prefs,"").toString();
        Future<String> result=serial.submit(()->{
            if(service.cancelled||active!=service||!state.equals("on"))return "连接状态已改变";
            state="starting";
            try {
                service.reload(store,prefs,target,config);
                check(store.db.edit().putString("active",target).commit(),"保存失败");
                state="on";return "";
            }catch(Throwable e){
                store.db.edit().putString("active",old).apply();
                if(service.cancelled)return "操作已取消";
                try{service.reload(store,prefs,old,rollback);state="on";return "切换失败，已恢复原配置";}
                catch(Throwable err){error="无法恢复原连接，请检查原配置后重连";service.stop();return error;}
            }
        });
        String failure=result.get();
        check(failure.isEmpty(),failure);
    }
    private void reload(Store store,JSONObject prefs,String target,String yaml)throws Exception{
        nativeStopEngine();
        check(!cancelled,"连接已取消");
        startCore(store,prefs,target,yaml,false);
        check(!cancelled&&nativeStartTun2Socks(this,fd.getFd(),1053)==0,"无法恢复转发");
        since=SystemClock.elapsedRealtime();
    }
    private ConnectivityManager.NetworkCallback change;
    private volatile boolean cancelled;
    private boolean restoring;
    private static final String STOP="disconnect";
    private Notification note(String status) {
        NotificationManager nm=getSystemService(NotificationManager.class);
        Notification.Builder n;
        if(Build.VERSION.SDK_INT>=26){
            nm.createNotificationChannel(new NotificationChannel("vpn","VPN 连接",NotificationManager.IMPORTANCE_LOW));
            n=new Notification.Builder(this,"vpn");
        }else n=new Notification.Builder(this);
        int flags=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
        return n.setSmallIcon(R.drawable.cat).setContentTitle("Clash Meow").setContentText(status)
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class),flags))
            .addAction(android.R.drawable.ic_delete,"断开",PendingIntent.getService(this,1,new Intent(this,Tunnel.class).setAction(STOP),flags)).build();
    }
    @Override public int onStartCommand(Intent i,int flags,int id) {
        if(i!=null&&STOP.equals(i.getAction())){new Store(this).forget();stop();return START_NOT_STICKY;}
        if(!state.equals("off")&&!state.equals("pending"))return START_NOT_STICKY;
        cancelled=false;state="starting";error="";
        String guarded=i==null?null:i.getStringExtra("secure");
        restoring=guarded==null||guarded.isEmpty();
        secure=restoring?new Store(this).db.getString("restore",""):guarded;
        try {startForeground(17,note("正在建立连接…"));}
        catch(Exception e){error="无法启动前台服务，请检查系统 VPN 和后台权限";state="off";secure="";stopSelf();return START_NOT_STICKY;}
        serial.execute(()->{
            try {connect();}
            catch(Throwable e) {
                if(!cancelled)error=e instanceof IllegalArgumentException?e.getMessage():"VPN 启动失败，请检查配置、系统授权与后台限制";
                stop();
            }
        });
        return START_NOT_STICKY;
    }
    private void connect()throws Exception {
        Store store=new Store(this);
        store.prepare();
        JSONObject p=store.settings();boolean guard=!secure.isEmpty();
        // Verify the same snapshot we start. effective() can rewrite the node,
        // so the fingerprint must be computed before building the runtime.
        String profileId=store.id();
        JSONObject profile=parse(store.source(profileId));
        String fingerprint=guard?store.fingerprint(profileId,profile,secure):"";
        if(guard&&restoring)check(fingerprint.equals(store.db.getString("fingerprint","")),"节点配置已变化，请到安全页重新确认或取消恢复");
        String yaml=store.runtime(profile,p,secure);
        startCore(store,p,profileId,yaml,guard);
        if(cancelled)return;
        establishTunnel(store,p,guard,fingerprint);
    }
    private void startCore(Store store,JSONObject p,String profile,String yaml,boolean guard)throws Exception {
        String route=p.optString("route","all");
        boolean locked=guard||route.equals("game")||p.optJSONArray("chain")!=null&&p.getJSONArray("chain").length()>0;
        mode=locked?"rule":p.optString("mode","rule");
        // The bundled JNI startup does not install unified-delay. Its value
        // lives in a process-wide atomic, set at a controller config commit.
        // Only commit a local, empty profile before the real engine starts.
        // Never reload the user's routes, providers or DNS via PUT.
        boolean requested=p.optBoolean("unified",true);
        if(!guard&&!Boolean.valueOf(requested).equals(installedDelayMode)){
            configureDelay(store,requested);
        }
        check(!cancelled,"连接已取消");
        probeHost=p.optBoolean("gstatic",false)?"www.gstatic.com":"cp.cloudflare.com";
        launch(store,yaml,mode,!guard&&p.optBoolean("builtin"),guard||p.optBoolean("ipv6",true));
        unified=null;
        if(!guard){
            try{
                unified=api("/configs","GET",null).getBoolean("unified-delay");
                installedDelayMode=unified;
            }catch(Exception ignored){installedDelayMode=null;}
        }
        if(!locked) {
            JSONObject saved=new JSONObject(store.db.getString("groups."+profile,"{}"));
            for(Iterator<String> it=saved.keys();it.hasNext();){
                String group=it.next();
                try {api("/proxies/"+Uri.encode(group),"PUT",new JSONObject().put("name",saved.getString(group)));}catch(Exception ignored){}
            }
        }
    }
    private void configureDelay(Store store,boolean requested){
        if(nativeIsRunning())return;
        try{
            String config="mode: rule\nconnection-notes: false\nunified-delay: "+requested+"\nrules: ['MATCH,REJECT']\n";
            launch(store,config,"rule",true,false);
            if(api("/configs","GET",null).getBoolean("unified-delay")!=requested){
                String encoded=android.util.Base64.encodeToString(config.getBytes("UTF-8"),android.util.Base64.NO_WRAP);
                api("/configs","PUT",new JSONObject().put("payload",encoded));
            }
        }catch(Exception ignored){
            // A missing controller feature must not prevent a VPN connection.
        }finally{
            nativeStopEngine();
        }
    }
    private void launch(Store store,String yaml,String routeMode,boolean builtin,boolean ipv6)throws Exception{
        Store.write(new File(store.home,"config.yaml"),yaml);
        String addr;
        try(ServerSocket s=new ServerSocket(0,1,InetAddress.getByName("127.0.0.1"))){addr="127.0.0.1:"+s.getLocalPort();}
        token=UUID.randomUUID().toString()+UUID.randomUUID().toString();
        base="http://"+addr;
        check(nativeStartEngine(addr,token,routeMode,builtin,ipv6)==0,"内核启动失败，请检查节点、规则和 DNS");
        check(token.equals(nativeApiSecret()),"本地控制器认证失败");
        boolean ready=false;
        long deadline=SystemClock.elapsedRealtime()+1500;
        for(int pause=8;!cancelled;pause=Math.min(100,pause*2)){
            try{api("/version","GET",null);ready=true;break;}
            catch(Exception e){
                long remaining=deadline-SystemClock.elapsedRealtime();
                if(remaining<=0)break;
                Thread.sleep(Math.min(remaining,pause));
            }
        }
        check(ready,"控制器无法连接");
    }
    private void establishTunnel(Store store,JSONObject p,boolean guard,String fingerprint)throws Exception {
        String route=p.optString("route","all");
        boolean ipv6=guard||p.optBoolean("ipv6",true);
        Builder b=new Builder().setSession("Clash Meow").setMtu(p.optInt("mtu",1500))
            .addAddress("172.19.0.1",30).addDnsServer("172.19.0.2").addRoute("0.0.0.0",0)
            .setConfigureIntent(PendingIntent.getActivity(this,0,new Intent(this,Main.class),PendingIntent.FLAG_IMMUTABLE));
        if(ipv6)b.addAddress("fdfe:dcba:9876::1",126).addRoute("::",0);
        if(Build.VERSION.SDK_INT>=29)b.setMetered(false);
        if(route.equals("only")||route.equals("bypass")) {
            JSONArray a=p.getJSONArray("apps");int count=0;
            for(int j=0;j<a.length();j++)try {
                if(route.equals("only"))b.addAllowedApplication(a.getString(j));else b.addDisallowedApplication(a.getString(j));count++;
            }catch(PackageManager.NameNotFoundException ignored){}
            check(count>0,"没有可用的已选应用，请重新选择");
        }
        fd=b.establish();check(fd!=null,"系统未授予 VPN 权限");
        check(nativeStartTun2Socks(this,fd.getFd(),1053)==0,"隧道转发启动失败");
        if(cancelled)return;
        change=new ConnectivityManager.NetworkCallback(){
            Network last;
            @Override public void onAvailable(Network n){
                if(cancelled||n.equals(last))return;
                if(Build.VERSION.SDK_INT<29)setUnderlyingNetworks(new Network[]{n});
                if(last!=null)serial.execute(()->{if(!cancelled&&state.equals("on"))nativeResetOutbound(n.toString());});
                last=n;
            }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(change);
        if(cancelled)return;
        if(guard)store.db.edit().putString("restore",secure).putString("fingerprint",fingerprint).apply();
        active=this;since=SystemClock.elapsedRealtime();state="on";
        getSystemService(NotificationManager.class).notify(17,note(guard?"已连接 · 网络保护":"VPN 已连接"));
    }
    static JSONObject api(String path,String method,JSONObject body)throws Exception {
        return api(path,method,body,9000);
    }
    static JSONObject api(String path,String method,JSONObject body,int readTimeout)throws Exception {
        HttpURLConnection h=(HttpURLConnection)new URL(base+path).openConnection(java.net.Proxy.NO_PROXY);
        try {
            h.setInstanceFollowRedirects(false);h.setConnectTimeout(2200);h.setReadTimeout(readTimeout);
            h.setRequestProperty("Authorization","Bearer "+token);
            h.setRequestMethod(method);
            if(body!=null) {
                h.setDoOutput(true);h.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=h.getOutputStream()){out.write(body.toString().getBytes("UTF-8"));}
            }
            int status=h.getResponseCode();
            if(status==504&&path.startsWith("/proxies/")&&path.contains("/delay?"))
                return new JSONObject().put("delay",0);
            check(status>=200&&status<300,"内核请求失败 · "+status);
            String text=read(h.getInputStream());return text.isEmpty()?new JSONObject():new JSONObject(text);
        }finally{h.disconnect();}
    }
    public int connectionOwnerUid(int proto,byte[] local,int lp,byte[] remote,int rp) {
        if(Build.VERSION.SDK_INT>=29)try {
            return getSystemService(ConnectivityManager.class).getConnectionOwnerUid(proto,new InetSocketAddress(InetAddress.getByAddress(local),lp),new InetSocketAddress(InetAddress.getByAddress(remote),rp));
        }catch(Exception ignored){}return -1;
    }
    public String packageForUid(int uid) {
        String[] packages=getPackageManager().getPackagesForUid(uid);
        return packages!=null&&packages.length>0?packages[0]:null;
    }
    private synchronized void stop(){
        if(cancelled)return;
        cancelled=true;active=null;state="stopping";
        serial.execute(()->{
            if(change!=null)try{getSystemService(ConnectivityManager.class).unregisterNetworkCallback(change);}catch(Exception ignored){}
            change=null;
            try{nativeStopEngine();}catch(Throwable ignored){}
            if(fd!=null)try{fd.close();}catch(IOException ignored){}
            fd=null;token="";base="";secure="";
            new Handler(Looper.getMainLooper()).post(()->{stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();state="off";});
        });
    }
    @Override public void onRevoke(){new Store(this).forget();stop();}
    @Override public void onDestroy(){if(!cancelled)stop();super.onDestroy();}
}

