package io.github.relic0star.clashmeow;

import static io.github.madeye.meow.core.MeowCore.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Android runtime test. Uses only local fixtures unless -Online is requested. */
public final class AndroidCoreTest {
    private static void require(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }
    private static String profile(int port,boolean online) {
        StringBuilder s = new StringBuilder("mode: rule\nlog-level: warning\nunified-delay: true\nproxies:\n");
        for (int i = 0; i < 1200; i++)
            s.append("  - {name: 'HK ").append(i).append("', type: http, server: 127.0.0.1, port: ")
                    .append(port).append(", username: example, password: only-for-fixture}\n");
        if(online)s.append("  - {name: Online, type: http, server: 10.0.2.2, port: 18677}\n");
        s.append("proxy-providers:\n  fixture:\n    type: inline\n    payload:\n")
                .append("      - {name: 'Tokyo Provider', type: http, server: 127.0.0.1, port: ")
                .append(port).append("}\nproxy-groups:\n")
                .append("  - {name: Primary, type: select, proxies: ['HK 1', 'HK 2']}\n")
                .append("  - {name: Backup, type: select, proxies: ['HK 3']}\n")
                .append("  - {name: Live, type: select, use: [fixture]}\n")
                .append("rules: ['MATCH,Primary']\n");
        return s.toString();
    }
    private static void profileRules(String source)throws Exception {
        JSONArray flags=new JSONArray();
        JSONObject original=Config.parse(source,flags);
        require(Config.hasProviders(original)&&flags.length()>=1200,"provider metadata");
        int originalCount=Config.nodes(original).length();
        require(Config.chainable(Config.nodes(original).getJSONObject(0)),"http relay not available");
        JSONObject prefs=new JSONObject().put("chain",new JSONArray().put("HK 1").put("HK 2"));
        JSONObject runtime=Config.effective(original,prefs,"");
        require(Config.nodes(runtime).length()==2&&originalCount>=1200&&!Config.hasProviders(runtime),"relay projection");
        require(runtime.getJSONArray("rules").getString(0).equals("NETWORK,UDP,REJECT"),"relay UDP policy");
        require(nativeValidateConfig(runtime.toString())==0,"relay validation");
        JSONObject direct=Config.parse("rules: ['MATCH,DIRECT']\n");
        require(!Config.hasProviders(direct),"static profile blocked");
        require(Config.hasProviders(new JSONObject().put("rule-providers",new JSONObject())),"rule providers ignored");
        System.out.println("PASS static/provider detection and relay configuration");
    }
    private static void snapshots() throws Exception {
        String summary = nativeProxySnapshot(true, false);
        JSONObject home = new JSONObject(summary);
        require("Primary".equals(home.getString("group")), "wrong primary group");
        require("HK 1".equals(home.getString("name")), "wrong primary node");
        require(summary.length() < 256 && !home.has("proxies"), "unexpected table on Home");
        String json = nativeProxySnapshot(false, false);
        require(!json.contains("only-for-fixture") && !json.contains("127.0.0.1"), "private fields in view");
        JSONObject view = new JSONObject(json), nodes = view.getJSONObject("proxies");
        require("Primary".equals(view.getJSONArray("groups").getString(0)), "unstable group order");
        require("Http".equalsIgnoreCase(nodes.getJSONObject("Tokyo Provider").getString("type")),
                "provider node type missing");
        require(nodes.has("HK 1199") && !nodes.getJSONObject("HK 1").has("history"), "wrong node table");
        if (nodes.has("GLOBAL"))
            require("GLOBAL".equals(new JSONObject(nativeProxySnapshot(true, true)).getString("group")), "global mode");
        long[] small = new long[21], full = new long[21];
        for (int i = 0; i < small.length; i++) {
            long start = System.nanoTime();
            nativeProxySnapshot(true, false);
            long middle = System.nanoTime();
            nativeProxySnapshot(false, false);
            small[i] = middle - start;
            full[i] = System.nanoTime() - middle;
        }
        Arrays.sort(small);
        Arrays.sort(full);
        System.out.println("1200 fixture nodes, summary vs table: " + summary.getBytes("UTF-8").length + " / "
                + json.getBytes("UTF-8").length + " bytes, median JNI " + small[10] / 1000 + " / "
                + full[10] / 1000 + " us");
    }
    private static void online() throws Exception {
        for(String host:new String[]{"cp.cloudflare.com","www.gstatic.com"}) {
            int[] delay=new int[3];
            for(int i=0;i<delay.length;i++){
                JSONObject value=new JSONObject(nativeProbeProxy(300+i,"Online",i==2?"delay-retry":"delay",host));
                delay[i]=value.optInt("delay");
                require(delay[i]>0,host+" test failed: "+value.optString("code","timeout"));
                JSONObject table=new JSONObject(nativeProxySnapshot(false,false));
                require(table.getJSONObject("proxies").getJSONObject("Online").getInt("delay")==delay[i],
                        "last delay differs from measured delay");
            }
            Arrays.sort(delay);
            System.out.println("HTTPS 204 through emulator fixture: "+host+" "+Arrays.toString(delay)+" ms");
        }
    }
    private static HttpURLConnection controller(String address,String path)throws Exception {
        HttpURLConnection h=(HttpURLConnection)new URL("http://"+address+path).openConnection(Proxy.NO_PROXY);
        h.setInstanceFollowRedirects(false);
        h.setConnectTimeout(1500);
        h.setReadTimeout(5000);
        h.setRequestProperty("Authorization","Bearer "+nativeApiSecret());
        return h;
    }
    private static void selection(String address)throws Exception {
        // Compare the same active route table through the previous HTTP path
        // and the new JNI view. Timing includes reading and parsing the HTTP body.
        long[] times=new long[5];
        int size=0;
        for(int i=0;i<times.length;i++){
            long start=System.nanoTime();
            HttpURLConnection h=controller(address,"/proxies");
            try{
                String json=Config.read(h.getInputStream());
                JSONObject group=new JSONObject(json).getJSONObject("proxies").getJSONObject("Primary");
                require("HK 1".equals(group.getString("now")),"controller and snapshot disagree");
                times[i]=System.nanoTime()-start;
                size=json.getBytes(StandardCharsets.UTF_8).length;
            }finally{h.disconnect();}
        }
        Arrays.sort(times);
        System.out.println("Controller table: "+size+" bytes, median GET + parse "+times[2]/1000+" us");
        for(String name:new String[]{"HK 2","absent","HK 1"}){
            HttpURLConnection h=controller(address,"/proxies/Primary");
            try{
                h.setRequestMethod("PUT");
                h.setRequestProperty("Content-Type","application/json");
                h.setDoOutput(true);
                try(OutputStream out=h.getOutputStream()){
                    out.write(new JSONObject().put("name",name).toString().getBytes(StandardCharsets.UTF_8));
                }
                boolean valid=!"absent".equals(name);
                require(h.getResponseCode()==(valid?204:400),"unexpected selection status");
                String expected=valid?name:"HK 2";
                require(expected.equals(new JSONObject(nativeProxySnapshot(true,false)).getString("name")),
                        "incorrect selection after "+name);
            }finally{h.disconnect();}
        }
        System.out.println("PASS controller selection, rejection and snapshot consistency");
    }
    private static void failedProbes(ServerSocket server)throws Exception {
        ExecutorService worker=Executors.newSingleThreadExecutor();
        try{
            Future<String> rejected=worker.submit(()->nativeProbeProxy(350,"HK 1","delay","www.gstatic.com"));
            try(Socket socket=server.accept()){
                socket.setSoTimeout(2000);
                BufferedReader input=new BufferedReader(new InputStreamReader(socket.getInputStream()));
                require(input.readLine().startsWith("CONNECT www.gstatic.com:443 "),"incorrect gstatic host");
                while(!input.readLine().isEmpty()) {}
                socket.getOutputStream().write("HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n"
                        .getBytes(StandardCharsets.US_ASCII));
                JSONObject response=new JSONObject(rejected.get(2,TimeUnit.SECONDS));
                require("failed".equals(response.optString("code"))&&!response.has("delay"),"proxy error misclassified");
            }
            long start=System.nanoTime();
            Future<String> stalled=worker.submit(()->nativeProbeProxy(351,"HK 2","delay","cp.cloudflare.com"));
            try(Socket socket=server.accept()){
                JSONObject result=new JSONObject(stalled.get(10,TimeUnit.SECONDS));
                long elapsed=(System.nanoTime()-start)/1000000;
                require(result.getInt("delay")==0&&elapsed>=5500,"timeout misclassified");
                System.out.println("PASS transport errors distinguished from timeout ("+elapsed+" ms)");
            }
        }finally{worker.shutdownNow();}
    }
    private static void stopDuringProbe(ServerSocket server)throws Exception {
        ExecutorService worker=Executors.newSingleThreadExecutor();
        try{
            Future<String> pending=worker.submit(()->nativeProbeProxy(400,"HK 1","delay","cp.cloudflare.com"));
            try(Socket accepted=server.accept()){
                nativeStopEngine();
                JSONObject result=new JSONObject(pending.get(2,TimeUnit.SECONDS));
                require("cancelled".equals(result.optString("code")),"shutdown left a pending probe");
            }
        }finally{worker.shutdownNow();}
    }
    private static void cancellation(ServerSocket server) throws Exception {
        ExecutorService workers = Executors.newFixedThreadPool(5);
        List<Socket> sockets = new ArrayList<>();
        try {
            server.setSoTimeout(3500);
            List<Future<String>> results = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                final int index = i;
                results.add(workers.submit(() -> nativeProbeProxy(100 + index,
                        index == 4 ? "Tokyo Provider" : "HK " + index, "delay", "cp.cloudflare.com")));
            }
            for (int i = 0; i < 5; i++) {
                Socket socket = server.accept();
                sockets.add(socket);
                socket.setSoTimeout(2000);
                BufferedReader in=new BufferedReader(new InputStreamReader(socket.getInputStream()));
                String request = in.readLine();
                require(request.startsWith("CONNECT cp.cloudflare.com:443 "), "unexpected test target");
                while(!in.readLine().isEmpty()) {}
            }
            long start = System.nanoTime();
            for (int i = 0; i < 5; i++) nativeCancelProxyProbe(100 + i);
            for (Future<String> result : results) {
                JSONObject value = new JSONObject(result.get(2, TimeUnit.SECONDS));
                require("cancelled".equals(value.optString("code")), "probe not cancelled");
            }
            for(Socket socket:sockets){
                try {require(socket.getInputStream().read()==-1,"cancel did not close the socket");}
                catch(SocketException closed) { /* Reset rather than FIN is also a closed socket. */ }
            }
            System.out.println("5 stalled probes cancelled and closed in " + (System.nanoTime() - start) / 1000 + " us");
            nativeCancelProxyProbe(200);
            JSONObject early = new JSONObject(nativeProbeProxy(200, "HK 0", "delay-retry", "www.gstatic.com"));
            require("cancelled".equals(early.optString("code")), "queued cancellation lost");
            JSONObject unknown = new JSONObject(nativeProbeProxy(201, "absent", "delay", "cp.cloudflare.com"));
            require("no-proxy".equals(unknown.optString("code")), "unknown proxy accepted");
            JSONObject blocked = new JSONObject(nativeProbeProxy(202, "HK 1", "delay", "example.org"));
            require("bad-request".equals(blocked.optString("code")), "unexpected test address accepted");
        } finally {
            for (Socket socket : sockets) socket.close();
            workers.shutdownNow();
        }
    }
    public static void main(String[] args) throws Exception {
        boolean checkOnline=args.length>1&&"online".equals(args[1]);
        File home = new File(args[0], "meow");
        require(home.isDirectory() || home.mkdirs(), "test directory");
        try (ServerSocket local = new ServerSocket(0, 10, InetAddress.getByName("127.0.0.1"))) {
            String source=profile(local.getLocalPort(),checkOnline);
            try (FileOutputStream file = new FileOutputStream(new File(home, "config.yaml"))) {
                file.write(source.getBytes(StandardCharsets.UTF_8));
            }
            nativeSetHomeDir(home.getAbsolutePath());
            profileRules(source);
            String address;
            try(ServerSocket free=new ServerSocket(0,1,InetAddress.getByName("127.0.0.1"))){
                address="127.0.0.1:"+free.getLocalPort();
            }
            require(nativeStartEngine(address, UUID.randomUUID().toString(), "rule", true, false) == 0,
                    "engine startup failed: " + nativeGetLastError());
            try {
                snapshots();
                selection(address);
                cancellation(local);
                failedProbes(local);
                if(checkOnline)online();
                stopDuringProbe(local);
            } finally {
                if(nativeIsRunning())nativeStopEngine();
            }
            require(!nativeIsRunning(), "engine failed to stop");
            require("".equals(nativeProxySnapshot(true,false)), "a stopped engine exposed stale state");
            System.out.println("PASS native views, provider nodes, local cancellation and shutdown");
        }
    }
}
