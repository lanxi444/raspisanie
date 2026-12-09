package ru.raspisanie7l.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ScheduleWidget")
public class ScheduleWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("Нет данных расписания");
            return;
        }
        ScheduleWidgetStore.save(getContext(), snapshot);
        ScheduleWidgetStore.updateAll(getContext());
        call.resolve();
    }
}
