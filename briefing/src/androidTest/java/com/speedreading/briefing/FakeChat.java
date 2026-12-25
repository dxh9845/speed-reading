package com.speedreading.briefing;

import android.app.Activity;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public class FakeChat extends Activity {
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        String name = getIntent().getStringExtra("name");
        setTitle(name);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        LinearLayout messages = new LinearLayout(this);
        messages.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; i < 30; i++) {
            boolean mine = i % 3 == 2;
            TextView t = new TextView(this);
            t.setPadding(20, 40, 20, 40);
            t.setText(mine ? "Reply " + i : name + " line " + i);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
            p.gravity = mine ? Gravity.END : Gravity.START;
            messages.addView(t, p);
        }
        ScrollView scroll = new ScrollView(this);
        scroll.addView(messages);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        EditText draft = new EditText(this);
        draft.setText("my draft");
        root.addView(draft);
        Button send = new Button(this);
        send.setText("Send");
        send.setOnClickListener(v -> FakeInbox.fail(this));
        root.addView(send);
        setContentView(root);
    }
}
