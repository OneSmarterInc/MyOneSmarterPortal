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
            case "christmas": bg=R.drawable.widget_pine; art=R.drawable.brand_christmas; title="Christmas"; break;
            case "halloween": bg=R.drawable.widget_ember; art=R.drawable.brand_halloween; title="Halloween"; break;
            case "diwali": bg=R.drawable.widget_gold; art=R.drawable.brand_diwali; title="Diwali"; break;
            case "holi": bg=R.drawable.widget_plum; art=R.drawable.brand_holi; title="Holi"; break;
            case "new-year": bg=R.drawable.widget_blue; art=R.drawable.brand_new_year; title="New Year"; break;
            case "independence": bg=R.drawable.widget_pine; art=R.drawable.brand_independence; title="Independence Day"; break;
            case "republic": bg=R.drawable.widget_blue; art=R.drawable.brand_republic; title="Republic Day"; break;
            case "onam": bg=R.drawable.widget_gold; art=R.drawable.brand_onam; title="Onam"; break;
            case "navratri": bg=R.drawable.widget_plum; art=R.drawable.brand_navratri; title="Navratri"; break;
            case "birthday": bg=R.drawable.widget_plum; art=R.drawable.brand_birthday; title="Birthday"; break;
            case "achievement": bg=R.drawable.widget_gold; art=R.drawable.brand_achievement; title="Achievement"; break;
            case "anniversary": bg=R.drawable.widget_blue; art=R.drawable.brand_anniversary; title="Anniversary"; break;
            case "welcome": bg=R.drawable.widget_teal; art=R.drawable.brand_welcome; title="Welcome"; break;
            case "gratitude": bg=R.drawable.widget_plum; art=R.drawable.brand_gratitude; title="Appreciation"; break;
            case "general": bg=R.drawable.widget_teal; art=R.drawable.brand_general; title="Celebration"; break;
        }
        view.setImageViewResource(R.id.widget_art,art);
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
    }
}
