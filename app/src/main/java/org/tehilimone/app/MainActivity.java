package org.tehilimone.app;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.view.View;
import android.graphics.Color;
public class MainActivity extends Activity {
  private WebView web;
  private static final String LOCAL="file:///android_asset/index.html";
  private boolean fallback=false;
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    getWindow().setStatusBarColor(Color.rgb(16,43,72));
    getWindow().setNavigationBarColor(Color.rgb(16,43,72));
    web=new WebView(this); setContentView(web);
    if(android.os.Build.VERSION.SDK_INT>=35) web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
    WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
        Uri uri=r.getUrl();if(!r.isForMainFrame())return false;
        if("https".equals(uri.getScheme())&&!BuildConfig.WEB_URL.isEmpty()&&uri.getHost()!=null&&uri.getHost().equals(Uri.parse(BuildConfig.WEB_URL).getHost()))return false;
        if("https".equals(uri.getScheme())||"http".equals(uri.getScheme())){try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){} } return true;
      }
      @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()&&!fallback){fallback=true;v.loadUrl(LOCAL);}}
    });
    if(state==null||web.restoreState(state)==null)web.loadUrl(BuildConfig.WEB_URL.isEmpty()?LOCAL:BuildConfig.WEB_URL);
  }
  @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);web.saveState(out);}
  @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
  @Override protected void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
