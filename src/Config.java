package io.github.relic0star.clashmeow;
import java.io.*;
import java.net.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.json.*;


import io.github.madeye.meow.core.MeowCore;

final class Config {
    static void check(boolean ok,String msg) {
        if(!ok) throw new IllegalArgumentException(msg);
    }
    static String read(InputStream stream) throws IOException {
        try(InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] b=new byte[16384]; int n;
            while((n=in.read(b))!=-1) {
                check(out.size()+n<=8*1024*1024,"文件超过 8 MiB");
                out.write(b,0,n);
            }
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }
    }
    static JSONObject parse(String yaml)throws Exception {
        return parse(yaml,null);
    }
    static JSONObject parse(String yaml,JSONArray flags)throws Exception {
        check(yaml.length()<=8388608,"配置过大");
        String result=MeowCore.nativeConvert(yaml,flags==null?0:4);
        check(result!=null&&!result.isEmpty(),"配置无效，请检查 YAML 或分享链接格式");
        JSONObject doc=new JSONObject(result),o=doc.getJSONObject("profile");
        if(flags!=null){
            JSONArray eligibility=doc.getJSONArray("eligible");
            check(eligibility.length()==nodes(o).length(),"节点状态不完整");
            for(int i=0;i<eligibility.length();i++)flags.put(eligibility.getBoolean(i));
        }
        if(doc.optInt("skipped")>0)o.put("_meow_skipped",doc.getInt("skipped"));
        check(o.has("proxies")||o.has("proxy-providers")||o.has("rules"),"未找到节点、提供器或规则");
        for(String k:Arrays.asList("secret","external-controller","external-controller-tls","external-controller-unix","external-controller-pipe","external-ui","external-ui-url","external-controller-cors","listeners","tunnels","tun","allow-lan","bind-address","subscriptions","port","mixed-port","socks-port","tproxy-port","redir-port","authentication"))o.remove(k);
        for(String kind:new String[]{"proxy-providers","rule-providers"}) {
            JSONObject ps=o.optJSONObject(kind);
            if(ps==null)continue;
            for(Iterator<String> it=ps.keys();it.hasNext();) {
                JSONObject p=ps.getJSONObject(it.next());
                String path=p.optString("path","");
                check(path.isEmpty()||(!path.startsWith("/")&&!path.contains("..")&&!path.contains("\\")&&!path.contains(":")),"提供器路径必须位于配置目录");
                if(p.has("url"))check(p.getString("url").startsWith("https://"),"远程提供器需要 HTTPS");
            }
        }
        return o;
    }
    private static final Set<String> CHAIN_TYPES=new HashSet<>(Arrays.asList("vless","vmess","ss","trojan","socks5","http","anytls","snell"));
    private static final Set<String> RESERVED=new HashSet<>(Arrays.asList("MEOW-CHAIN","DIRECT","REJECT","REJECT-DROP","PASS","COMPATIBLE","GLOBAL","DNS"));
    static boolean chainable(JSONObject p) {
        return CHAIN_TYPES.contains(p.optString("type"))
            && !RESERVED.contains(p.optString("name").toUpperCase(Locale.ROOT))
            && p.optString("dialer-proxy").isEmpty() && !p.optString("server").isEmpty() && p.optInt("port")>0 && p.optInt("port")<=65535;
    }
    static InetAddress ip(String s) {
        if(!(s.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")||(s.contains(":")&&s.matches("[0-9a-fA-F:.]+"))))return null;
        try{return InetAddress.getByName(s);}catch(Exception e){return null;}
    }
    static boolean eligible(JSONObject p) {return !MeowCore.nativeConvert(p.toString(),1).isEmpty();}
    static String deny(String s) {
        String[] b=s.split("/",-1);
        InetAddress a=ip(b[0]);
        if(a!=null) {
            int n=a.getAddress().length*8;
            check(b.length==1||b.length==2&&b[1].matches("[0-9]{1,3}")&&Integer.parseInt(b[1])<=n,"无效的 CIDR 前缀");
            return (n==32?"IP-CIDR,":"IP-CIDR6,")+b[0]+"/"+(b.length==1?n:b[1])+",REJECT,no-resolve";
        }
        check(s.length()<=253&&s.contains(".")&&!s.matches("[0-9.]+"),"请检查阻断名单");
        for(String part:s.split("\\.",-1))check(part.matches("[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?"),"无效的域名或地址");
        return "DOMAIN-SUFFIX,"+s.toLowerCase(Locale.ROOT)+",REJECT";
    }
    static JSONArray nodes(JSONObject o) {
        JSONArray a=o.optJSONArray("proxies");return a==null?new JSONArray():a;
    }
    static boolean hasProviders(JSONObject profile) {
        return profile.has("proxy-providers")||profile.has("rule-providers");
    }
    static JSONObject effective(JSONObject o,JSONObject prefs,String secure)throws Exception {
        // Mobile reads /connections, never the per-flow trace endpoint.
        // Preserve profiles that explicitly request diagnostic recording.
        if(!o.has("connection-notes"))o.put("connection-notes",false);
        o.put("unified-delay",prefs.optBoolean("unified",true));
        o.remove("_meow_skipped"); JSONArray all=nodes(o);
        LinkedHashMap<String,JSONObject> byName=new LinkedHashMap<>();
        for(int i=0;i<all.length();i++) {
            JSONObject p=all.getJSONObject(i);String n=p.getString("name");
            check(!n.trim().isEmpty()&&byName.put(n,p)==null,"节点名称缺失或重复");
        }
        JSONArray hops=prefs.optJSONArray("chain");
        boolean chain=hops!=null&&hops.length()>0;
        String route=prefs.optString("route","all");
        if(!secure.isEmpty()) {
            check(!chain&&route.equals("all"),"请先关闭链路并选择全部应用");
            JSONObject p=byName.get(secure);
            check(p!=null&&eligible(p),"请选择兼容的加密节点");
            JSONArray rules=new JSONArray();
            for(String line:prefs.optString("deny").split("\n"))if(!line.trim().isEmpty()) {
                check(rules.length()<256,"阻断名单最多 256 条");rules.put(deny(line.trim()));
            }
            for(int port:new int[]{21,23,25,53,110,135,139,143,445,3389,5900})rules.put("DST-PORT,"+port+",REJECT");
            if(prefs.optBoolean("http"))for(int port:new int[]{80,8000,8080,8888})rules.put("DST-PORT,"+port+",REJECT");
            rules.put("MATCH,MEOW-SECURE").put("MATCH,REJECT");
            String address=prefs.optString("dns","223.5.5.5"); Resolver.pin(p,address); JSONArray doh=new JSONArray().put(Resolver.url(address));
            JSONObject dns=new JSONObject().put("enable",true).put("nameserver",doh).put("default-nameserver",doh).put("proxy-server-nameserver",doh).put("fallback",new JSONArray()).put("use-hosts",false).put("use-system-hosts",false);
            return new JSONObject().put("mode","rule").put("connection-notes",false).put("dns",dns).put("log-level","warning").put("proxies",new JSONArray().put(p.put("name","MEOW-SECURE"))).put("rules",rules);
        }
        if(chain) {
            check(hops.length()>=2,"请至少选择两个不同的节点");
            JSONArray ps=new JSONArray();
            for(int i=0;i<hops.length();i++){
                JSONObject p=byName.remove(hops.getString(i));
                check(p!=null&&chainable(p),"链路节点重复、缺失或不受支持");ps.put(p);
            }
            JSONObject g=new JSONObject().put("name","MEOW-CHAIN").put("type","relay").put("proxies",hops);
            for(String k:new String[]{"proxy-providers","rule-providers","sub-rules"})o.remove(k);
            o.put("proxies",ps).put("proxy-groups",new JSONArray().put(g)).put("rules",new JSONArray().put("NETWORK,UDP,REJECT").put("MATCH,MEOW-CHAIN").put("MATCH,REJECT")).put("mode","rule");
        }
        if(route.equals("game")) {
            int port=prefs.optInt("port");
            check(port>0&&port<=65535,"请输入本机 SOCKS5 端口");
            JSONArray ps=nodes(o),rules=new JSONArray(),apps=prefs.getJSONArray("apps");
            check(!byName.containsKey("MEOW-GAME")&&apps.length()>0,"请选择游戏且避免节点名冲突");
            ps.put(new JSONObject().put("type","socks5").put("name","MEOW-GAME").put("server","127.0.0.1").put("port",port).put("udp",true));
            for(int i=0;i<apps.length();i++) {
                String pkg=apps.getString(i);check(pkg.matches("[a-zA-Z0-9._]+"),"无效包名");rules.put("PROCESS-NAME,"+pkg+",MEOW-GAME");
            }
            JSONArray base=o.optJSONArray("rules");if(base!=null)for(int i=0;i<base.length();i++)rules.put(base.get(i));
            o.put("rules",rules).put("proxies",ps).put("mode","rule").put("find-process-mode","always");
        }
        return o;
    }
}

