package com.ifie.browser;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(com.ifie.browser.plugins.IfieWebViewPlugin.class);
        registerPlugin(com.ifie.browser.plugins.IfieVpnPlugin.class);
        super.onCreate(savedInstanceState);
    }}
