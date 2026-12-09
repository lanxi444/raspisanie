package ru.raspisanie7l.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

public class TodayWidgetProvider extends AppWidgetProvider {

    private static final int MAX_ROWS = 6;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        updateWidgets(context, appWidgetManager, appWidgetIds);
    }

    public static void updateWidgets(Context context, AppWidgetManager manager, int[] ids) {
        String raw = ScheduleWidgetStore.load(context);
        RemoteViews views = build(context, raw);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static RemoteViews build(Context context, String raw) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_today);
        views.setOnClickPendingIntent(R.id.widget_root, WidgetUtils.openApp(context));
        views.removeAllViews(R.id.widget_rows);

        Calendar now = Calendar.getInstance();
        int dayIndex = WidgetUtils.dayIndex(now);
        if (raw == null) {
            views.setTextViewText(R.id.widget_day, "Расписание 7 Л");
            addRow(context, views, "", "Откройте приложение", "");
            return views;
        }

        if (dayIndex < 0) {
            views.setTextViewText(R.id.widget_day, "Сегодня · выходной");
            addRow(context, views, "", "Уроков нет", "");
            return views;
        }

        views.setTextViewText(R.id.widget_day, "Сегодня · " + WidgetUtils.DAYS[dayIndex]);

        try {
            JSONObject root = new JSONObject(raw);
            JSONArray lessons = WidgetUtils.todayLessons(root);
            if (lessons == null || lessons.length() == 0) {
                addRow(context, views, "", "Уроков нет", "");
                return views;
            }

            int shown = Math.min(lessons.length(), MAX_ROWS);
            for (int i = 0; i < shown; i++) {
                JSONObject lesson = lessons.optJSONObject(i);
                if (lesson == null) continue;
                String subject = lesson.optString("subject");
                String note = lesson.optString("note");
                if (!note.isEmpty()) subject += " · " + note;
                addRow(
                    context,
                    views,
                    lesson.optString("start"),
                    subject,
                    WidgetUtils.room(lesson.optString("room"))
                );
            }
            if (lessons.length() > MAX_ROWS) {
                addRow(context, views, "", "+ ещё " + (lessons.length() - MAX_ROWS), "");
            }
        } catch (Exception e) {
            views.setTextViewText(R.id.widget_day, "Сегодня");
            addRow(context, views, "", "Нет данных", "");
        }
        return views;
    }

    private static void addRow(Context context, RemoteViews views, String time, String subject, String room) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_lesson_row);
        row.setTextViewText(R.id.row_time, time);
        row.setTextViewText(R.id.row_subject, subject);
        row.setTextViewText(R.id.row_room, room);
        views.addView(R.id.widget_rows, row);
    }
}
