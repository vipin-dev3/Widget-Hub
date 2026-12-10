package com.vipindev.pocketvault;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class PocketVaultQuoteWidgetProvider extends AppWidgetProvider {

    public static void refreshAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, PocketVaultQuoteWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            for (int appWidgetId : ids) {
                updateAppWidget(context, manager, appWidgetId);
            }
        }
    }

    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(context);
        String quote = prefs.getString(HomeWidgetBridgePlugin.KEY_QUOTE_TEXT, "Nothing but Creativity");
        String author = prefs.getString(HomeWidgetBridgePlugin.KEY_QUOTE_AUTHOR, "Daily Mantra");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pocketvault_quote);
        views.setTextViewText(R.id.widget_quote_text, quote);
        views.setTextViewText(
            R.id.widget_quote_author,
            author != null && !author.trim().isEmpty() ? author : "PocketVault"
        );

        views.setOnClickPendingIntent(
            R.id.widget_quote_root,
            PocketVaultWidgetUtils.createOpenWidgetIntent(context, 3000 + appWidgetId, "daily-quote")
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
