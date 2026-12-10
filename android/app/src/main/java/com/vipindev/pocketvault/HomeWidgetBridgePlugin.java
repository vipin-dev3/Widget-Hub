package com.vipindev.pocketvault;

import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidgetBridge")
public class HomeWidgetBridgePlugin extends Plugin {

    public static final String PREFS_NAME = PocketVaultWidgetUtils.PREFS_NAME;
    public static final String KEY_MEMO_TEXT = "memo_text";
    public static final String KEY_MEMO_DATE = "memo_date";
    public static final String KEY_PENDING_WIDGET = "pending_widget_id";

    public static final String KEY_TASKS_PENDING = "tasks_pending_count";
    public static final String KEY_TASKS_ALARM = "tasks_next_alarm";
    public static final String KEY_TASKS_TEXT = "tasks_top_text";

    public static final String KEY_QUOTE_TEXT = "quote_text";
    public static final String KEY_QUOTE_AUTHOR = "quote_author";

    public static final String KEY_COUNTER_ID = "counter_id";
    public static final String KEY_COUNTER_LABEL = "counter_label";
    public static final String KEY_COUNTER_CURRENT = "counter_current";
    public static final String KEY_COUNTER_TARGET = "counter_target";
    public static final String KEY_COUNTER_UNIT = "counter_unit";

    @PluginMethod
    public void updateMemoWidget(PluginCall call) {
        String text = call.getString("text", "");
        String dateLabel = call.getString("dateLabel", "");

        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        prefs.edit()
            .putString(KEY_MEMO_TEXT, text)
            .putString(KEY_MEMO_DATE, dateLabel)
            .apply();

        PocketVaultMemoWidgetProvider.refreshAllWidgets(getContext());

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void updateTasksWidget(PluginCall call) {
        Integer pendingCount = call.getInt("pendingCount", 0);
        String nextAlarmLabel = call.getString("nextAlarmLabel", "No alarm");
        String tasksText = call.getString("tasksText", "");

        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        prefs.edit()
            .putInt(KEY_TASKS_PENDING, pendingCount != null ? pendingCount : 0)
            .putString(KEY_TASKS_ALARM, nextAlarmLabel)
            .putString(KEY_TASKS_TEXT, tasksText)
            .apply();

        PocketVaultWidgetUtils.broadcastWidgetUpdate(getContext(), PocketVaultTasksWidgetProvider.class);

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void updateQuoteWidget(PluginCall call) {
        String quote = call.getString("quote", "Nothing but Creativity");
        String author = call.getString("author", "Daily Mantra");

        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        prefs.edit()
            .putString(KEY_QUOTE_TEXT, quote)
            .putString(KEY_QUOTE_AUTHOR, author)
            .apply();

        PocketVaultWidgetUtils.broadcastWidgetUpdate(getContext(), PocketVaultQuoteWidgetProvider.class);

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void updateCounterWidget(PluginCall call) {
        String counterId = call.getString("counterId", "c-water");
        String label = call.getString("label", "Hydration");
        Integer current = call.getInt("current", 0);
        Integer target = call.getInt("target", 8);
        String unit = call.getString("unit", "");

        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        prefs.edit()
            .putString(KEY_COUNTER_ID, counterId)
            .putString(KEY_COUNTER_LABEL, label)
            .putInt(KEY_COUNTER_CURRENT, current != null ? current : 0)
            .putInt(KEY_COUNTER_TARGET, target != null ? Math.max(1, target) : 1)
            .putString(KEY_COUNTER_UNIT, unit)
            .apply();

        PocketVaultWidgetUtils.broadcastWidgetUpdate(getContext(), PocketVaultCounterWidgetProvider.class);

        JSObject result = new JSObject();
        result.put("updated", true);
        call.resolve(result);
    }

    @PluginMethod
    public void getCounterState(PluginCall call) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        JSObject result = new JSObject();
        result.put("counterId", prefs.getString(KEY_COUNTER_ID, null));
        result.put("current", prefs.getInt(KEY_COUNTER_CURRENT, 0));
        call.resolve(result);
    }

    @PluginMethod
    public void consumePendingWidgetRoute(PluginCall call) {
        SharedPreferences prefs = PocketVaultWidgetUtils.getPrefs(getContext());
        String widgetId = prefs.getString(KEY_PENDING_WIDGET, null);
        if (widgetId != null) {
            prefs.edit().remove(KEY_PENDING_WIDGET).apply();
        }
        JSObject result = new JSObject();
        result.put("widgetId", widgetId);
        call.resolve(result);
    }
}
