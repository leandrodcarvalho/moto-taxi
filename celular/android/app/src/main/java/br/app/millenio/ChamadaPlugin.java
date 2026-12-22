package br.app.millenio;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ponte com o site (src/lib/appNativo.ts) para a janela da chamada por cima de outros apps.
 */
@CapacitorPlugin(name = "Chamada")
public class ChamadaPlugin extends Plugin {

    /** A Millenio pode aparecer por cima de outros apps? */
    @PluginMethod
    public void permissaoPorCima(PluginCall call) {
        JSObject r = new JSObject();
        r.put("permitido", Settings.canDrawOverlays(getContext()));
        call.resolve(r);
    }

    /** Abre a tela do Android "Sobrepor a outros apps" já na Millenio. */
    @PluginMethod
    public void pedirPermissaoPorCima(PluginCall call) {
        Intent intent = new Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:" + getContext().getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
        } catch (RuntimeException e) {
            getContext().startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
        call.resolve();
    }
}
