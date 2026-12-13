package com.onesmarter.myportal;

import android.content.Context;
import android.widget.RemoteViews;


final class WidgetTheme {
    static void apply(Context context, RemoteViews view, String theme, int width) {
        int bg = R.drawable.widget_bg;
        String title = context.getString(R.string.app_name);
        int art = R.drawable.portal_logo;
        int button = R.drawable.widget_button;
        int left = 0, right = 0;
        switch (theme) {
            case "christmas": bg=R.drawable.widget_pine; art=R.drawable.brand_christmas;
                button=R.drawable.punch_christmas; left=R.drawable.trim_christmas_left; right=R.drawable.trim_christmas_right; break;
            case "halloween": bg=R.drawable.widget_ember; art=R.drawable.brand_halloween;
                button=R.drawable.punch_halloween; left=R.drawable.trim_halloween_left; right=R.drawable.trim_halloween_right; break;
            case "diwali": bg=R.drawable.widget_gold; art=R.drawable.brand_diwali;
                button=R.drawable.punch_diwali; left=R.drawable.trim_diwali_left; right=R.drawable.trim_diwali_right; break;
            case "holi": bg=R.drawable.widget_plum; art=R.drawable.brand_holi;
                button=R.drawable.punch_holi; left=R.drawable.trim_holi_left; right=R.drawable.trim_holi_right; break;
            case "new-year": bg=R.drawable.widget_blue; art=R.drawable.brand_new_year;
                button=R.drawable.punch_new_year; left=R.drawable.trim_new_year_left; right=R.drawable.trim_new_year_right; break;
            case "independence": bg=R.drawable.widget_pine; art=R.drawable.brand_independence;
                button=R.drawable.punch_independence; left=R.drawable.trim_independence_left; right=0; break;
            case "republic": bg=R.drawable.widget_blue; art=R.drawable.brand_republic;
                button=R.drawable.punch_republic; left=R.drawable.trim_republic_left; right=R.drawable.trim_republic_right; break;
            case "navratri": bg=R.drawable.widget_plum; art=R.drawable.brand_navratri;
                button=R.drawable.punch_navratri; left=R.drawable.trim_navratri_left; right=0; break;
            case "birthday": bg=R.drawable.widget_plum; art=R.drawable.brand_birthday;
                button=R.drawable.punch_birthday; left=R.drawable.trim_birthday_left; right=R.drawable.trim_birthday_right; break;
            case "achievement": bg=R.drawable.widget_gold; art=R.drawable.brand_achievement;
                button=R.drawable.punch_achievement; left=R.drawable.trim_achievement_left; right=R.drawable.trim_achievement_right; break;
            case "anniversary": bg=R.drawable.widget_blue; art=R.drawable.brand_anniversary;
                button=R.drawable.punch_anniversary; left=0; right=R.drawable.trim_anniversary_right; break;
            case "welcome": bg=R.drawable.widget_teal; art=R.drawable.brand_welcome;
                button=R.drawable.punch_welcome; left=R.drawable.trim_welcome_left; right=0; break;
            case "gratitude": bg=R.drawable.widget_plum; art=R.drawable.brand_gratitude;
                button=R.drawable.punch_gratitude; left=R.drawable.trim_gratitude_left; right=0; break;
            case "general": bg=R.drawable.widget_teal; art=R.drawable.brand_general;
                button=R.drawable.punch_general; left=R.drawable.trim_general_left; right=R.drawable.trim_general_right; break;
        }
        view.setImageViewResource(R.id.widget_art,art);
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
        if (width == 0) return;
        view.setInt(R.id.action_frame, "setBackgroundResource", button);
        view.setTextColor(R.id.widget_action, 0xFFFFFFFF);
        // Keep the full button tappable and leave room for larger accessibility text.
        int room = (width - Math.round(66 * context.getResources().getConfiguration().fontScale)) / 2;
        boolean decorate = button != R.drawable.widget_button && room >= 20;
        float density = context.getResources().getDisplayMetrics().density;
        int inset = Math.round(Math.max(0, 36 - room) * density);
        view.setViewPadding(R.id.action_left, 0, 0, inset, 0);
        view.setViewPadding(R.id.action_right, inset, 0, 0, 0);
        view.setImageViewResource(R.id.action_left, decorate ? left : 0);
        view.setImageViewResource(R.id.action_right, decorate ? right : 0);
    }
}
