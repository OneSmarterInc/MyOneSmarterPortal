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
                button=R.drawable.punch_christmas; left=R.drawable.art_hat; right=R.drawable.art_scarf; break;
            case "halloween": bg=R.drawable.widget_ember; art=R.drawable.brand_halloween;
                button=R.drawable.punch_halloween; left=R.drawable.art_bats; right=R.drawable.art_pumpkin; break;
            case "diwali": bg=R.drawable.widget_gold; art=R.drawable.brand_diwali;
                button=R.drawable.punch_diwali; left=R.drawable.art_diwali; right=R.drawable.art_diwali; break;
            case "holi": bg=R.drawable.widget_plum; art=R.drawable.brand_holi;
                button=R.drawable.punch_holi; left=R.drawable.art_holi; right=R.drawable.art_holi; break;
            case "new-year": bg=R.drawable.widget_blue; art=R.drawable.brand_new_year;
                button=R.drawable.punch_new_year; left=R.drawable.art_new_year; right=R.drawable.art_new_year; break;
            case "independence": bg=R.drawable.widget_pine; art=R.drawable.brand_independence;
                button=R.drawable.punch_independence; left=R.drawable.art_independence; right=R.drawable.art_independence; break;
            case "republic": bg=R.drawable.widget_blue; art=R.drawable.brand_republic;
                button=R.drawable.punch_republic; left=R.drawable.art_republic; right=R.drawable.art_republic; break;
            case "onam": bg=R.drawable.widget_gold; art=R.drawable.brand_onam;
                button=R.drawable.punch_onam; left=R.drawable.art_onam; right=R.drawable.art_onam; break;
            case "navratri": bg=R.drawable.widget_plum; art=R.drawable.brand_navratri;
                button=R.drawable.punch_navratri; left=R.drawable.art_navratri; right=R.drawable.art_navratri; break;
            case "birthday": bg=R.drawable.widget_plum; art=R.drawable.brand_birthday;
                button=R.drawable.punch_birthday; left=R.drawable.art_birthday; right=R.drawable.art_birthday; break;
            case "achievement": bg=R.drawable.widget_gold; art=R.drawable.brand_achievement;
                button=R.drawable.punch_achievement; left=R.drawable.art_achievement; right=R.drawable.art_achievement; break;
            case "anniversary": bg=R.drawable.widget_blue; art=R.drawable.brand_anniversary;
                button=R.drawable.punch_anniversary; left=R.drawable.art_anniversary; right=R.drawable.art_anniversary; break;
            case "welcome": bg=R.drawable.widget_teal; art=R.drawable.brand_welcome;
                button=R.drawable.punch_welcome; left=R.drawable.art_welcome; right=R.drawable.art_welcome; break;
            case "gratitude": bg=R.drawable.widget_plum; art=R.drawable.brand_gratitude;
                button=R.drawable.punch_gratitude; left=R.drawable.art_gratitude; right=R.drawable.art_gratitude; break;
            case "general": bg=R.drawable.widget_teal; art=R.drawable.brand_general;
                button=R.drawable.punch_general; left=R.drawable.art_general; right=R.drawable.art_general; break;
        }
        view.setInt(R.id.action_frame, "setBackgroundResource", button);
        view.setTextColor(R.id.widget_action, left == 0 ? 0xFFFFFFFF : 0xFF172033);
        // Keep the full button tappable and leave room for larger accessibility text.
        boolean decorate = left != 0 && width >= 56 + 70 * context.getResources().getConfiguration().fontScale;
        view.setImageViewResource(R.id.action_left, decorate ? left : 0);
        view.setImageViewResource(R.id.action_right, decorate ? right : 0);
        view.setImageViewResource(R.id.widget_art,art);
        view.setInt(R.id.widget_root,"setBackgroundResource",bg);
        view.setTextViewText(R.id.widget_brand,title);
    }
}
