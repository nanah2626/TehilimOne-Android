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
    getWindow().setStatusBarColor(Color.rgb(16,43,72));
    getWindow().setNavigationBarColor(Color.rgb(16,43,72));
    web=new WebView(this); setContentView(web);
    voice=new TextToSpeech(this,status->{voiceReady=status==TextToSpeech.SUCCESS;});
    web.addJavascriptInterface(new VoiceBridge(),"TogetherVoice");
    if(android.os.Build.VERSION.SDK_INT>=35) web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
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
          if("/places.json".equals(p)||"/dates.json".equals(p))return new WebResourceResponse("application/json","UTF-8",getAssets().open(p.substring(1)));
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
        if (("https".equals(uri.getScheme()) && "fr.chabad.org".equals(uri.getHost()) && uri.getPath().startsWith("/dailystudy/")) || "https://oived.com/SiddurTehilasHashem.pdf".equals(uri.toString())) {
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
  public class VoiceBridge {
    @JavascriptInterface public String speak(String text,String language){
      if(!voiceReady||voice==null)return "initializing";
      if(text==null||text.length()>3900||language==null||language.length()>20)return "invalid";
      Locale loc=Locale.forLanguageTag(language);
      int availability=voice.isLanguageAvailable(loc);
      if(availability<TextToSpeech.LANG_AVAILABLE)return "language";
      runOnUiThread(()->{if(voice!=null&&voiceReady){
        voice.setLanguage(loc);voice.setSpeechRate(0.92f);
        voice.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,"together-brief");
      }});return "ok";
    }
    @JavascriptInterface public void stop(){runOnUiThread(()->{if(voice!=null)voice.stop();});}
  }
  private WebResourceResponse response(int code,String reason,String body){return new WebResourceResponse("application/json","UTF-8",code,reason,Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));}
  @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);web.saveState(out);}
  @Override public void onBackPressed(){web.evaluateJavascript("typeof window.togetherBack==='function' && window.togetherBack()",result->{if(!"true".equals(result)){if(web.canGoBack())web.goBack();else MainActivity.super.onBackPressed();}});}
  @Override protected void onDestroy(){if(voice!=null){voice.stop();voice.shutdown();voice=null;}if(web!=null){web.removeJavascriptInterface("TogetherVoice");web.destroy();}super.onDestroy();}
}
