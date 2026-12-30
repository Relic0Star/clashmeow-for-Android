package io.github.relic0star.clashmeow;
import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.net.*;
import android.content.*;
import android.content.pm.*;
import android.webkit.*;
import java.util.*;
import java.util.concurrent.*;
import java.io.*;
import org.json.*;
import static io.github.madeye.meow.core.MeowCore.*;
import static io.github.relic0star.clashmeow.Config.*;

public final class Main extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private static final ExecutorService jobs=Executors.newSingleThreadExecutor(), probes=Executors.newFixedThreadPool(5);
    private static final java.util.concurrent.atomic.AtomicLong probeIds=new java.util.concurrent.atomic.AtomicLong();
    private final Set<Long> activeProbes=new HashSet<>();
    private volatile long probeGeneration;
    private WebView page;
    private Store store;
    private volatile Set<String> launchable=Collections.emptySet();
    private final android.util.LruCache<String,byte[]> icons=new android.util.LruCache<String,byte[]>(1024*1024){
        @Override protected int sizeOf(String key,byte[] png){return png.length;}
    };
    // Called on the WebView resource thread, only for visible launcher entries.
    private WebResourceResponse appIcon(String pkg){
        if(launchable.contains(pkg)){
            try{
                byte[] png=icons.get(pkg);
                if(png==null){
                    android.graphics.drawable.Drawable d=getPackageManager().getApplicationIcon(pkg);
                    android.graphics.Bitmap b=android.graphics.Bitmap.createBitmap(96,96,android.graphics.Bitmap.Config.ARGB_8888);
                    try{
                        d.setBounds(0,0,96,96);
                        d.draw(new android.graphics.Canvas(b));
                        ByteArrayOutputStream out=new ByteArrayOutputStream();
                        if(!b.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out))throw new IOException();
                        png=out.toByteArray();
                        icons.put(pkg,png);
                    }finally{b.recycle();}
                }
                return new WebResourceResponse("image/png",null,new ByteArrayInputStream(png));
            }catch(Exception ignored){}
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,null);
    }
    private String pending="";
    private boolean ready;
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    private void syncTheme() {
        boolean dark=(getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
            ==android.content.res.Configuration.UI_MODE_NIGHT_YES;
        int bg=dark?0xff101623:0xfff3f6fb;
        View decor=getWindow().getDecorView();
        decor.setBackgroundColor(bg);
        int flags=decor.getSystemUiVisibility();
        decor.setSystemUiVisibility(dark ? flags & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : flags | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        if(Build.VERSION.SDK_INT<35)getWindow().setStatusBarColor(bg);
        if(Build.VERSION.SDK_INT>=30) {
            if (page!=null && page.getParent() instanceof View) ((View)page.getParent()).setBackgroundColor(bg);
            if(Build.VERSION.SDK_INT<35)getWindow().setNavigationBarColor(bg);
            WindowInsetsController wc=getWindow().getInsetsController();
            int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if(wc!=null)wc.setSystemBarsAppearance(dark ? 0 : mask,mask);
        }
        if(page!=null) {
            page.setBackgroundColor(bg);
            js("document.documentElement.classList.toggle('night',"+dark+")");
        }
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        syncTheme();
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        store=new Store(this);
        FrameLayout root=new FrameLayout(this);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,i)->{
                android.graphics.Insets pad=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        try{page=new WebView(this);}catch(Throwable t){
            TextView info=new TextView(this);info.setPadding(40,80,40,40);
            info.setText("请启用或更新系统 Android WebView 后重新打开 Clash Meow。");root.addView(info);return;
        }
        root.addView(page);
        WebSettings s=page.getSettings();
        if(Build.VERSION.SDK_INT>=26)page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        s.setJavaScriptEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        syncTheme();
        page.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView w,String url){syncTheme();}
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public boolean shouldOverrideUrlLoading(WebView w,String u){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ORIGIN)){
                    String path=url.substring(ORIGIN.length());
                    if(path.startsWith("app-icon/"))return appIcon(path.substring(9));
                    if(path.matches("index\\.html|mobile\\.css|(?:regions|i18n|mobile)\\.js|(?:scene|icon)\\.svg|flags\\.webp")){
                        String type=path.endsWith(".svg")?"image/svg+xml":path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".webp")?"image/webp":"text/html";
                        try{return new WebResourceResponse(type,"UTF-8",getAssets().open(path));}catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,null);
            }
        });
        page.addJavascriptInterface(new Bridge(),"Meow");
        page.loadUrl(ORIGIN+"index.html");
        if(saved==null&&Tunnel.state.equals("off")&&store.db.contains("restore")&&Tunnel.error.isEmpty()){
            try{if(VpnService.prepare(this)==null)request("");}catch(Exception ignored){}
        }
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }
    void back(){
        if(page==null){finish();return;}
        page.evaluateJavascript("typeof goBack==='function'&&goBack()",result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override public void onBackPressed(){back();}
    @Override protected void onDestroy(){cancelProbes();if(page!=null){page.removeJavascriptInterface("Meow");page.destroy();page=null;}super.onDestroy();}
    void js(String code){runOnUiThread(()->{if(page!=null&&!isDestroyed())page.evaluateJavascript(code,null);});}
    void request(String key) {
        if(!Tunnel.state.equals("off"))return;
        pending=key;Tunnel.error="";
        try{
            if(Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0&&!store.db.getBoolean("asked",false)) {
                store.db.edit().putBoolean("asked",true).apply();requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},5);return;
            }
            Intent i=VpnService.prepare(this);
            if(i!=null)startActivityForResult(i,1);else launch();
        }catch(Exception ex){toast("系统 VPN 授权不可用，请检查其他 VPN 和工作资料限制");}
    }
    void launch(){
        if(!Tunnel.state.equals("off"))return;
        Tunnel.state="pending";
        try {
            Intent i=new Intent(this,Tunnel.class).putExtra("secure",pending);
            if(Build.VERSION.SDK_INT>=26)startForegroundService(i);else startService(i);
        }catch(Exception e){Tunnel.state="off";toast("系统拒绝启动 VPN 前台服务");}
        pending="";
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results){if(code==5)request(pending);}
    @Override public void onActivityResult(int code,int result,Intent data) {
        if(code==1){if(result==RESULT_OK)launch();else {pending="";toast("已取消 VPN 授权");}}
        if(code==2&&result==RESULT_OK&&data!=null&&data.getData()!=null){
            Uri uri=data.getData();if(!"content".equals(uri.getScheme()))return;
            jobs.execute(()->{
                try {store.prepare();store.change("add",new JSONObject(),read(getContentResolver().openInputStream(uri)));js("reloadData()");}
                catch(Throwable e){runOnUiThread(()->toast(message(e)));}
            });
        }
    }
    static String message(Throwable e) {
        if(e instanceof IllegalArgumentException&&e.getMessage()!=null)return e.getMessage();
        if(e instanceof LinkageError)return "无法加载内核，请检查系统架构和 WebView";
        if(e instanceof IOException)return "请求失败，请检查网络、证书、文件或内核状态";
        return "操作失败，请检查配置和系统版本";
    }
    final class Bridge {
        @JavascriptInterface public String status(){
            try{
                String state=Tunnel.state;
                JSONObject o=new JSONObject().put("state",state).put("error",Tunnel.error).put("restore",store.db.getString("restore","")).put("secure",Tunnel.secure).put("mode",Tunnel.mode);
                if(state.equals("on"))o.put("session",Tunnel.since).put("unified",Tunnel.unified).put("probeHost",Tunnel.probeHost).put("up",nativeGetUploadTraffic()).put("down",nativeGetDownloadTraffic()).put("seconds",(SystemClock.elapsedRealtime()-Tunnel.since)/1000);
                return o.toString();
            }catch(Throwable t){return "{\"state\":\"off\"}";}
        }
        @JavascriptInterface public void send(int id,String action,String body){
            // Cancellation must not sit behind the five probes it is cancelling.
            if(action.equals("cancelProbes")||action.equals("stop"))cancelProbes();
            if(action.equals("cancelProbes")){js("answer("+id+",null,null)");return;}
            if(action.equals("stop")){
                // Do not wait for subscription downloads on the profile queue.
                runOnUiThread(()->{
                    try {
                        if(!Tunnel.state.equals("off"))startService(new Intent(Main.this,Tunnel.class).setAction("disconnect"));
                        js("answer("+id+",null,null)");
                    }catch(Exception e){js("answer("+id+","+JSONObject.quote(message(e))+")");}
                });
                return;
            }
            boolean delay=action.equals("delay");
            long generation=probeGeneration;
            (delay?probes:jobs).execute(()->{
                try {
                    JSONObject request=new JSONObject(body);
                    Object response=delay?measure(request,generation):dispatch(action,request);
                    // Native snapshots are already JSON. Keep names like "__proto__"
                    // as data, without reconstructing thousands of objects in Java.
                    String json=response instanceof String?"JSON.parse("+JSONObject.quote((String)response)+")":String.valueOf(response);
                    js("answer("+id+",null,"+json+")");
                }catch(Throwable e){js("answer("+id+","+JSONObject.quote(message(e))+")");}
            });
        }
    }
    private static void checkSession(long session){
        check(Tunnel.state.equals("on")&&session==Tunnel.since,"连接状态已改变");
    }
    private void cancelProbes(){
        synchronized(activeProbes){
            probeGeneration++;
            for(long id:activeProbes)nativeCancelProxyProbe(id);
        }
    }
    private JSONObject measure(JSONObject request,long generation)throws Exception {
        long session=request.getLong("session"),id=probeIds.incrementAndGet();
        String name=request.getString("name");
        check(!name.isEmpty()&&!name.matches("\\.{1,2}"),"无效节点名称");
        String kind=request.optBoolean("retry")?"delay-retry":"delay";
        synchronized(activeProbes){
            checkSession(session);
            check(Tunnel.secure.isEmpty(),"保护模式下不允许测速");
            check(generation==probeGeneration,"测速已停止");
            activeProbes.add(id);
        }
        try {
            JSONObject result=new JSONObject(nativeProbeProxy(id,name,kind,Tunnel.probeHost));
            checkSession(session);
            check(generation==probeGeneration&&result.has("delay"),"测速失败");
            return result;
        }finally{
            synchronized(activeProbes){activeProbes.remove(id);}
        }
    }
    private Object dispatch(String op,JSONObject r)throws Exception {
        if(op.equals("info")){if(!ready){store.prepare();ready=true;}return store.info();}
        if(op.equals("profileDetails"))return store.profileDetails(r.getString("id"));
        if(op.equals("dnsTest"))return Resolver.test(r.getString("dns"));
        if(op.equals("forget")){check(Tunnel.state.equals("off"),"请先断开 VPN");store.forget();Tunnel.error="";return store.info();}
        if(op.equals("preview")){
            check(Tunnel.state.equals("on")&&Tunnel.secure.isEmpty(),"请先连接普通 VPN，再试测双跳");
            return store.preview(r.getJSONArray("hops"));
        }
        if(op.equals("start")){String key=r.optString("secure");runOnUiThread(()->request(key));return null;}
        if(op.equals("file")||op.equals("battery")||op.equals("vpn")||op.equals("release")){
            Intent i=op.equals("file")?new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"):
                op.equals("vpn")?new Intent("android.settings.VPN_SETTINGS"):op.equals("release")?new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/Relic0Star/clashmeow-for-Android/releases/latest")):
                new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()));
            runOnUiThread(()->{try{if(op.equals("file"))startActivityForResult(i,2);else startActivity(i);}catch(Exception e){toast("此系统未提供该入口，请在设置中打开");}});return null;
        }
        if(op.equals("apps")){
            PackageManager pm=getPackageManager();JSONArray apps=new JSONArray();Set<String> seen=new HashSet<>();
            for(ResolveInfo ri:pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER),0)){
                String pkg=ri.activityInfo.packageName;if(pkg.equals(getPackageName())||!seen.add(pkg))continue;
                apps.put(new JSONObject().put("pkg",pkg).put("name",ri.loadLabel(pm).toString()));
            }
            launchable=Collections.unmodifiableSet(seen);
            return apps;
        }
        if(op.equals("language")){store.db.edit().putString("lang",r.getString("lang")).apply();return null;}
        if(op.equals("locale"))return new JSONObject().put("lang",store.db.getString("lang","zh-CN"));
        if(op.equals("activate")&&Tunnel.state.equals("on")){
            Tunnel.switchProfile(store,r.getString("id"));return store.info();
        }
        if(op.matches("settings|activate|add|refresh|remove")){
            if(op.equals("settings")||op.equals("activate")||op.equals("refresh")&&r.optString("id").equals(store.id()))
                check(Tunnel.state.equals("off"),"请先断开 VPN，再修改当前配置");
            store.change(op,r,null);return store.info();
        }
        if(op.equals("mode")){
            JSONObject prefs=store.settings();String mode=r.getString("mode");
            check(mode.matches("direct|global|rule")&&Tunnel.secure.isEmpty()&&!prefs.optString("route").equals("game")&&(prefs.optJSONArray("chain")==null||prefs.getJSONArray("chain").length()==0),"当前策略已锁定规则模式");
            if(Tunnel.state.equals("on"))Tunnel.api("/configs","PATCH",new JSONObject().put("mode",mode));
            else check(Tunnel.state.equals("off"),"请稍候");
            Tunnel.mode=mode;
            store.db.edit().putString("settings",prefs.put("mode",mode).toString()).apply();return null;
        }
        check(Tunnel.state.equals("on"),"请先连接 VPN");
        if(op.equals("proxies")||op.equals("summary")){
            long session=r.getLong("session");
            checkSession(session);
            String snapshot=nativeProxySnapshot(op.equals("summary"),Tunnel.mode.equals("global"));
            checkSession(session);
            check(snapshot!=null&&!snapshot.isEmpty(),"读取节点失败");
            return snapshot;
        }
        if(op.matches("connections|rules"))return Tunnel.api("/"+op,"GET",null);
        if(op.equals("logs"))return new JSONObject().put("text",nativeGetLogs());
        if(op.equals("close"))return Tunnel.api("/connections/"+Uri.encode(r.getString("id")),"DELETE",null);
        String name=r.getString("name");check(!name.matches("\\.{1,2}"),"无效节点名称");
        if(op.equals("choose")){
            long session=r.getLong("session");
            checkSession(session);
            check(Tunnel.secure.isEmpty(),"本次保护已锁定节点");
            String group=r.getString("group");check(!group.matches("\\.{1,2}"),"无效策略组");
            Tunnel.api("/proxies/"+Uri.encode(group),"PUT",new JSONObject().put("name",name));
            checkSession(session);
            String key="groups."+store.id();
            JSONObject saved=new JSONObject(store.db.getString(key,"{}")).put(group,name);
            store.db.edit().putString(key,saved.toString()).apply();return null;
        }
        throw new IllegalArgumentException("不支持的操作");
    }
}
