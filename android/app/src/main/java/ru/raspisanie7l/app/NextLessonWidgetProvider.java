package ru.raspisanie7l.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

public class NextLessonWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH = "ru.raspisanie7l.app.NEXT_WIDGET_REFRESH";
    private static final int ALARM_REQUEST = 7311;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName component = new ComponentName(context, NextLessonWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(component);
            if (ids.length > 0) updateWidgets(context, manager, ids);
        }
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager != null) {
            manager.cancel(refreshIntent(context));
        }
    }

    public static void updateWidgets(Context context, AppWidgetManager manager, int[] ids) {
        String raw = ScheduleWidgetStore.load(context);
        RemoteViews views = build(context, raw);
        for (int id : ids) manager.updateAppWidget(id, views);
        if (ids.length > 0) scheduleNextRefresh(context, raw);
    }

    private static PendingIntent refreshIntent(Context context) {
        Intent intent = new Intent(context, NextLessonWidgetProvider.class);
        intent.setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void scheduleNextRefresh(Context context, String raw) {
        long now = System.currentTimeMillis();
        long trigger = now + 30 * 60 * 1000L;

        try {
            JSONObject root = new JSONObject(raw == null ? "{}" : raw);
            JSONArray lessons = WidgetUtils.todayLessons(root);
            if (lessons != null) {
                Calendar calendar = Calendar.getInstance();
                for (int i = 0; i < lessons.length(); i++) {
                    JSONObject lesson = lessons.optJSONObject(i);
                    if (lesson == null) continue;
                    int start = WidgetUtils.minutes(lesson.optString("start"));
                    int end = WidgetUtils.minutes(lesson.optString("end"));
                    long startAt = at(calendar, start);
                    long endAt = at(calendar, end);
                    if (startAt > now + 30000L && startAt < trigger) trigger = startAt;
                    if (endAt > now + 30000L && endAt < trigger) trigger = endAt;
                }
            }
        } catch (Exception ignored) {}

        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && manager.canScheduleExactAlarms()) {
                manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, refreshIntent(context));
            } else {
                manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, refreshIntent(context));
            }
        } catch (SecurityException e) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, refreshIntent(context));
        }
    }

    private static long at(Calendar base, int minutes) {
        Calendar calendar = (Calendar) base.clone();
        calendar.set(Calendar.HOUR_OF_DAY, minutes / 60);
        calendar.set(Calendar.MINUTE, minutes % 60);
        calendar.set(Calendar.SECOND, 10);
        calendar.set(Calendar.MILLISECOND, 0);
        return calendar.getTimeInMillis();
    }

    private static RemoteViews build(Context context, String raw) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_next_lesson);
        views.setOnClickPendingIntent(R.id.widget_root, WidgetUtils.openApp(context));
        views.setTextViewText(R.id.widget_label, "РАСПИСАНИЕ · 7 Л");

        if (raw == null) {
            views.setTextViewText(R.id.widget_title, "Откройте приложение");
            views.setTextViewText(R.id.widget_subject, "Расписание 7 Л");
            views.setTextViewText(R.id.widget_time, "");
            views.setTextViewText(R.id.widget_countdown, "");
            views.setTextViewText(R.id.widget_details, "Виджет обновится после запуска");
            return views;
        }

        try {
            JSONObject root = new JSONObject(raw);
            Calendar nowCal = Calendar.getInstance();
            int dayIndex = WidgetUtils.dayIndex(nowCal);
            if (dayIndex < 0) {
                views.setTextViewText(R.id.widget_title, "Выходной");
                views.setTextViewText(R.id.widget_subject, "Сегодня уроков нет");
                views.setTextViewText(R.id.widget_time, "");
                views.setTextViewText(R.id.widget_countdown, "");
                views.setTextViewText(R.id.widget_details, "Хороших выходных");
                return views;
            }

            JSONArray lessons = WidgetUtils.todayLessons(root);
            if (lessons == null || lessons.length() == 0) {
                views.setTextViewText(R.id.widget_title, "На сегодня всё");
                views.setTextViewText(R.id.widget_subject, "Уроков нет");
                views.setTextViewText(R.id.widget_time, "");
                views.setTextViewText(R.id.widget_countdown, "");
                views.setTextViewText(R.id.widget_details, "");
                return views;
            }

            int now = nowCal.get(Calendar.HOUR_OF_DAY) * 60 + nowCal.get(Calendar.MINUTE);
            JSONObject current = null;
            JSONObject next = null;

            for (int i = 0; i < lessons.length(); i++) {
                JSONObject lesson = lessons.optJSONObject(i);
                if (lesson == null) continue;
                int start = WidgetUtils.minutes(lesson.optString("start"));
                int end = WidgetUtils.minutes(lesson.optString("end"));
                if (now >= start && now < end) {
                    current = lesson;
                    break;
                }
                if (start > now && next == null) next = lesson;
            }

            JSONObject target = current != null ? current : next;
            if (target == null) {
                views.setTextViewText(R.id.widget_title, "На сегодня всё");
                views.setTextViewText(R.id.widget_subject, "Уроков больше нет");
                views.setTextViewText(R.id.widget_time, "");
                views.setTextViewText(R.id.widget_countdown, "");
                views.setTextViewText(R.id.widget_details, "");
                return views;
            }

            int start = WidgetUtils.minutes(target.optString("start"));
            int end = WidgetUtils.minutes(target.optString("end"));
            String subject = target.optString("subject");
            String note = target.optString("note");
            String room = WidgetUtils.room(target.optString("room"));
            String teacher = target.optString("teacher");

            StringBuilder details = new StringBuilder();
            if (!room.isEmpty()) details.append(room);
            if (!teacher.isEmpty()) {
                if (details.length() > 0) details.append(" · ");
                details.append(teacher);
            }
            if (!note.isEmpty()) {
                if (details.length() > 0) details.append(" · ");
                details.append(note);
            }

            views.setTextViewText(R.id.widget_title, current != null ? "Сейчас идёт" : "Следующий урок");
            views.setTextViewText(R.id.widget_subject, subject);
            views.setTextViewText(R.id.widget_time, target.optString("start") + "–" + target.optString("end"));
            views.setTextViewText(R.id.widget_details, details.toString());

            if (current != null) {
                views.setTextViewText(R.id.widget_countdown, "До конца " + remaining(Math.max(0, end - now)));
            } else {
                views.setTextViewText(R.id.widget_countdown, "Через " + remaining(Math.max(0, start - now)));
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_title, "Следующий урок");
            views.setTextViewText(R.id.widget_subject, "Нет данных");
            views.setTextViewText(R.id.widget_time, "");
            views.setTextViewText(R.id.widget_countdown, "");
            views.setTextViewText(R.id.widget_details, "Откройте приложение");
        }
        return views;
    }

    private static String remaining(int minutes) {
        if (minutes < 60) return minutes + " мин";
        int hours = minutes / 60;
        int rest = minutes % 60;
        return hours + " ч" + (rest > 0 ? " " + rest + " мин" : "");
    }
}
