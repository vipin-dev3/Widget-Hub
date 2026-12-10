package com.vipindev.pocketvault;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class PocketVaultTasksWidgetProvider extends AppWidgetProvider {

    public static void refreshAllWidgets(Context context) {
        Context appCtx = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(appCtx);
        ComponentName component = new ComponentName(appCtx, PocketVaultTasksWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int appWidgetId : ids) {
                updateAppWidget(appCtx, manager, appWidgetId);
            }
        }
        PocketVaultWidgetUtils.broadcastWidgetUpdate(appCtx, PocketVaultTasksWidgetProvider.class);
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(context);
        int pendingCount = prefs.getInt(HomeWidgetBridgePlugin.KEY_TASKS_PENDING, 1);
        String alarmLabel = prefs.getString(HomeWidgetBridgePlugin.KEY_TASKS_ALARM, "No alarm");
        String tasksText = prefs.getString(
            HomeWidgetBridgePlugin.KEY_TASKS_TEXT,
            "• Review offline sprint checklist"
        );

        if (tasksText == null || tasksText.trim().isEmpty()) {
            tasksText = "All tasks completed";
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pocketvault_tasks);
        views.setTextViewText(R.id.widget_tasks_count, pendingCount + " PENDING");
        views.setTextViewText(R.id.widget_tasks_alarm, alarmLabel);
        views.setTextViewText(R.id.widget_tasks_list, PocketVaultWidgetUtils.formatCheckableLines(tasksText));

        views.setOnClickPendingIntent(
            R.id.widget_tasks_root,
            PocketVaultWidgetUtils.createOpenWidgetIntent(context, 2000 + appWidgetId, "todo-alarm")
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
