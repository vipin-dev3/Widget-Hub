package com.vipindev.pocketvault;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class PocketVaultCounterWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_INCREMENT = "com.vipindev.pocketvault.ACTION_INCREMENT_COUNTER";

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, PocketVaultCounterWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int appWidgetId : ids) {
                updateAppWidget(context, manager, appWidgetId);
            }
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(context);
        String deviceToday = PocketVaultWidgetUtils.todayDateKey();
        String savedDate = prefs.getString(HomeWidgetBridgePlugin.KEY_COUNTER_DATE, deviceToday);

        String label = prefs.getString(HomeWidgetBridgePlugin.KEY_COUNTER_LABEL, "Hydration");
        int current = deviceToday.equals(savedDate)
            ? prefs.getInt(HomeWidgetBridgePlugin.KEY_COUNTER_CURRENT, 3)
            : 0;
        int target = Math.max(1, prefs.getInt(HomeWidgetBridgePlugin.KEY_COUNTER_TARGET, 8));
        String unit = prefs.getString(HomeWidgetBridgePlugin.KEY_COUNTER_UNIT, "cups");

        String targetLine = "/ " + target + (unit != null && !unit.trim().isEmpty() ? " " + unit : "");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pocketvault_counter);
        views.setTextViewText(R.id.widget_counter_label, label != null ? label.toUpperCase() : "COUNTER");
        views.setTextViewText(R.id.widget_counter_value, String.valueOf(current));
        views.setTextViewText(R.id.widget_counter_target, targetLine);

        views.setOnClickPendingIntent(
            R.id.widget_counter_root,
            PocketVaultWidgetUtils.createOpenWidgetIntent(context, 4000 + appWidgetId, "habit-counter")
        );

        Intent incIntent = new Intent(context, PocketVaultCounterWidgetProvider.class);
        incIntent.setAction(ACTION_INCREMENT);
        PendingIntent incPending = PendingIntent.getBroadcast(
            context,
            5000 + appWidgetId,
            incIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_counter_plus_btn, incPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_INCREMENT.equals(intent.getAction())) {
            SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(context);
            String deviceToday = PocketVaultWidgetUtils.todayDateKey();
            String savedDate = prefs.getString(HomeWidgetBridgePlugin.KEY_COUNTER_DATE, "");
            int current = deviceToday.equals(savedDate)
                ? prefs.getInt(HomeWidgetBridgePlugin.KEY_COUNTER_CURRENT, 0)
                : 0;

            prefs.edit()
                .putInt(HomeWidgetBridgePlugin.KEY_COUNTER_CURRENT, current + 1)
                .putString(HomeWidgetBridgePlugin.KEY_COUNTER_DATE, deviceToday)
                .putLong(HomeWidgetBridgePlugin.KEY_COUNTER_UPDATED_AT, System.currentTimeMillis())
                .apply();

            refreshAllWidgets(context);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
