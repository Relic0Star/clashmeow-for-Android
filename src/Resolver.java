package io.github.relic0star.clashmeow;
import java.net.*;
import java.io.*;
import java.util.*;
import android.util.Base64;
import android.os.SystemClock;
import org.json.*;
import static io.github.madeye.meow.core.MeowCore.nativeConvert;
import static io.github.relic0star.clashmeow.Config.check;

final class Resolver {
    static final List<String> IP=Arrays.asList("223.5.5.5","223.6.6.6","1.12.12.12","120.53.53.53","1.1.1.1","1.0.0.1","8.8.8.8","8.8.4.4");
    static String url(String address){
        check(IP.contains(address),"不支持该 DNS 地址");
        return "https://"+address+"/dns-query";
    }
    static String lookup(String address,String host,boolean v6)throws Exception {
        String prefix=(v6?"6:":"4:")+host+"|";
        byte[] query=Base64.decode(nativeConvert(prefix,2),Base64.NO_WRAP);
        check(query.length>0,"请检查节点域名");
        HttpURLConnection h=(HttpURLConnection)new URL(url(address)).openConnection(Proxy.NO_PROXY);
        try {
            h.setConnectTimeout(4500);h.setReadTimeout(4500);h.setInstanceFollowRedirects(false);h.setDoOutput(true);
            h.setRequestMethod("POST");
            h.setRequestProperty("Content-Type","application/dns-message");h.setRequestProperty("Accept","application/dns-message");
            try(OutputStream out=h.getOutputStream()){out.write(query);}
            check(h.getResponseCode()==200&&"application/dns-message".equalsIgnoreCase(h.getContentType().split(";")[0].trim()),"加密 DNS 响应无效");
            try(InputStream in=h.getInputStream();ByteArrayOutputStream data=new ByteArrayOutputStream()){
                byte[] buf=new byte[4096];int n;
                while((n=in.read(buf))!=-1){check(data.size()+n<=65535,"DNS 应答过长");data.write(buf,0,n);}
                return nativeConvert(prefix+Base64.encodeToString(data.toByteArray(),Base64.NO_WRAP),2);
            }
        }finally{h.disconnect();}
    }
    static JSONObject test(String ip)throws Exception {
        long start=SystemClock.elapsedRealtime();
        check(!lookup(ip,"example.com",false).isEmpty(),"加密 DNS 未返回有效地址");
        return new JSONObject().put("delay",SystemClock.elapsedRealtime()-start);
    }
    static void pin(JSONObject node,String dns)throws Exception {
        String a=nativeConvert(node.toString(),1);
        check(!a.isEmpty(),"不兼容的加密节点");
        if(a.startsWith("@")){
            String domain=a.substring(1),family=node.optString("ip-version");
            boolean prefer6=family.startsWith("ipv6");
            a=lookup(dns,domain,prefer6);
            if(a.isEmpty()&&!family.equals("ipv4")&&!family.equals("ipv6"))a=lookup(dns,domain,!prefer6);
            check(!a.isEmpty(),"加密 DNS 未能解析节点，连接已取消");
            String type=node.getString("type"),key=type.matches("vless|vmess")?"servername":"sni";
            if(!type.equals("ss")&&node.optString(key).trim().isEmpty())node.put(key,domain);
        }
        node.put("server",a);
    }
}
