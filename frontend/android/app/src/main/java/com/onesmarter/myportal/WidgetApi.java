package com.onesmarter.myportal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class WidgetApi {
    static final class Expired extends IOException {}
    private static final String BASE = "https://attendanceerpbackend.onesmarter.com/api/attendance/";

    private static String optional(JSONObject data, String key) throws Exception {
        if (!data.has(key)) throw new IOException("Incomplete attendance response");
        return data.isNull(key) ? null : data.getString(key);
    }

    static WidgetShift fetch(String token, String action) throws Exception {
        boolean post = action != null;
        JSONObject data = request(token, post ? "punch/" : "today/", action);
        JSONObject record = post ? data.getJSONObject("record") : data;
        return new WidgetShift(data.getString("now"),
            optional(record,post ? "check_in" : "start"),
            optional(record,post ? "check_out" : "end"),
            optional(record,post ? "status" : "approval"));
    }

    static JSONObject summary(String token) throws Exception {
        return request(token, "summary/", null);
    }

    private static JSONObject request(String token, String path, String action) throws Exception {
        HttpsURLConnection connection = (HttpsURLConnection)new URL(BASE + path).openConnection();
        try {
            connection.setConnectTimeout(3000);
            connection.setReadTimeout(4000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            connection.setRequestProperty("Accept", "application/json");
            if (action != null) {
                byte[] body = new JSONObject().put("action",action).toString().getBytes(StandardCharsets.UTF_8);
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type","application/json");
                connection.setFixedLengthStreamingMode(body.length);
                connection.setDoOutput(true);
                try (OutputStream stream = connection.getOutputStream()) { stream.write(body); }
            }
            int code = connection.getResponseCode();
            if (code == 401 || code == 403) throw new Expired();
            if (code != 200) throw new IOException("Attendance unavailable");
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buf = new byte[2048];
                int n;
                while ((n = in.read(buf)) != -1) {
                    if (bytes.size() + n > 16384) throw new IOException("Unexpected response");
                    bytes.write(buf,0,n);
                }
                return new JSONObject(bytes.toString("UTF-8"));
            }
        } finally { connection.disconnect(); }
    }
}
