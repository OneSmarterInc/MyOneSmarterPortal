package com.onesmarter.myportal;

import android.content.Context;
import android.widget.RemoteViews;
import org.json.JSONObject;

final class WidgetTheme {
    static void apply(Context context, RemoteViews view, String schedule, String today) {
        String theme = "";
        try { theme = new JSONObject(schedule).optString(today, ""); }
        catch (org.json.JSONException ignored) { }
        int bg = R.drawable.widget_bg;
        String title = context.getString(R.string.app_name);
        switch (theme) {
            case "christmas": bg=R.drawable.widget_pine; title="🎄 Christmas"; break;
            case "halloween": bg=R.drawable.widget_ember; title="🎃 Halloween"; break;
            case "diwali": bg=R.drawable.widget_gold; title="🪔 Diwali"; break;
            case "holi": bg=R.drawable.widget_plum; title="🎨 Holi"; break;
            case "new-year": bg=R.drawable.widget_blue; title="🎆 New Year"; break;
            case "independence": bg=R.drawable.widget_pine; title="🇮🇳 Independence Day"; break;
            case "republic": bg=R.drawable.widget_blue; title="🇮🇳 Republic Day"; break;
            case "onam": bg=R.drawable.widget_gold; title="🌼 Onam"; break;
            case "navratri": bg=R.drawable.widget_plum; title="💃 Navratri"; break;
            case "birthday": bg=R.drawable.widget_plum; title="🎂 Birthday"; break;
            case "achievement": bg=R.drawable.widget_gold; title="🏆 Achievement"; break;
            case "anniversary": bg=R.drawable.widget_blue; title="🏅 Anniversary"; break;
            case "welcome": bg=R.drawable.widget_teal; title="👋 Welcome"; break;
            case "gratitude": bg=R.drawable.widget_plum; title="💐 Appreciation"; break;
            case "general": bg=R.drawable.widget_teal; title="🎉 Celebration"; break;
        }
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
    }
}
