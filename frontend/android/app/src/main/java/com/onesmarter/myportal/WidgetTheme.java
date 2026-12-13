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
        int art = R.drawable.portal_logo;
        switch (theme) {
            case "christmas": bg=R.drawable.widget_pine; art=R.drawable.art_christmas; title="Christmas"; break;
            case "halloween": bg=R.drawable.widget_ember; art=R.drawable.art_halloween; title="Halloween"; break;
            case "diwali": bg=R.drawable.widget_gold; art=R.drawable.art_diwali; title="Diwali"; break;
            case "holi": bg=R.drawable.widget_plum; art=R.drawable.art_holi; title="Holi"; break;
            case "new-year": bg=R.drawable.widget_blue; art=R.drawable.art_new_year; title="New Year"; break;
            case "independence": bg=R.drawable.widget_pine; art=R.drawable.art_independence; title="Independence Day"; break;
            case "republic": bg=R.drawable.widget_blue; art=R.drawable.art_republic; title="Republic Day"; break;
            case "onam": bg=R.drawable.widget_gold; art=R.drawable.art_onam; title="Onam"; break;
            case "navratri": bg=R.drawable.widget_plum; art=R.drawable.art_navratri; title="Navratri"; break;
            case "birthday": bg=R.drawable.widget_plum; art=R.drawable.art_birthday; title="Birthday"; break;
            case "achievement": bg=R.drawable.widget_gold; art=R.drawable.art_achievement; title="Achievement"; break;
            case "anniversary": bg=R.drawable.widget_blue; art=R.drawable.art_anniversary; title="Anniversary"; break;
            case "welcome": bg=R.drawable.widget_teal; art=R.drawable.art_welcome; title="Welcome"; break;
            case "gratitude": bg=R.drawable.widget_plum; art=R.drawable.art_gratitude; title="Appreciation"; break;
            case "general": bg=R.drawable.widget_teal; art=R.drawable.art_general; title="Celebration"; break;
        }
        view.setImageViewResource(R.id.widget_art,art);
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
    }
}
