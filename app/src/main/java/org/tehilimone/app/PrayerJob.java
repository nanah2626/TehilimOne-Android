package org.tehilimone.app;
import android.app.*;
import android.app.job.*;
import android.content.*;
import java.net.*;
import java.util.Scanner;
import org.json.*;

public final class PrayerJob extends JobService {
 static final int JOB=150;
 static final String CHANNEL="refua";
 static void schedule(Context c){
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Lectures collectives",NotificationManager.IMPORTANCE_DEFAULT));
  JobScheduler js=c.getSystemService(JobScheduler.class);
  if(js.getPendingJob(JOB)==null)js.schedule(new JobInfo.Builder(JOB,new ComponentName(c,PrayerJob.class))
    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(900000L).setPersisted(true).build());
 }
 private volatile Thread worker;
 @Override public boolean onStartJob(JobParameters params){
  worker=new Thread(()->{
   try{
    NotificationManager nm=getSystemService(NotificationManager.class);
    if(!nm.areNotificationsEnabled()||nm.getNotificationChannel(CHANNEL).getImportance()==0)return;
    HttpURLConnection h=(HttpURLConnection)new URL("https://tehilim-one.chalomraba.workers.dev/api/refua").openConnection();
    h.setInstanceFollowRedirects(false);h.setConnectTimeout(8000);h.setReadTimeout(8000);
    try(Scanner s=new Scanner(h.getInputStream(),"UTF-8")){
     JSONArray books=new JSONArray(s.useDelimiter("\\A").next());
     SharedPreferences pref=getSharedPreferences(CHANNEL,MODE_PRIVATE);
     long last=pref.getLong("seen",0),latest=last;
     for(int i=0;i<books.length();i++){
      JSONObject b=books.getJSONObject(i);
      if(b.getInt("done")<150)latest=Math.max(latest,b.getLong("created"));
     }
     if(latest<=last||Thread.currentThread().isInterrupted())return;
     Intent launch=new Intent(this,MainActivity.class).setAction("org.tehilimone.app.REFUA").addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
     PendingIntent tap=PendingIntent.getActivity(this,JOB,launch,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
     nm.notify(JOB,new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info)
       .setContentTitle("together יחד · רפואה שלמה").setContentText("Une lecture collective vous attend. Prenez un chapitre.")
       .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(tap).setAutoCancel(true).build());
     pref.edit().putLong("seen",latest).apply();
    }finally{h.disconnect();}
   }catch(Exception ignored){/* Retry on next periodic run. */}
   finally{if(!Thread.currentThread().isInterrupted())jobFinished(params,false);}
  });
  worker.start();return true;
 }
 @Override public boolean onStopJob(JobParameters params){if(worker!=null)worker.interrupt();return true;}
}
