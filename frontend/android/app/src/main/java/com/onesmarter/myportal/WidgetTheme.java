package com.onesmarter.myportal;

import android.content.Context;
import android.widget.RemoteViews;


final class WidgetTheme {
    static void apply(Context context, RemoteViews view, String theme) {
        int bg = R.drawable.widget_bg;
        String title = context.getString(R.string.app_name);
        int art = R.drawable.portal_logo;
        switch (theme) {
            case "christmas": bg=R.drawable.widget_pine; art=R.drawable.brand_christmas; break;
            case "halloween": bg=R.drawable.widget_ember; art=R.drawable.brand_halloween; break;
            case "diwali": bg=R.drawable.widget_gold; art=R.drawable.brand_diwali; break;
            case "holi": bg=R.drawable.widget_plum; art=R.drawable.brand_holi; break;
            case "new-year": bg=R.drawable.widget_blue; art=R.drawable.brand_new_year; break;
            case "independence": bg=R.drawable.widget_pine; art=R.drawable.brand_independence; break;
            case "republic": bg=R.drawable.widget_blue; art=R.drawable.brand_republic; break;
            case "onam": bg=R.drawable.widget_gold; art=R.drawable.brand_onam; break;
            case "navratri": bg=R.drawable.widget_plum; art=R.drawable.brand_navratri; break;
            case "birthday": bg=R.drawable.widget_plum; art=R.drawable.brand_birthday; break;
            case "achievement": bg=R.drawable.widget_gold; art=R.drawable.brand_achievement; break;
            case "anniversary": bg=R.drawable.widget_blue; art=R.drawable.brand_anniversary; break;
            case "welcome": bg=R.drawable.widget_teal; art=R.drawable.brand_welcome; break;
            case "gratitude": bg=R.drawable.widget_plum; art=R.drawable.brand_gratitude; break;
            case "general": bg=R.drawable.widget_teal; art=R.drawable.brand_general; break;
        }
        view.setImageViewResource(R.id.widget_art,art);
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
    }
}
