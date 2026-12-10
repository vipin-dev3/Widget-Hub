package com.vipindev.pocketvault;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidgetBridge")
public class HomeWidgetBridgePlugin extends Plugin {

    public static final String PREFS_NAME = "PocketVaultWidgetPrefs";
    public static final String KEY_MEMO_TEXT = "memo_text";
    public static final String KEY_MEMO_DATE = "memo_date";
    public static final String KEY_PENDING_WIDGET = "pending_widget_id";

    @PluginMethod
    public void updateMemoWidget(PluginCall call) {
        String text = call.getString("text", "");
        String dateLabel = call.getString("dateLabel", "");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_MEMO_TEXT, text)
            .putString(KEY_MEMO_DATE, dateLabel)
            .apply();

        PocketVaultMemoWidgetProvider.refreshAllWidgets(context);

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void consumePendingWidgetRoute(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String widgetId = prefs.getString(KEY_PENDING_WIDGET, null);
        if (widgetId != null) {
            prefs.edit().remove(KEY_PENDING_WIDGET).apply();
        }
        JSObject result = new JSObject();
        result.put("widgetId", widgetId);
        call.resolve(result);
    }
}
