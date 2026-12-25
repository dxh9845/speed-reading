package com.speedreading.briefing;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

/** Written in Java because its process doesn't have the app's Kotlin runtime. */
public class FakeInbox extends Activity {
    private static final String[][] TOP = {
        {"Ana", "Are you free Friday?", "5 min", "2"},
        {"Ben", "You: ok thanks", "Yesterday"},
        {"Big Shop", "50% off today", "Sponsored"},
        {"Cy", "Call me", "Mon", "1"},
    };

    /** Shows in the title if anything taps a button. */
    static void fail(Activity a) {
        a.setTitle("BUTTON TAPPED");
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        ListView list = new ListView(this);
        list.setAdapter(new BaseAdapter() {
            public int getCount() { return 40; }
            public Object getItem(int i) { return i; }
            public long getItemId(int i) { return i; }
            public View getView(int i, View old, ViewGroup parent) {
                String[] texts = i == 25 ? new String[] {"Zed", "Far down the list", "Sun", "1"} : i < TOP.length ? TOP[i] : new String[] {"Person " + i, "Message " + i, "Tue"};
                LinearLayout row = new LinearLayout(FakeInbox.this);
                row.setPadding(40, 50, 40, 50);
                for (String s : texts) {
                    TextView t = new TextView(FakeInbox.this);
                    t.setText(s);
                    t.setPadding(0, 0, 30, 0);
                    row.addView(t);
                }
                row.setOnClickListener(v -> startActivity(new Intent(FakeInbox.this, FakeChat.class).putExtra("name", texts[0])));
                return row;
            }
        });
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        Button compose = new Button(this);
        compose.setText("New message");
        compose.setOnClickListener(v -> fail(this));
        root.addView(compose);
        setContentView(root);
    }
}
