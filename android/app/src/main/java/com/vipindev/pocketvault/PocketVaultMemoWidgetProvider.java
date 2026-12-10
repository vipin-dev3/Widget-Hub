package com.vipindev.pocketvault;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class PocketVaultMemoWidgetProvider extends AppWidgetProvider {

    private static final String DEFAULT_MEMO_TEXT =
        "Current Affairs - Technology\n" +
        "Photo - laptop lamp light\n" +
        "Build my money app fully offline.\n" +
        "Health advice\n" +
        "Ai cert\n" +
        "Github profile\n" +
        "Reading\n" +
        "RD account\n" +
        "To do list - daily tracker.\n" +
        "Llm sql";

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, PocketVaultMemoWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int appWidgetId : ids) {
                updateAppWidget(context, manager, appWidgetId);
            }
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(
            HomeWidgetBridgePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );

        String memoText = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TEXT, DEFAULT_MEMO_TEXT);
        if (memoText == null || memoText.trim().isEmpty()) {
            memoText = "Tap to add lines in PocketVault";
        }

        String defaultDate = new SimpleDateFormat("MMM d, yyyy", Locale.US).format(new Date());
        String dateLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_DATE, defaultDate);
        if (dateLabel == null || dateLabel.trim().isEmpty()) {
            dateLabel = defaultDate;
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pocketvault_memo);
        views.setTextViewText(R.id.widget_memo_lines, memoText);
        views.setTextViewText(R.id.widget_memo_date, dateLabel);

        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setAction("com.vipindev.pocketvault.OPEN_WIDGET");
        launchIntent.putExtra("widgetId", "daily-memo");
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            appWidgetId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        views.setOnClickPendingIntent(R.id.widget_memo_root, pendingIntent);
        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
