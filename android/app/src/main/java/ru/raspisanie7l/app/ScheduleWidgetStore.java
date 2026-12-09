package ru.raspisanie7l.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

final class ScheduleWidgetStore {

    private static final String PREFS = "schedule_widgets";
    private static final String KEY = "snapshot";

    private ScheduleWidgetStore() {}

    static void save(Context context, String json) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY, json).apply();
    }

    static String load(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return prefs.getString(KEY, null);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);

        ComponentName next = new ComponentName(context, NextLessonWidgetProvider.class);
        int[] nextIds = manager.getAppWidgetIds(next);
        if (nextIds.length > 0) NextLessonWidgetProvider.updateWidgets(context, manager, nextIds);

        ComponentName today = new ComponentName(context, TodayWidgetProvider.class);
        int[] todayIds = manager.getAppWidgetIds(today);
        if (todayIds.length > 0) TodayWidgetProvider.updateWidgets(context, manager, todayIds);
    }
}
