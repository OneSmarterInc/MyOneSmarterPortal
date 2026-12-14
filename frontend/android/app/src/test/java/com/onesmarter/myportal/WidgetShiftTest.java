package com.onesmarter.myportal;

import org.junit.Test;
import static org.junit.Assert.*;

public class WidgetShiftTest {
    @Test public void widgetPagesWrapInBothDirections() {
        assertEquals(3, WidgetPages.step(0,-1));
        assertEquals(0, WidgetPages.step(3,1));
        for (int i=0; i<4; i++) {
            assertEquals(i, WidgetPages.step(WidgetPages.step(i,1),-1));
            assertEquals(i, WidgetPages.step(i,0));
        }
    }

    private static final String DAY = "2026-12-13";
    private static final String NOW = DAY + "T16:15:00+05:30";

    @Test public void missingAttendanceOnlyAllowsCheckIn() {
        WidgetShift shift = new WidgetShift(NOW,null,null,null);
        assertTrue(shift.accepts(DAY,"check_in"));
        assertFalse(shift.accepts(DAY,"check_out"));
        assertFalse(shift.accepts(DAY,"refresh"));
    }

    @Test public void pendingCheckInAllowsCheckOutButNotStaleCheckIn() {
        WidgetShift shift = new WidgetShift(NOW,"09:01:00",null,"Pending");
        assertTrue(shift.accepts(DAY,"check_out"));
        assertFalse(shift.accepts(DAY,"check_in"));
        assertFalse(shift.accepts("2026-12-12","check_out"));
    }

    @Test public void completedShiftNeverPunchesAgain() {
        WidgetShift shift = new WidgetShift(NOW,"09:01:00","16:12:00","Pending");
        assertEquals("refresh",shift.action);
        assertEquals("09:01 – 16:12 · As of 16:15 IST",shift.detail);
        assertFalse(shift.accepts(DAY,"refresh"));
    }

    @Test public void rejectedPunchCanBeRetried() {
        assertEquals("check_in",new WidgetShift(NOW,null,null,"Rejected").action);
        assertEquals("check_out",new WidgetShift(NOW,"09:00:00",null,"Rejected").action);
        assertEquals("refresh",new WidgetShift(DAY+"T21:01:00+05:30","09:00:00",null,"Rejected").action);
    }

    @Test public void absentAndClosedShiftsAreReadOnly() {
        assertEquals("refresh",new WidgetShift(NOW,"09:00:00",null,"Absent").action);
        assertEquals("refresh",new WidgetShift(DAY+"T21:00:00+05:30",null,null,null).action);
        assertEquals("refresh",new WidgetShift(DAY+"T21:30:00+05:30","13:00:00",null,"Late").action);
        assertEquals("check_out",new WidgetShift(DAY+"T20:59:59+05:30","13:00:00",null,"Late").action);
    }
}
