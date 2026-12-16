package org.tehilimone.app;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.WebResourceResponse;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.json.JSONObject;

public final class Updates {
 static final String BASE="https://tehilim-one.chalomraba.workers.dev";
 private static final String RELEASE="https://github.com/nanah2626/TehilimOne-Android/releases/download/";
 private static final String RETURN="org.tehilimone.app.live.INSTALL";
 private static final Object lock=new Object();
 private static long last;
 private static boolean busy;
 private static final int MAX=2*1024*1024;
 private static File page(Context c){return new File(c.getFilesDir(),"interface-"+BuildConfig.VERSION_CODE+".html");}
 static WebResourceResponse index(Context c) throws IOException {
  InputStream stream;
  synchronized(lock){
   File f=page(c);
   stream=f.isFile()?new FileInputStream(f):c.getAssets().open("index.html");
  }
  return new WebResourceResponse("text/html","UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),stream);
 }
 static byte[] read(InputStream in,int limit)throws IOException{
  ByteArrayOutputStream out=new ByteArrayOutputStream();
  transfer(in,out,limit);
  return out.toByteArray();
 }
 static void transfer(InputStream in,OutputStream out,int limit)throws IOException{
  byte[] b=new byte[32768]; int n;
  while((n=in.read(b))!=-1){if(n>limit)throw new IOException();limit-=n;out.write(b,0,n);}
 }
 static byte[] fetch(String path,int limit)throws IOException{
  HttpURLConnection h=(HttpURLConnection)new URL(BASE+path).openConnection();
  h.setInstanceFollowRedirects(false);h.setUseCaches(false);h.setConnectTimeout(4000);h.setReadTimeout(9000);
  try{
   if(h.getResponseCode()!=200)throw new IOException();
   try(InputStream in=h.getInputStream()){return read(in,limit);}
  }finally{h.disconnect();}
 }
 static String sha(byte[] b)throws Exception{
  byte[] digest=MessageDigest.getInstance("SHA-256").digest(b);
  StringBuilder out=new StringBuilder();
  for(byte v:digest)out.append(String.format(Locale.ROOT,"%02x",v&255));
  return out.toString();
 }
 static void check(MainActivity a){
  synchronized(lock){
   long now=System.currentTimeMillis();
   if(busy||(now>=last&&now-last<900000))return;
   last=now;busy=true;
  }
  new Thread(()->{
   try{
    File[] old=a.getCacheDir().listFiles((dir,name)->name.matches("upgrade-[0-9]+[.]apk"));
    if(old!=null)for(File f:old){
      try{if(Integer.parseInt(f.getName().substring(8,f.getName().length()-4))<=BuildConfig.VERSION_CODE)f.delete();}catch(NumberFormatException ignored){}
    }
    JSONObject info=new JSONObject(new String(fetch("/android-update.json",16384),StandardCharsets.UTF_8));
    int code=info.optInt("versionCode");
    String hash=info.optString("apkSha256");
    try{
    if(code>BuildConfig.VERSION_CODE&&hash.matches("[0-9a-f]{64}")){
     File apk=new File(a.getCacheDir(),"upgrade-"+code+".apk");
     if((apk.exists()||!a.getSystemService(android.net.ConnectivityManager.class).isActiveNetworkMetered())&&prepare(a,apk,code,hash))
       a.runOnUiThread(()->offer(a,apk,code,hash));
     else if(!apk.exists())a.runOnUiThread(()->offer(a,apk,code,hash));
    }
    }catch(Exception ignored){/* The small interface update is independent. */}
    if(!stage(a,info))return;
    a.runOnUiThread(()->a.applyWhenIdle());
   }catch(Exception unavailable){/* Keep the installed version offline. */}
   finally{synchronized(lock){busy=false;}}
  },"TehilimUpdates").start();
 }
 static boolean stage(MainActivity a,JSONObject info)throws Exception{
    if(info.optInt("minShell",Integer.MAX_VALUE)>BuildConfig.VERSION_CODE)throw new IOException();
    String digest=info.getString("htmlSha256");
    if(!digest.matches("[0-9a-f]{64}"))throw new IOException();
    try(InputStream current=index(a).getData()){if(sha(read(current,MAX)).equals(digest))return false;}
    byte[] html=fetch("/?android="+digest,MAX);
    if(!sha(html).equals(digest))throw new IOException();
    String pageText=new String(html,StandardCharsets.UTF_8);
    if(!pageText.contains("function render()")||!pageText.contains("</html>"))throw new IOException();
    File tmp=File.createTempFile("new-ui-",".tmp",a.getFilesDir());
    try{
     try(FileOutputStream out=new FileOutputStream(tmp)){out.write(html);out.getFD().sync();}
     synchronized(lock){if(!tmp.renameTo(page(a)))throw new IOException();}
    }finally{tmp.delete();}

    return true;
 }
 static String manual(MainActivity a)throws Exception{
  synchronized(lock){if(busy)return "busy";busy=true;}
  try{
   JSONObject info=new JSONObject(new String(fetch("/android-update.json",16384),StandardCharsets.UTF_8));
   int code=info.optInt("versionCode");
   String hash=info.optString("apkSha256");
   if(code>BuildConfig.VERSION_CODE&&hash.matches("[0-9a-f]{64}")){
    File apk=new File(a.getCacheDir(),"upgrade-"+code+".apk");
    a.runOnUiThread(()->offer(a,apk,code,hash));
    return "apk";
   }
   if(info.optInt("minShell",Integer.MAX_VALUE)>BuildConfig.VERSION_CODE)return "required";
   boolean changed=stage(a,info);
   if(changed)a.staged=true;
   return a.staged?"ready":"current";
  }finally{synchronized(lock){busy=false;}}
 }
 static boolean verify(Context c,File apk,int code,String hash)throws Exception{
  MessageDigest md=MessageDigest.getInstance("SHA-256");
  try(InputStream in=new FileInputStream(apk)){
   byte[] b=new byte[65536];int n;
   while((n=in.read(b))!=-1)md.update(b,0,n);
  }
  StringBuilder actual=new StringBuilder();
  for(byte v:md.digest())actual.append(String.format(Locale.ROOT,"%02x",v&255));
  if(!actual.toString().equals(hash))return false;
  PackageManager pm=c.getPackageManager();
  PackageInfo me=pm.getPackageInfo(c.getPackageName(),PackageManager.GET_SIGNATURES);
  PackageInfo next=pm.getPackageArchiveInfo(apk.getPath(),PackageManager.GET_SIGNATURES);
  return next!=null&&next.packageName.equals(me.packageName)&&next.versionCode==code&&code>me.versionCode
    &&me.signatures!=null&&me.signatures.length==1&&Arrays.equals(me.signatures,next.signatures);
 }
 static boolean prepare(Context c,File apk,int code,String hash)throws Exception{
  if(apk.exists()&&verify(c,apk,code,hash))return true;
  File tmp=File.createTempFile("upgrade-",".apk",c.getCacheDir());
  HttpURLConnection h=(HttpURLConnection)new URL(RELEASE+"android-"+code+"/TehilimOne.apk").openConnection();
  h.setConnectTimeout(10000);h.setReadTimeout(30000);h.setInstanceFollowRedirects(true);
  try{
   if(h.getResponseCode()!=200||!"https".equals(h.getURL().getProtocol()))return false;
   try(InputStream in=h.getInputStream();OutputStream out=new FileOutputStream(tmp)){transfer(in,out,350*1024*1024);}
   return verify(c,tmp,code,hash)&&tmp.renameTo(apk);
  }finally{h.disconnect();tmp.delete();}
 }
 static void offer(MainActivity a,File apk,int code,String hash){
  if(a.isFinishing()||a.isDestroyed())return;
  if(!a.hasWindowFocus()){synchronized(lock){last=0;}return;}
  new AlertDialog.Builder(a).setTitle("Mise à jour de together יחד")
   .setMessage(apk.exists()?"La mise à jour est prête. Vos réglages seront conservés.":"Télécharger la mise à jour Android maintenant ? Des données mobiles peuvent être utilisées.")
   .setNegativeButton("Plus tard",null).setPositiveButton("Mettre à jour",(d,w)->{
    if(!a.getPackageManager().canRequestPackageInstalls()){
     a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+a.getPackageName())));
     synchronized(lock){last=0;}
     return;
    }
    new Thread(()->{
     try{
      if(!prepare(a,apk,code,hash))throw new IOException();
      install(a,apk);
     }catch(Exception e){a.runOnUiThread(()->Toast.makeText(a,"Mise à jour indisponible. Votre version est conservée.",Toast.LENGTH_LONG).show());}
    }).start();
   }).show();
 }
 static void install(Context c,File apk)throws Exception{
  PackageInstaller pi=c.getPackageManager().getPackageInstaller();
  PackageInstaller.SessionParams params=new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
  params.setAppPackageName(c.getPackageName());params.setSize(apk.length());
  int id=pi.createSession(params);
  try(PackageInstaller.Session session=pi.openSession(id)){
   try(InputStream in=new FileInputStream(apk);OutputStream out=session.openWrite("base.apk",0,apk.length())){
    transfer(in,out,350*1024*1024);session.fsync(out);
   }
   Intent callback=new Intent(c,InstallResult.class).setAction(RETURN);
   int flags=PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0);
   session.commit(PendingIntent.getBroadcast(c,id,callback,flags).getIntentSender());
  }catch(Exception e){pi.abandonSession(id);throw e;}
 }
 public static class InstallResult extends BroadcastReceiver{
  @Override public void onReceive(Context c,Intent intent){
   if(!RETURN.equals(intent.getAction()))return;
   int status=intent.getIntExtra(PackageInstaller.EXTRA_STATUS,-1);
   if(status==PackageInstaller.STATUS_PENDING_USER_ACTION){
    Intent confirm=intent.getParcelableExtra(Intent.EXTRA_INTENT);
    if(confirm!=null)c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
   }
  }
 }
}
