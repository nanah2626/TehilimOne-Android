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
    setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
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
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setMediaPlaybackRequiresUserGesture(false);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient(){
      @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
        Uri u=r.getUrl();
        if(!"https".equals(u.getScheme())||!"appassets.androidplatform.net".equals(u.getHost()))return null;
        String p=u.getEncodedPath();
        if(!"GET".equals(r.getMethod()))return response(405,"Method Not Allowed","{}");
        try {
          if("/index.html".equals(p)||"/".equals(p))return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
          if ("/habad.js".equals(p)) return new WebResourceResponse("application/javascript","UTF-8",getAssets().open("habad.js"));
          if (p != null && p.matches("/siddur/[0-9]{1,3}\\.png")) return new WebResourceResponse("image/png",null,getAssets().open(p.substring(1)));
          if("/lessons.json".equals(p))return new WebResourceResponse("application/json","UTF-8",getAssets().open("lessons.json"));
          if(p!=null&&p.matches("/audio/(?:psalms-v1/(?:fr|he)/[0-9]{1,3}/[0-9]{1,3}|studies/[0-9]{4}-[0-9]{2}-[0-9]{2}-(?:tanya|torahreading|torahreadingIL))\\.mp3"))return openAudio(p.substring(1),r.getRequestHeaders());
          if("/prayer.json".equals(p)||"/fr.json".equals(p)||"/places.json".equals(p)||"/dates.json".equals(p))return new WebResourceResponse("application/json","UTF-8",getAssets().open(p.substring(1)));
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
        if ("https://www.sefaria.org/Weekday_Siddur_Chabad".equals(uri.toString()) || "https://creativecommons.org/licenses/by-sa/4.0/".equals(uri.toString()) || ("https".equals(uri.getScheme()) && "fr.chabad.org".equals(uri.getHost()) && uri.getPath().startsWith("/dailystudy/")) || "https://oived.com/SiddurTehilasHashem.pdf".equals(uri.toString())) {
          try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); } catch (android.content.ActivityNotFoundException ignored) {}
          return true;
        }
        if("https".equals(uri.getScheme())&&!BuildConfig.WEB_URL.isEmpty()&&uri.getHost()!=null&&uri.getHost().equals(Uri.parse(BuildConfig.WEB_URL).getHost()))return false;
        if("https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())&&"/index.html".equals(uri.getPath()))return false;
        return true;
      }
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()&&!fallback){fallback=true;v.loadUrl(LOCAL);}}
    });
    if(state==null||web.restoreState(state)==null)web.loadUrl(LOCAL);
  }
  private WebResourceResponse openAudio(String name,Map<String,String> request) throws IOException {
    byte[] bytes;
    try (InputStream in=getAssets().open(name); ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] buffer=new byte[8192];
      for(int n;(n=in.read(buffer))!=-1;){if(out.size()+n>4000000)throw new IOException("Audio asset too large");out.write(buffer,0,n);}
      bytes=out.toByteArray();
    }catch(FileNotFoundException missing){return response(404,"Not Found","{}");}
    String range=null;
    for(Map.Entry<String,String> entry:request.entrySet())if("Range".equalsIgnoreCase(entry.getKey()))range=entry.getValue();
    Map<String,String> headers=new HashMap<>();headers.put("Accept-Ranges","bytes");
    int begin=0,end=bytes.length-1,status=200;
    if(range!=null){
      java.util.regex.Matcher m=java.util.regex.Pattern.compile("bytes=(\\d{0,10})-(\\d{0,10})").matcher(range.trim());
      boolean valid=m.matches()&&(!m.group(1).isEmpty()||!m.group(2).isEmpty());
      if(valid){
        if(m.group(1).isEmpty())begin=(int)Math.max(0,bytes.length-Long.parseLong(m.group(2)));
        else{
          long wanted=Long.parseLong(m.group(1));
          if(wanted>=bytes.length)valid=false;
          else begin=(int)wanted;
          if(!m.group(2).isEmpty())end=(int)Math.min(end,Long.parseLong(m.group(2)));
        }
      }
      if(!valid||begin>end){
        headers.put("Content-Range","bytes */"+bytes.length);
        return new WebResourceResponse("audio/mpeg",null,416,"Range Not Satisfiable",headers,new ByteArrayInputStream(new byte[0]));
      }
      status=206;headers.put("Content-Range","bytes "+begin+"-"+end+"/"+bytes.length);
    }
    headers.put("Content-Length",Integer.toString(end-begin+1));
    return new WebResourceResponse("audio/mpeg",null,status,status==206?"Partial Content":"OK",headers,new ByteArrayInputStream(bytes,begin,end-begin+1));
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
          Bundle params=new Bundle();
          params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME,1.0f);
          if(voice.speak(text,TextToSpeech.QUEUE_FLUSH,params,id)==TextToSpeech.ERROR)notifyAudio(id,false);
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
