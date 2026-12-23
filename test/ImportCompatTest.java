package io.github.relic0star.clashmeow;

import org.json.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;

/** Run with Android's org.json implementation, with assertions enabled. All endpoints are fixtures. */
public class ImportCompatTest {
    static final String ID="00000000-1111-4222-8333-444444444444";
    static JSONObject sample(String type,String name)throws Exception{
        return new JSONObject().put("tag",name).put("type",type).put("server","example.org").put("server_port",443);
    }
    static JSONObject tls()throws Exception{
        return new JSONObject().put("enabled",true).put("server_name","example.org");
    }
    static String convert(JSONArray a,JSONObject meta)throws Exception{
        String json=new JSONObject().put("outbounds",a).put("route",new JSONObject().put("final","block")).toString();
        return ImportCompat.convert(json,meta);
    }
    public static void main(String[] args)throws Exception{
        JSONArray a=new JSONArray();
        a.put(sample("vless","grpc").put("uuid",ID).put("tls",tls())
            .put("transport",new JSONObject().put("type","grpc").put("service_name","my-service")));
        a.put(sample("vmess","ws").put("uuid",ID).put("tls",tls()).put("security","auto")
            .put("transport",new JSONObject().put("type","ws").put("path","/ws").put("headers",new JSONObject().put("Host","example.org"))));
        for(String kind:new String[]{"trojan","anytls","hysteria2"})
            a.put(sample(kind,kind).put("password","dummy").put("tls",tls()));
        a.put(sample("shadowsocks","ss").put("password","dummy").put("method","aes-128-gcm"));
        a.put(sample("http","https").put("tls",tls()).put("username","abc").put("password","dummy"));
        a.put(sample("socks","socks").put("version","5").put("network","tcp"));
        a.put(sample("vless","vision").put("uuid",ID).put("flow","xtls-rprx-vision")
            .put("tls",tls().put("utls",new JSONObject().put("enabled",true).put("fingerprint","chrome"))
                .put("reality",new JSONObject().put("enabled",true).put("short_id","abcd").put("public_key","AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE"))));
        a.put(sample("vless","upgrade").put("uuid",ID).put("tls",tls()).put("transport",new JSONObject().put("type","httpupgrade").put("host","example.org").put("path","/test")));
        a.put(sample("hysteria2","hy2-obfs").put("password","dummy").put("tls",tls()).put("up_mbps",10).put("down_mbps",20)
            .put("obfs",new JSONObject().put("type","salamander").put("password","dummy")));
        for(String kind:new String[]{"trojan","vmess"}){
            JSONObject node=sample(kind,kind+"-grpc").put("tls",tls()).put("transport",new JSONObject().put("type","grpc").put("service_name","example"));
            if(kind.equals("vmess"))node.put("uuid",ID);else node.put("password","dummy");
            a.put(node);
        }
        int good=a.length();
        a.put(sample("socks","v4").put("version","4"));
        a.put(sample("vmess","legacy").put("uuid",ID).put("alter_id",1));
        a.put(sample("http","detour").put("detour","other"));
        a.put(sample("vless","bad").put("uuid",ID).put("tls",tls().put("insecure",true)));
        a.put(sample("http","pin").put("tls",tls().put("certificate","dummy")));
        a.put(sample("trojan","unsupported-transport").put("password","abc").put("tls",tls()).put("transport",new JSONObject().put("type","quic")));
        a.put(sample("http","sni").put("tls",tls().put("server_name","different.example")));
        a.put(sample("tuic","unsupported"));
        a.put(new JSONObject().put("type","selector"));
        JSONObject meta=new JSONObject();
        JSONObject profile=new JSONObject(convert(a,meta));
        JSONArray nodes=profile.getJSONArray("proxies");
        assert nodes.length()==good&&meta.getInt("skipped")==8&&meta.getBoolean("nodesOnly");
        assert !profile.has("route");
        assert nodes.getJSONObject(0).getJSONObject("grpc-opts").getString("grpc-service-name").equals("my-service");
        assert !nodes.getJSONObject(7).getBoolean("udp");
        assert nodes.getJSONObject(8).getJSONObject("reality-opts").getString("short-id").equals("abcd");
        try{convert(new JSONArray().put(sample("tuic","bad")),new JSONObject());throw new AssertionError();}
        catch(IllegalArgumentException expected){}
        String link="vless://"+ID+"@example.org:443?security=tls&type=xhttp&mode=stream-one&path=%2Fabc#demo";
        for(String plain:new String[]{"proxies: []","{\"proxies\":[],\"outbounds\":[]}","ss://example","rules: [MATCH,DIRECT]\n# "+link,
                link.replace("stream-one","packet-up"),link.replace("stream-one","auto"),link.replace("type=xhttp","type=ws")}){
            assert ImportCompat.convert(plain,new JSONObject()).equals(plain);
        }
        profile.put("strict",true).put("rules",new JSONArray().put("MATCH,REJECT"));
        Files.write(Paths.get(args[0]),profile.toString().getBytes(StandardCharsets.UTF_8));
        System.out.println("PASS "+nodes.length()+" converted configurations, 8 rejected options, unchanged Clash input and native link passthrough");
    }
}
