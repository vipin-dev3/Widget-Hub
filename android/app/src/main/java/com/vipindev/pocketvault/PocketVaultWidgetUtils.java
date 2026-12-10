package com.vipindev.pocketvault;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.text.style.StrikethroughSpan;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class PocketVaultWidgetUtils {

    public static final String PREFS_NAME = "PocketVaultWidgetPrefs";

    private PocketVaultWidgetUtils() {}

    public static SharedPreferences getPrefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static String todayDateKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static String formatDateLabel(Date date) {
        return new SimpleDateFormat("MMM d, yyyy", Locale.US).format(date);
    }

    /**
     * Styles lines beginning with "✓ " with muted slate color and strikethrough
     * so completed items are visually unmistakable on Android Home Screen widgets.
     */
    public static CharSequence formatCheckableLines(String rawText) {
        if (rawText == null || rawText.isEmpty()) {
            return "";
        }
        SpannableStringBuilder builder = new SpannableStringBuilder();
        String[] lines = rawText.split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            int start = builder.length();
            builder.append(line);
            int end = builder.length();

            if (line.startsWith("✓ ") && end > start + 2) {
                builder.setSpan(
                    new ForegroundColorSpan(Color.parseColor("#6B7280")),
                    start,
                    end,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                );
                builder.setSpan(
                    new StrikethroughSpan(),
                    start + 2,
                    end,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                );
            }

            if (i < lines.length - 1) {
                builder.append('\n');
            }
        }
        return builder;
    }

    public static PendingIntent createOpenWidgetIntent(Context context, int requestCode, String widgetId) {
        Context appCtx = context.getApplicationContext();
        Intent launchIntent = new Intent(appCtx, MainActivity.class);
        launchIntent.setAction("com.vipindev.pocketvault.OPEN_WIDGET_" + widgetId);
        launchIntent.putExtra("widgetId", widgetId);
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        return PendingIntent.getActivity(
            appCtx,
            requestCode,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    public static void broadcastWidgetUpdate(Context context, Class<?> providerClass) {
        Context appCtx = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(appCtx);
        ComponentName component = new ComponentName(appCtx, providerClass);
        int[] ids = manager.getAppWidgetIds(component);
        if (ids != null && ids.length > 0) {
            Intent updateIntent = new Intent(appCtx, providerClass);
            updateIntent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            appCtx.sendBroadcast(updateIntent);
        }
    }
}
