package io.github.relic0star.clashmeow;

import java.util.*;
import java.util.regex.*;
import org.json.*;

/** Convert only at import/refresh. The saved document still passes the native parser and validator. */
final class ImportCompat {
    private static final Pattern UUID_TEXT=Pattern.compile("(?i)(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})");

    static String convert(String input,JSONObject meta)throws Exception {
        String text=input.startsWith("\ufeff")?input.substring(1).trim():input.trim();
        if(text.startsWith("{") && text.contains("\"outbounds\"")){
            JSONObject doc;
            try{doc=new JSONObject(text);}catch(JSONException e){return input;}
            if(doc.has("outbounds")&&!doc.has("proxies")&&!doc.has("proxy-providers")&&!doc.has("rules"))
                return singBox(doc,meta);
        }
        return input;
    }

    private static void require(boolean ok)throws JSONException{
        if(!ok)throw new JSONException("Unsupported outbound");
    }
    private static String value(JSONObject o,String key)throws JSONException{
        Object raw=o.get(key);
        require(raw instanceof String&&!((String)raw).isEmpty());
        String s=(String)raw;
        for(int i=0;i<s.length();i++)require(!Character.isISOControl(s.charAt(i)));
        return s;
    }
    private static void fields(JSONObject obj,String allowed)throws JSONException{
        List<String> accepted=Arrays.asList(allowed.split(" "));
        for(Iterator<?> it=obj.keys();it.hasNext();)require(accepted.contains(it.next()));
    }
    private static String singBox(JSONObject doc,JSONObject meta)throws JSONException{
        JSONArray src=doc.getJSONArray("outbounds"),nodes=new JSONArray();
        if(src.length()>32768)throw new IllegalArgumentException("节点数量过多");
        int skipped=0;
        for(int i=0;i<src.length();i++){
            JSONObject item=src.optJSONObject(i);
            if(item==null){skipped++;continue;}
            String type=item.optString("type");
            if(type.matches("direct|block|dns|selector|urltest"))continue;
            try{nodes.put(outbound(item,type,i));}catch(JSONException invalid){skipped++;}
        }
        if(nodes.length()==0)throw new IllegalArgumentException("未找到兼容的 sing-box 出站节点");
        meta.put("skipped",skipped).put("nodesOnly",true);
        return new JSONObject().put("proxies",nodes).toString();
    }

    private static JSONObject outbound(JSONObject in,String type,int i)throws JSONException{
        String keys="type tag server server_port";
        String kind=type.equals("shadowsocks")?"ss":type.equals("socks")?"socks5":type;
        String tag=in.optString("tag","").trim();
        String server=value(in,"server");
        require(!server.matches(".*[\\s/@?#\\\\].*")&&tag.length()<=1024);
        if(!tag.isEmpty())value(in,"tag");
        String port=in.getString("server_port");
        require(port.matches("[0-9]{1,5}")&&Integer.parseInt(port)>0&&Integer.parseInt(port)<=65535);
        JSONObject out=new JSONObject().put("type",kind).put("name",tag.isEmpty()?kind+" "+(i+1):tag)
                .put("server",server).put("port",Integer.parseInt(port));
        switch(type){
            case "vless": case "vmess":
                keys+=" uuid tls transport";
                String id=value(in,"uuid");
                require(UUID_TEXT.matcher(id).matches());
                out.put("uuid",id);
                if(type.equals("vmess")){
                    keys+=" security alter_id";
                    require("0".equals(in.optString("alter_id","0")));
                    String cipher=in.optString("security","auto");
                    require(cipher.matches("auto|aes-128-gcm|chacha20-poly1305|none"));
                    out.put("cipher",cipher).put("alterId",0);
                }else{
                    keys+=" flow";
                    String flow=in.optString("flow");
                    if(!flow.isEmpty()){
                        require(flow.equals("xtls-rprx-vision")&&!in.has("transport"));
                        out.put("flow",flow);
                    }
                }
                break;
            case "trojan": case "anytls": case "hysteria2":
                keys+=" password tls";
                out.put("password",value(in,"password"));
                if(kind.equals("trojan"))keys+=" transport";
                if(kind.equals("hysteria2")){
                    keys+=" obfs up_mbps down_mbps";
                    if(in.has("obfs")){
                        JSONObject obfs=in.getJSONObject("obfs");
                        fields(obfs,"type password");
                        require(value(obfs,"type").equals("salamander"));
                        out.put("obfs","salamander").put("obfs-password",value(obfs,"password"));
                    }
                    for(String key:new String[]{"up","down"})if(in.has(key+"_mbps")){
                        String speed=in.getString(key+"_mbps");
                        require(speed.matches("[1-9][0-9]{0,5}"));
                        out.put(key,speed+" Mbps");
                    }
                }
                break;
            case "shadowsocks":
                keys+=" method password";
                String method=value(in,"method");
                require(method.matches("aes-(128|256)-gcm|chacha20-ietf-poly1305|2022-blake3-(aes-(128|256)-gcm|chacha20-poly1305)"));
                out.put("cipher",method).put("password",value(in,"password"));
                break;
            case "http": case "socks":
                keys+=" username password";
                if(type.equals("socks")){
                    keys+=" version";
                    require("5".equals(in.optString("version","5")));
                }else keys+=" tls";
                if(in.has("username")||in.has("password"))
                    out.put("username",value(in,"username")).put("password",value(in,"password"));
                break;
            default:throw new JSONException("Unsupported protocol");
        }
        if(in.has("multiplex")){
            JSONObject mux=in.getJSONObject("multiplex");
            require(mux.length()==1&&Boolean.FALSE.equals(mux.opt("enabled")));
            keys+=" multiplex";
        }
        boolean udp=!kind.equals("http");
        if(in.has("network")){
            require("tcp".equals(in.optString("network")));
            keys+=" network";
            udp=false;
        }
        fields(in,keys);
        if(in.has("tls"))tls(in.getJSONObject("tls"),out,kind);
        if(kind.matches("hysteria2|anytls|trojan")){
            require(out.optBoolean("tls"));
            out.remove("tls"); // Native adapters always use TLS and have no tls field.
        }else if(out.has("flow"))require(out.optBoolean("tls"));
        if(in.has("transport"))transport(in.getJSONObject("transport"),out,kind);
        if(!kind.equals("http"))out.put("udp",udp);
        return out;
    }

