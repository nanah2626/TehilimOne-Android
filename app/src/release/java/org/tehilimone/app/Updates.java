package org.tehilimone.app;
import android.content.Context;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.net.*;
public final class Updates {
 static String manual(MainActivity a){return "play";}
 static void check(MainActivity a) { /* Google Play manages Android updates. */ }
 static WebResourceResponse index(Context c) throws IOException {
  return new WebResourceResponse("text/html","UTF-8",c.getAssets().open("index.html"));
 }
 static byte[] fetch(String path,int limit) throws IOException {
  if(!path.startsWith("/audio/")||path.contains(".."))throw new IOException();
  HttpURLConnection h=(HttpURLConnection)new URL("https://tehilim-one.chalomraba.workers.dev"+path).openConnection();
  h.setInstanceFollowRedirects(false);h.setConnectTimeout(4000);h.setReadTimeout(9000);
  try{
   if(h.getResponseCode()!=200)throw new IOException();
   try(InputStream in=h.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
    byte[] b=new byte[16384];int n;
    while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException();out.write(b,0,n);}
    return out.toByteArray();
   }
  }finally{h.disconnect();}
 }
}