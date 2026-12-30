package io.github.relic0star.clashmeow;
import android.content.*;
import android.util.AtomicFile;
import java.net.*;
import java.io.*;
import java.util.*;
import org.json.*;
import static io.github.relic0star.clashmeow.Config.*;
import static io.github.madeye.meow.core.MeowCore.*;

final class Store {
    private final Context c;
    final File home;
    final SharedPreferences db;
    Store(Context ctx) {
        c=ctx.getApplicationContext();
        db=c.getSharedPreferences("profiles",0);
        home=new File(c.getNoBackupFilesDir(),"meow");
        home.mkdirs();
    }
    static void write(File file,String text)throws Exception {
        AtomicFile f=new AtomicFile(file);
        FileOutputStream stream=f.startWrite();
        try {stream.write(text.getBytes("UTF-8"));f.finishWrite(stream);}
        catch(Exception ex){f.failWrite(stream);throw ex;}
    }
    private static final Object prepareLock=new Object();
    void prepare()throws Exception {
        // The activity and VPN service use different Store instances.
        synchronized(prepareLock){prepareHome();}
    }
    private void prepareHome()throws Exception {
        for(String geo:new String[]{"country.mmdb","GeoLite2-ASN.mmdb"}) {
            File dest=new File(home,geo.startsWith("c")?"Country.mmdb":geo);
            if(dest.isFile()&&dest.length()>0)continue;
            AtomicFile f=new AtomicFile(dest);
            FileOutputStream out=f.startWrite();
            try(InputStream in=c.getAssets().open("geox/"+geo)){
                byte[] buf=new byte[32768];int n;
                while((n=in.read(buf))!=-1)out.write(buf,0,n);
                f.finishWrite(out);
            }catch(Exception e){f.failWrite(out);throw e;}
        }
        nativeSetHomeDir(home.getAbsolutePath());
    }
    String id(){return db.getString("active","direct");}
    JSONObject settings()throws Exception{return new JSONObject(db.getString("settings","{}"));}
    JSONObject catalog()throws Exception{return new JSONObject(db.getString("catalog","{}"));}
    File file(String key){
        check(key.matches("[a-f0-9-]{36}"),"无效配置");
        return new File(c.getNoBackupFilesDir(),key+".yaml");
    }
    String source(String key)throws Exception {
        return key.equals("direct")?read(c.getAssets().open("config.yaml")):read(new AtomicFile(file(key)).openRead());
    }
    String runtime(JSONObject profile,JSONObject prefs,String secure)throws Exception {
        JSONObject o=effective(profile,prefs,secure);
        if(prefs.optString("route").equals("game"))check(android.os.Build.VERSION.SDK_INT>=29,"游戏 SOCKS5 需要 Android 10 或更高版本");
        return o.toString();
    }
    String fingerprint(String profileId,JSONObject profile,String node)throws Exception {
        JSONArray ns=nodes(profile);
        for(int j=0;j<ns.length();j++){
            JSONObject p=ns.getJSONObject(j);
            if(node.equals(p.getString("name"))&&eligible(p)){
                byte[] sum=java.security.MessageDigest.getInstance("SHA-256").digest((profileId+"\n"+p).getBytes("UTF-8"));
                return android.util.Base64.encodeToString(sum,android.util.Base64.NO_WRAP);
            }
        }
        throw new IllegalArgumentException("保护节点已失效，请重新选择");
    }
    void forget(){db.edit().remove("restore").remove("fingerprint").apply();}
    JSONObject preview(JSONArray pair)throws Exception {
        check(pair.length()==2&&!pair.getString(0).equals(pair.getString(1)),"请选择两个不同的加密节点");
        JSONArray list=nodes(parse(source(id())));
        Set<String> endpoints=new HashSet<>();
        for(int i=0;i<list.length();i++){
            JSONObject p=list.getJSONObject(i);
            if(pair.getString(0).equals(p.optString("name"))||pair.getString(1).equals(p.optString("name"))) {
                check(eligible(p)&&chainable(p),"请使用支持链路的加密节点");
                endpoints.add(p.getString("server")+":"+p.getInt("port"));
            }
        }
        check(endpoints.size()==2,"请选择两个地址不同的加密节点");
        String response=nativeConvert(pair.toString(),3);
        check(!response.isEmpty(),"请用原订阅连接后试测");
        return new JSONObject(response);
    }
    JSONObject info()throws Exception {
        JSONObject cat=catalog();JSONArray list=new JSONArray();
        for(Iterator<String> it=cat.keys();it.hasNext();) {
            String k=it.next();JSONObject o=cat.getJSONObject(k);
            o.put("remote",!o.optString("url").isEmpty());o.remove("url");list.put(o.put("id",k));
        }
        // Startup, the running node list and catalog changes need no YAML parse.
        return new JSONObject().put("restore",db.getString("restore","")).put("active",id()).put("profiles",list).put("prefs",settings())
            .put("version",nativeVersion()).put("sdk",android.os.Build.VERSION.SDK_INT).put("brand",android.os.Build.MANUFACTURER);
    }
    JSONObject profileDetails(String key)throws Exception {
        check(key.equals(id()),"当前配置已更改");
        JSONArray flags=new JSONArray();
        JSONObject o=parse(source(key),flags);
        JSONArray ns=nodes(o),safe=new JSONArray();
        for(int i=0;i<ns.length();i++) {
            JSONObject p=ns.getJSONObject(i);
            safe.put(new JSONObject().put("name",p.getString("name")).put("type",p.optString("type")).put("chain",chainable(p)).put("secure",flags.getBoolean(i)));
        }
        JSONObject dns=o.optJSONObject("dns");
        JSONArray servers=dns==null?null:dns.optJSONArray("nameserver");int plain=0;
        if(servers!=null)for(int i=0;i<servers.length();i++)if(!servers.optString(i).matches("^(https|tls|quic|h3)://.*"))plain++;
        check(key.equals(id()),"当前配置已更改");
        return new JSONObject().put("nodes",safe).put("dns",servers==null?0:servers.length()).put("plain",plain);
    }
    static URL allowed(String text)throws Exception {
        URL u;
        try{u=new URI(text.trim()).toURL();}catch(Exception e){throw new IllegalArgumentException("请检查订阅链接");}
        check(!u.getHost().isEmpty()&&u.getUserInfo()==null&&(u.getProtocol().equals("https")||u.getProtocol().equals("http")&&(u.getHost().equals("127.0.0.1")||u.getHost().equals("[::1]"))),"仅支持 HTTPS 和本机回环 HTTP");
        return u;
    }
    static String download(String link,JSONObject meta)throws Exception {
        URL u=allowed(link);
        HttpURLConnection h=(HttpURLConnection)u.openConnection(Proxy.NO_PROXY);
        try {
            h.setConnectTimeout(12000);h.setReadTimeout(18000);h.setInstanceFollowRedirects(false);
            h.setRequestProperty("User-Agent","Clash-Meow/0.1.18 (Android; Clash.Meta)");
            int code=h.getResponseCode();
            check(code==200,"订阅返回 HTTP "+code+"，请使用最终链接");
            String usage=h.getHeaderField("Subscription-Userinfo");
            if(usage!=null)for(String item:usage.split(";")) {
                String[] kv=item.trim().split("=");
                if(kv.length==2&&kv[0].matches("upload|download|total|expire")&&kv[1].matches("[0-9]{1,18}"))meta.put(kv[0],Long.parseLong(kv[1]));
            }
            return read(h.getInputStream());
        }finally{h.disconnect();}
    }
    static void validate(String content)throws Exception {
        check(nativeValidateConfig(content)==0,"Meow 内核未通过配置校验，请检查协议、DNS 和规则");
    }
    void change(String action,JSONObject req,String local)throws Exception {
        JSONObject cat=catalog(),prefs=settings();String k=req.optString("id");
        SharedPreferences.Editor edit=db.edit();
        if(action.equals("remove")) {
            check(!id().equals(k)&&cat.has(k),"不能删除正在使用的配置");cat.remove(k);
            check(edit.remove("groups."+k).putString("catalog",cat.toString()).commit(),"保存失败");
            file(k).delete();return;
        }
        if(action.equals("settings")) {
            JSONObject next=req.getJSONObject("prefs");
            String route=next.optString("route","all");
            check(route.matches("all|only|bypass|game"),"不支持的分流方式");
            if(!route.equals("all"))check(next.getJSONArray("apps").length()>0,"请至少选择一个应用");
            if(!route.equals("all")&&!route.equals("only")&&!route.equals("bypass"))check(android.os.Build.VERSION.SDK_INT>=29,"游戏分流需要 Android 10");
            for(String s:next.optString("deny").split("\n"))if(!s.trim().isEmpty())deny(s.trim());
            Resolver.url(next.optString("dns","223.5.5.5"));
            validate(runtime(parse(source(id())),next,""));
            check(edit.putString("settings",next.toString()).commit(),"保存失败");return;
        }
        if(action.equals("activate")) {
            check(k.equals("direct")||cat.has(k),"找不到指定配置");
            check(prefs.optJSONArray("chain")==null||prefs.getJSONArray("chain").length()==0,"切换前请先关闭链式代理");
            validate(effective(parse(source(k)),prefs,"").toString());
            check(edit.putString("active",k).commit(),"保存失败");return;
        }
        boolean refresh=action.equals("refresh");
        if(refresh)check(cat.has(k),"找不到指定配置");
        String url=refresh?cat.getJSONObject(k).getString("url"):req.optString("url").trim();
        String name=refresh?cat.getJSONObject(k).getString("name"):req.optString("name").trim();
        if(!refresh)k=UUID.randomUUID().toString();
        JSONObject meta=new JSONObject().put("updated",System.currentTimeMillis()).put("url",url);
        String yaml=local!=null?local:url.isEmpty()?req.optString("yaml"):download(url,meta);
        check(!yaml.trim().isEmpty(),"请输入订阅链接或 YAML");
        // Unwrap Base64 feeds before format detection, never for normal YAML.
        if(yaml.indexOf(':')<0&&!yaml.trim().startsWith("#")){
            try{
                String payload=yaml.replace("\ufeff","").trim();
                int flags=payload.indexOf('-')>=0||payload.indexOf('_')>=0?android.util.Base64.URL_SAFE:android.util.Base64.DEFAULT;
                String decoded=new String(android.util.Base64.decode(payload,flags),"UTF-8");
                if(decoded.indexOf(':')>=0&&decoded.indexOf('\ufffd')<0)yaml=decoded;
            }catch(IllegalArgumentException ignored){}
        }
        yaml=ImportCompat.convert(yaml,meta);
        check(yaml.getBytes("UTF-8").length<=8388608,"文件超过 8 MiB");
        JSONObject o=parse(yaml);
        meta.put("skipped",meta.optInt("skipped")+o.optInt("_meow_skipped"));
        // effective() can narrow the list to a relay or add a local game adapter.
        meta.put("name",name.isEmpty()?"配置 "+(cat.length()+1):name).put("count",nodes(o).length())
            .put("providers",o.optJSONObject("proxy-providers")!=null&&o.getJSONObject("proxy-providers").length()>0);
        validate(effective(o,id().equals(k)?prefs:new JSONObject(),"").toString());
        write(file(k),yaml);cat.put(k,meta);
        if(!refresh&&id().equals("direct")&&Tunnel.state.equals("off"))edit.putString("active",k);
        check(edit.putString("catalog",cat.toString()).commit(),"保存失败");
    }
}
