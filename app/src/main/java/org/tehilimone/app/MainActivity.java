package org.tehilimone.app;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.view.View;
import android.graphics.Color;
import java.io.*;
import java.net.*;
import java.util.*;
import android.speech.tts.TextToSpeech;
import android.media.AudioAttributes;
public class MainActivity extends Activity {
  private WebView web;
  private TextToSpeech voice;
  private volatile boolean voiceReady=false;
  private static final String LOCAL="https://appassets.androidplatform.net/index.html";
  private boolean fallback=false;
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    PrayerJob.schedule(this);
    if(android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0 && !getPreferences(0).getBoolean("asked",false)){
      getPreferences(0).edit().putBoolean("asked",true).apply();
      requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},150);
    }
    getWindow().setStatusBarColor(Color.rgb(16,43,72));
    getWindow().setNavigationBarColor(Color.rgb(16,43,72));
    web=new WebView(this); setContentView(web);
    voice=new TextToSpeech(this,status->{voiceReady=status==TextToSpeech.SUCCESS;});
    voice.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener(){
      public void onStart(String id){}
      public void onDone(String id){notifyAudio(id,true);}
      public void onError(String id){notifyAudio(id,false);}
    });
    web.addJavascriptInterface(new VoiceBridge(),"TogetherVoice");
    if(android.os.Build.VERSION.SDK_INT>=35) findViewById(android.R.id.content).setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return android.view.WindowInsets.CONSUMED;});
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
        Uri u=r.getUrl();
        if(!"https".equals(u.getScheme())||!"appassets.androidplatform.net".equals(u.getHost()))return null;
        String p=u.getEncodedPath();
        if(!"GET".equals(r.getMethod()))return response(405,"Method Not Allowed","{}");
        try {
          if("/index.html".equals(p)||"/".equals(p)){if(r.isForMainFrame())staged=false;return Updates.index(MainActivity.this);}
          if ("/habad.js".equals(p)) return new WebResourceResponse("application/javascript","UTF-8",getAssets().open("habad.js"));
          if (p != null && p.matches("/siddur/[0-9]{1,3}\\.png")) return new WebResourceResponse("image/png",null,getAssets().open(p.substring(1)));
          if(p!=null && p.matches("/audio/(psalms-v1/(fr|he)/[0-9]{1,3}/[0-9]{1,3}|studies/[0-9]{4}-[0-9]{2}-[0-9]{2}-(torahreadingIL|torahreading|tanya)|fr/dvar/[a-z-]{1,60}|fr/sidour/[0-9]{1,3}|fr/tanya/[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]{1,3}|fr/torah/(Genesis|Exodus|Leviticus|Numbers|Deuteronomy)/[0-9]{1,3}/[0-9]{1,3})\\.mp3")){
            try {
              InputStream stream=getAssets().open(p.substring(1));
              return new WebResourceResponse("audio/mpeg",null,200,"OK",
                Collections.singletonMap("Content-Length",Integer.toString(stream.available())),stream);
            } catch(IOException missing){
              if(p.startsWith("/audio/")){
                byte[] sound=Updates.fetch(p,8000000);
                return new WebResourceResponse("audio/mpeg",null,200,"OK",Collections.singletonMap("Content-Length",Integer.toString(sound.length)),new ByteArrayInputStream(sound));
              }
              return response(404,"Not Found","{}");
            }
          }
          if("/check-updates".equals(p)){
            String status;
            try {status=Updates.manual(MainActivity.this);}catch(Exception e){status="error";}
            return new WebResourceResponse("application/json","UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),
              new ByteArrayInputStream(org.json.JSONObject.quote(status).getBytes("UTF-8")));
          }
          if("/lessons.json".equals(p)){
            boolean online=false;
            org.json.JSONObject bundled;
            try(InputStream src=getAssets().open("lessons.json");Scanner scanner=new Scanner(src,"UTF-8")){
              bundled=new org.json.JSONObject(scanner.useDelimiter("\\A").next());
            }
            try {
            HttpURLConnection h=(HttpURLConnection)new URL("https://tehilim-one.chalomraba.workers.dev/lessons.json").openConnection();
            h.setConnectTimeout(4000);h.setReadTimeout(6000);h.setInstanceFollowRedirects(false);h.setUseCaches(false);
            try{
              if(h.getResponseCode()==200)try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] b=new byte[8192];int n;
                while((n=in.read(b))!=-1){if(out.size()+n>4000000)throw new IOException();out.write(b,0,n);}
                org.json.JSONObject fresh=new org.json.JSONObject(out.toString("UTF-8"));
                for(Iterator<String> keys=fresh.keys();keys.hasNext();){
                  String key=keys.next();
                  bundled.put(key,fresh.get(key));
                }
                online=fresh.length()>0;
              }
            }finally{h.disconnect();}
            } catch(Exception unavailable){ /* Offline lessons stay available. */ }
            if(!online&&"1".equals(u.getQueryParameter("manual")))return response(503,"Offline","{}");
            return new WebResourceResponse("application/json","UTF-8",new ByteArrayInputStream(bundled.toString().getBytes("UTF-8")));
          }
          if(p!=null&&p.matches("/torah(Genesis|Exodus|Leviticus|Numbers|Deuteronomy)[.]json"))return new WebResourceResponse("application/json","UTF-8",getAssets().open(p.substring(1)));
          if("/beth-habad.json".equals(p)||"/earth-110m.json".equals(p)||"/prayer.json".equals(p)||"/fr.json".equals(p)||"/places.json".equals(p)||"/dates.json".equals(p))return new WebResourceResponse("application/json","UTF-8",getAssets().open(p.substring(1)));
          String prefix="/api/library/";
          if(p==null||!p.startsWith(prefix))return response(404,"Not Found","{}");
          String part=p.substring(prefix.length()), base;
          if("netanya".equals(part))return new WebResourceResponse("application/json","UTF-8",getAssets().open("api/library/netanya"));
          if("offline/psalms".equals(part))return new WebResourceResponse("application/json","UTF-8",getAssets().open("api/library/offline/psalms"));
          if("cities".equals(part))base="https://geocoding-api.open-meteo.com/v1/search";
          else if(part.startsWith("versions/")&&part.length()<350&&!part.substring(9).contains("/")&&!part.contains(".."))base="https://www.sefaria.org/api/texts/versions/"+part.substring(9);
          else if("zmanim".equals(part))base="https://www.hebcal.com/zmanim";
          else if("hebcal".equals(part))base="https://www.hebcal.com/hebcal";
          else if("globe".equals(part))base="https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json";
          else if(part.startsWith("index/")&&part.length()<350&&!part.substring(6).contains("/")&&!part.contains(".."))base="https://www.sefaria.org/api/v2/raw/index/"+part.substring(6);
          else if("calendars".equals(part))base="https://www.sefaria.org/api/calendars";
          else if(part.startsWith("texts/")&&part.length()<700&&!part.substring(6).contains("/")&&!part.contains(".."))base="https://www.sefaria.org/api/v3/texts/"+part.substring(6);
          else return response(404,"Not Found","{}");
          if(u.getEncodedQuery()!=null)base+="?"+u.getEncodedQuery();
          HttpURLConnection c=(HttpURLConnection)new URL(base).openConnection();
          c.setConnectTimeout(10000);c.setReadTimeout(12000);c.setInstanceFollowRedirects(false);
          c.setRequestProperty("Accept","application/json");c.setRequestProperty("User-Agent","TEHILIM-ONE/0.2");
          try {
            if(c.getResponseCode()!=200)return response(502,"Bad Gateway","{}");
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
              byte[] b=new byte[8192];int n,total=0;
              while((n=in.read(b))!=-1){total+=n;if(total>6000000)return response(502,"Bad Gateway","{}");out.write(b,0,n);}
              return new WebResourceResponse("application/json","UTF-8",new ByteArrayInputStream(out.toByteArray()));
            }
          } finally {c.disconnect();}
        }catch(Exception e){return response(502,"Bad Gateway","{}");}
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
        Uri uri=r.getUrl();if(!r.isForMainFrame())return false;
        // Require a user gesture for dialling, directory links and individual JEM videos.
        // The caller decides whether to place a call. No CALL_PHONE permission.
        if (uri.toString().matches("tel:[+][1-9][0-9]{6,14}") || isDirectoryLink(uri) || isRabbiVideo(uri)) {
          if (r.hasGesture()) {
            try {
              String action="tel".equals(uri.getScheme())?Intent.ACTION_DIAL:Intent.ACTION_VIEW;
              startActivity(new Intent(action,uri));
            } catch (android.content.ActivityNotFoundException | SecurityException ex) {
              android.widget.Toast.makeText(MainActivity.this,
                "Aucune application pour ouvrir ce lien.",android.widget.Toast.LENGTH_SHORT).show();
            }
          }
          return true;
        }
        if (isDvarLink(uri) || ("https://play.google.com/store/apps/details?id="+getPackageName()).equals(uri.toString()) || "https://tehilim-one.chalomraba.workers.dev/confidentialite".equals(uri.toString()) || "https://www.sefaria.org/Weekday_Siddur_Chabad".equals(uri.toString()) || "https://creativecommons.org/licenses/by-sa/4.0/".equals(uri.toString()) || ("https".equals(uri.getScheme()) && "fr.chabad.org".equals(uri.getHost()) && uri.getPath().startsWith("/dailystudy/")) || "https://oived.com/SiddurTehilasHashem.pdf".equals(uri.toString())) {
          try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); } catch (android.content.ActivityNotFoundException ignored) {}
          return true;
        }
        if("https".equals(uri.getScheme())&&!BuildConfig.WEB_URL.isEmpty()&&uri.getHost()!=null&&uri.getHost().equals(Uri.parse(BuildConfig.WEB_URL).getHost()))return false;
        if("https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())&&"/index.html".equals(uri.getPath()))return false;
        return true;
      }
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()&&!fallback){fallback=true;v.loadUrl(LOCAL);}}
    });
    if(state==null&&"org.tehilimone.app.REFUA".equals(getIntent().getAction()))web.loadUrl(LOCAL+"#refua");
    else if(state==null||web.restoreState(state)==null)web.loadUrl(LOCAL);
  }
  // Never load a third-party player in the WebView exposing TogetherVoice.
  // Only links from the bundled selection can launch an external video.
  private Set<String> rabbiVideoIds;
  private boolean isRabbiVideo(Uri uri) {
    if (!uri.toString().matches("https://www[.]youtube[.]com/watch[?]v=[a-zA-Z0-9_-]{11}")) return false;
    if (rabbiVideoIds == null) {
      Set<String> ids = new HashSet<>();
      try (InputStream data = getAssets().open("rabbi.json");
           Scanner reader = new Scanner(data, "UTF-8")) {
        org.json.JSONObject weeks = new org.json.JSONObject(reader.useDelimiter("\\A").next());
        for (Iterator<String> keys = weeks.keys(); keys.hasNext();) {
          org.json.JSONArray days = weeks.getJSONObject(keys.next()).getJSONArray("days");
          for (int i=0; i<days.length(); i++) ids.add(days.getJSONArray(i).getString(0));
        }
      } catch (IOException | org.json.JSONException | NoSuchElementException invalid) {
        return false;
      }
      rabbiVideoIds = ids;
    }
    return rabbiVideoIds.contains(uri.getQueryParameter("v"));
  }
  private static boolean isDirectoryLink(Uri u) {
    if(!"https".equals(u.getScheme()) || u.getFragment()!=null) return false;
    String authority=u.getEncodedAuthority(), path=u.getEncodedPath();
    if(authority==null || path==null) return false;
    if("www.google.com".equals(authority))
      return "/maps/search/".equals(path) && "1".equals(u.getQueryParameter("api"))
        && u.getQueryParameter("query")!=null && u.getQueryParameterNames().size()==2;
    if("www.lubavitch.com".equals(authority)) return path.startsWith("/centers/");
    if(Arrays.asList("www.chabad.org","fr.chabad.org","he.chabad.org","de.chabad.org",
        "it.chabad.org","es.chabad.org","pt.chabad.org").contains(authority))
      return path.startsWith("/jewish-centers/");
    return Arrays.asList(
        "https://anash.org/qatar-chabad-holds-first-public-menorah-lighting/",
        "https://chabad.ph/manila/en/chabad-house/",
        "https://chabadalbania.com/",
        "https://chabadelsalvador.org/en/chabad-house/",
        "https://chabadethiopia.ravpage.co.il/member",
        "https://chabadhonduras.com/Home",
        "https://chabadnamibia.com/en/",
        "https://chabadnicaragua.com/en/about/",
        "https://chabadsrilanka.org/en/",
        "https://chabadzanzibar.com/en/about/",
        "https://fjc-fsu.org/centers/kiev/",
        "https://globuskasher.com/en/judaism/chabad-house-ljubljana-slovenia/",
        "https://habadnetanya.fr/qui-sommes-nous",
        "https://kipaonmap.com/madagascar/chabad/",
        "https://koshertraveling.co/en/san-pedro-belize/chabad/chabad-house-belize",
        "https://www.chabad.org.il/Branchs/Item.asp?ArticleID=65775&CategoryID=146",
        "https://www.chabad.org.il/Branchs/Item.asp?ArticleID=65856&CategoryID=146",
        "https://www.chabadbermuda.com/",
        "https://www.chabaddelhi.com/en/Contact_Us",
        "https://www.charidy.com/chabadbolivia",
        "https://www.jewishthailand.com/templates/articlecco_cdo/aid/913657/jewish/Laos.htm",
        "https://www.koshertraveldeals.com/browse/chabad_house/turkey/istanbul"
    ).contains(u.toString());
  }
  // Only open the French study resources in the external browser. Never load
  // an external document in this WebView, which owns the speech bridge.
  private static boolean isDvarLink(Uri u) {
    if (!"https".equals(u.getScheme()) || u.getEncodedQuery()!=null || u.getFragment()!=null) return false;
    String host=u.getEncodedAuthority(), path=u.getEncodedPath();
    if (path==null) return false;
    return ("dvarmalkhout.netlify.app".equals(host)
        && path.matches("/(berechit|chemot|vayikra|bamidbar|devarim)/[a-z-]{1,60}[.]pdf"))
      || ("chabadpedia.net".equals(host) && path.matches("/fr/[-A-Za-z0-9_%]+"))
      || ("dvarmalkhout.e-monsite.com".equals(host)
        && path.matches("/medias/files/[a-z0-9-]+[.]pdf"));
  }
  volatile boolean staged;
  void applyWhenIdle(){
    staged=true;
    if(web==null||isDestroyed()||isFinishing())return;
    web.evaluateJavascript("typeof page==='string' && page==='home' && !document.hidden && !document.querySelector('dialog[open],details[open],input:focus')",ok->{
      if("true".equals(ok)&&web!=null&&staged){staged=false;web.reload();}
    });
  }
  @Override protected void onResume(){
    super.onResume();
    if(staged)applyWhenIdle();
    Updates.check(this);
  }
  private void notifyAudio(String id, boolean ok){
    if(id==null||!id.matches("[0-9]+"))return;
    runOnUiThread(()->{if(web!=null)web.evaluateJavascript("window.voiceDone && window.voiceDone("+id+","+ok+")",null);});
  }
  private List<android.speech.tts.Voice> voices(String lang){
    List<android.speech.tts.Voice> available=new ArrayList<>();
    if(!voiceReady||voice==null)return available;
    Set<android.speech.tts.Voice> all=voice.getVoices();
    if(all!=null)for(android.speech.tts.Voice v:all){
      if(v.getLocale().getLanguage().equals(Locale.forLanguageTag(lang).getLanguage())
          && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) available.add(v);
    }
    available.sort(Comparator.comparingInt((android.speech.tts.Voice v)->v.getQuality()
      +(v.getLocale().getCountry().equals(Locale.forLanguageTag(lang).getCountry())?100:0)
      +(v.isNetworkConnectionRequired()?0:250)).reversed().thenComparing(android.speech.tts.Voice::getName));
    return available;
  }
  public class VoiceBridge {
    @JavascriptInterface public boolean supportsBethHabad(){return true;}
    @JavascriptInterface public boolean supportsDvar(){return true;}
    @JavascriptInterface public boolean supportsRabbiVideos(){return true;}
    @JavascriptInterface public boolean hasFrenchNarration(){return true;}
    @JavascriptInterface public String installedVersion(){return BuildConfig.VERSION_NAME;}
    @JavascriptInterface public String list(String lang){
      org.json.JSONArray a=new org.json.JSONArray();
      try{for(android.speech.tts.Voice v:voices(lang))a.put(new org.json.JSONArray().put(v.getName()).put(v.isNetworkConnectionRequired()));}catch(Exception ignored){}
      return a.toString();
    }
    @JavascriptInterface public void play(String text,String language,String name,float rate,String id){
      runOnUiThread(()->{
        if(!voiceReady||voice==null||text==null||text.length()>3900){notifyAudio(id,false);return;}
        try{
          Locale loc=Locale.forLanguageTag(language);
          if(voice.setLanguage(loc)<TextToSpeech.LANG_AVAILABLE){notifyAudio(id,false);return;}
          List<android.speech.tts.Voice> options=voices(language);
          if(!options.isEmpty()){
            android.speech.tts.Voice best=options.get(0);
            for(android.speech.tts.Voice v:options)if(v.getName().equals(name))best=v;
            voice.setVoice(best);
          }
          voice.setSpeechRate(Math.max(.65f,Math.min(1.3f,rate)));
          voice.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
          if(voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,id)==TextToSpeech.ERROR)notifyAudio(id,false);
        }catch(Exception e){notifyAudio(id,false);}
      });
    }
    @JavascriptInterface public void stop(){runOnUiThread(()->{if(voice!=null)voice.stop();});}
  }
  private WebResourceResponse response(int code,String reason,String body){return new WebResourceResponse("application/json","UTF-8",code,reason,Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));}
  @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);web.saveState(out);}
  @Override public void onBackPressed(){web.evaluateJavascript("typeof window.togetherBack==='function' && window.togetherBack()",result->{if(!"true".equals(result)){if(web.canGoBack())web.goBack();else MainActivity.super.onBackPressed();}});}
  @Override protected void onDestroy(){if(voice!=null){voice.stop();voice.shutdown();voice=null;}if(web!=null){web.removeJavascriptInterface("TogetherVoice");web.destroy();}super.onDestroy();}
}
