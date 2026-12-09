package ru.raspisanie7l.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

final class WidgetUtils {

    static final String[] DAYS = {
        "Понедельник", "Вторник", "Среда", "Четверг", "Пятница"
    };

    private WidgetUtils() {}

    static int dayIndex(Calendar calendar) {
        int day = calendar.get(Calendar.DAY_OF_WEEK);
        if (day == Calendar.SATURDAY || day == Calendar.SUNDAY) return -1;
        return day - Calendar.MONDAY;
    }

    static int minutes(String value) {
        if (value == null) return 0;
        String[] parts = value.split(":");
        if (parts.length != 2) return 0;
        try {
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    static JSONArray todayLessons(JSONObject root) {
        if (root == null) return null;
        int index = dayIndex(Calendar.getInstance());
        if (index < 0) return null;
        JSONArray days = root.optJSONArray("days");
        if (days == null || index >= days.length()) return new JSONArray();
        JSONObject day = days.optJSONObject(index);
        return day == null ? new JSONArray() : day.optJSONArray("lessons");
    }

    static String room(String room) {
        if (room == null || room.isEmpty()) return "";
        if (Character.isDigit(room.charAt(0))) return "каб. " + room;
        return room;
    }

    static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
