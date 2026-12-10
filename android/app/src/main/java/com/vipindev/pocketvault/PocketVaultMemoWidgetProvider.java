package com.vipindev.pocketvault;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.util.Date;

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
        Context appCtx = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(appCtx);
        ComponentName component = new ComponentName(appCtx, PocketVaultMemoWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int appWidgetId : ids) {
                updateAppWidget(appCtx, manager, appWidgetId);
            }
        }
        PocketVaultWidgetUtils.broadcastWidgetUpdate(appCtx, PocketVaultMemoWidgetProvider.class);
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(context);
        String deviceToday = PocketVaultWidgetUtils.todayDateKey();
        String defaultDate = PocketVaultWidgetUtils.formatDateLabel(new Date());

        String pinMode = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_PIN_MODE, "auto");
        String todayKey = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TODAY_KEY, "");
        String tomorrowKey = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TOMORROW_KEY, "");

        String memoText;
        String dateLabel;

        if ("explicit".equals(pinMode)) {
            memoText = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TEXT, DEFAULT_MEMO_TEXT);
            dateLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_DATE, defaultDate);
        } else if (deviceToday.equals(tomorrowKey) && prefs.contains(HomeWidgetBridgePlugin.KEY_MEMO_TOMORROW_TEXT)) {
            // Midnight rollover: automatically display pre-planned Next Day list
            memoText = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TOMORROW_TEXT, "");
            dateLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TOMORROW_LABEL, defaultDate);
        } else if (deviceToday.equals(todayKey) && prefs.contains(HomeWidgetBridgePlugin.KEY_MEMO_TODAY_TEXT)) {
            memoText = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TODAY_TEXT, "");
            dateLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TODAY_LABEL, defaultDate);
        } else {
            memoText = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_TEXT, DEFAULT_MEMO_TEXT);
            dateLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_MEMO_DATE, defaultDate);
        }

        if (memoText == null || memoText.trim().isEmpty()) {
            memoText = "Tap to plan your items in PocketVault";
        }
        if (dateLabel == null || dateLabel.trim().isEmpty()) {
            dateLabel = defaultDate;
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pocketvault_memo);
        views.setTextViewText(R.id.widget_memo_lines, PocketVaultWidgetUtils.formatCheckableLines(memoText));
        views.setTextViewText(R.id.widget_memo_date, dateLabel);

        views.setOnClickPendingIntent(
            R.id.widget_memo_root,
            PocketVaultWidgetUtils.createOpenWidgetIntent(context, 1000 + appWidgetId, "daily-memo")
        );
        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