    private static void tls(JSONObject tls,JSONObject out,String kind)throws JSONException{
        fields(tls,"enabled server_name insecure alpn utls reality");
        require(!tls.has("insecure")||Boolean.FALSE.equals(tls.get("insecure")));
        if(!Boolean.TRUE.equals(tls.opt("enabled"))){
            require(Boolean.FALSE.equals(tls.opt("enabled"))&&tls.length()==1);
            return;
        }
        out.put("tls",true);
        if(kind.equals("http")){
            require(!tls.has("alpn")&&!tls.has("utls")&&!tls.has("reality")
                    &&(!tls.has("server_name")||value(tls,"server_name").equalsIgnoreCase(out.getString("server"))));
            return;
        }
        if(tls.has("server_name"))
            out.put(kind.matches("vless|vmess")?"servername":"sni",value(tls,"server_name"));
        if(tls.has("alpn")){
            JSONArray alpn=tls.getJSONArray("alpn");
            for(int i=0;i<alpn.length();i++){
                require(alpn.get(i) instanceof String&&!alpn.getString(i).isEmpty());
                if(kind.equals("hysteria2"))require(alpn.getString(i).equals("h3"));
            }
            out.put("alpn",alpn);
        }
        if(tls.has("utls")){
            JSONObject u=tls.getJSONObject("utls");
            fields(u,"enabled fingerprint");
            require(Boolean.TRUE.equals(u.opt("enabled"))&&kind.matches("vless|vmess|trojan|anytls"));
            out.put("client-fingerprint",value(u,"fingerprint"));
        }
        if(tls.has("reality")){
            JSONObject r=tls.getJSONObject("reality");
            fields(r,"enabled public_key short_id");
            require(kind.equals("vless")&&Boolean.TRUE.equals(r.opt("enabled"))&&out.has("servername")&&out.has("client-fingerprint"));
            String sid=r.optString("short_id","");
            require(sid.matches("(?i)([a-f0-9]{2}){0,8}"));
            String publicKey=value(r,"public_key");
            require(publicKey.matches("[a-zA-Z0-9_-]{43}")&&!publicKey.matches("A{43}"));
            out.put("reality-opts",new JSONObject().put("public-key",publicKey).put("short-id",sid));
        }
    }

    private static void transport(JSONObject t,JSONObject out,String kind)throws JSONException{
        String net=value(t,"type");
        JSONObject opts=new JSONObject();
        if(net.equals("ws")||net.equals("httpupgrade")&&kind.equals("vless")){
            fields(t,"type path headers host");
            String host=t.optString("host","");
            if(t.has("headers")){
                JSONObject headers=t.getJSONObject("headers");
                fields(headers,"Host host");
                require(headers.length()<=1&&host.isEmpty());
                if(headers.length()>0)host=value(headers,headers.has("Host")?"Host":"host");
            }
            if(!host.isEmpty()){
                require(!host.matches("(?s).*\\p{Cntrl}.*"));
                if(net.equals("ws"))opts.put("headers",new JSONObject().put("Host",host));
                else opts.put("host",host);
            }
            opts.put("path",t.has("path")?value(t,"path"):"/");
            out.put(net.equals("ws")?"ws-opts":"http-upgrade-opts",opts);
        }else if(net.equals("grpc")&&kind.matches("vless|vmess|trojan")){
            fields(t,"type service_name");
            if(t.has("service_name"))opts.put("grpc-service-name",value(t,"service_name"));
            out.put("grpc-opts",opts);
        }else throw new JSONException("Unsupported transport");
        out.put("network",net);
    }
}
