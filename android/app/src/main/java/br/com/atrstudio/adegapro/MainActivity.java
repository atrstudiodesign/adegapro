package br.com.atrstudio.adegapro;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.TextView;
import androidx.browser.customtabs.CustomTabsIntent;

public final class MainActivity extends Activity {
    // Only this canonical HTTPS origin is launched. No input URL, authentication
    // token, Javascript bridge, injected header, or local payment functionality.
    static final Uri ENTRY = Uri.parse("https://adegapro.vercel.app/entrar?source=android");
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            new CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(this, ENTRY);
            finish();
        } catch (ActivityNotFoundException missingTab) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, ENTRY));
                finish();
            } catch (ActivityNotFoundException missingBrowser) {
                TextView message = new TextView(this);
                message.setPadding(32, 40, 32, 40);
                message.setText("ADEGA PRO\nInstale ou atualize um navegador compatível e tente novamente.");
                setContentView(message);
            }
        }
    }
}
