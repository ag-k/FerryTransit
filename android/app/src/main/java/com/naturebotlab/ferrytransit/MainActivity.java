package com.naturebotlab.ferrytransit;

import android.os.Build;
import android.os.Bundle;

import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBarStyle();
    }

    @Override
    public void onResume() {
        super.onResume();
        applySystemBarStyle();
    }

    private void applySystemBarStyle() {
        getWindow().setNavigationBarColor(ContextCompat.getColor(this, R.color.navigation_bar_surface));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            if (controller != null) {
                controller.setAppearanceLightNavigationBars(true);
            }
        }
    }
}
