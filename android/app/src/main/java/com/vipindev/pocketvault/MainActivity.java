package com.vipindev.pocketvault;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HomeWidgetBridgePlugin.class);
        storePendingWidgetFromIntent(getIntent());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        storePendingWidgetFromIntent(intent);
        if (getBridge() != null && intent != null && intent.hasExtra("widgetId")) {
            String widgetId = intent.getStringExtra("widgetId");
            if (widgetId != null && !widgetId.isEmpty()) {
                getBridge().triggerWindowJSEvent(
                    "pocketvaultOpenWidget",
                    "{\"widgetId\":\"" + widgetId + "\"}"
                );
            }
        }
    }

    private void storePendingWidgetFromIntent(Intent intent) {
        if (intent == null || !intent.hasExtra("widgetId")) return;
        String widgetId = intent.getStringExtra("widgetId");
        if (widgetId == null || widgetId.trim().isEmpty()) return;

        SharedPreferences prefs = getSharedPreferences(
            HomeWidgetBridgePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        prefs.edit().putString(HomeWidgetBridgePlugin.KEY_PENDING_WIDGET, widgetId).apply();
    }
}
