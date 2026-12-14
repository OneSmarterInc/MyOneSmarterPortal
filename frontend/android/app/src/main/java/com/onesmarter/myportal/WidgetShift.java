package com.onesmarter.myportal;

final class WidgetShift {
    static final String IN = "check_in", OUT = "check_out", REFRESH = "refresh";
    final String day, action, title, detail;

    WidgetShift(String now, String start, String end, String status) {
        day = now.substring(0, 10);
        boolean rejected = "Absent".equals(status);
        boolean closed = now.substring(11, 16).compareTo("21:00") >= 0;
        action = rejected || closed || end != null ? REFRESH : start == null ? IN : OUT;
        title = "Rejected".equals(status) ? (closed ? "Request correction" :
            start == null ? "Check-in rejected" : "Checkout rejected") :
            rejected ? "Absent" : end != null ? "Checked out" :
            closed ? "Shift closed" : start == null ? "Not checked in" : "Checked in";
        String hours = start == null ? "" : start.substring(0,5) +
            (end == null ? "" : " – " + end.substring(0,5)) + " · ";
        detail = hours + "As of " + now.substring(11,16) + " IST";
    }

    boolean accepts(String expectedDay, String requested) {
        return day.equals(expectedDay) && !REFRESH.equals(action) && action.equals(requested);
    }
}
