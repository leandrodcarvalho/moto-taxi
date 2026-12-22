package br.app.millenio;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Canal das chamadas de corrida. Precisa ser o mesmo de src/lib/push.ts (site). */
    public static final String CANAL_CHAMADAS = "chamadas_millenio";

    /** Página a abrir quando o app é aberto pelo aviso de chamada (ex.: "/motorista"). */
    static final String EXTRA_URL = "millenio_url";
    private static final String SITE = "https://millenio.app.br";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ChamadaPlugin.class);
        super.onCreate(savedInstanceState);
        criarCanalDeChamadas();
        abrirPaginaDoAviso(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        abrirPaginaDoAviso(intent);
    }

    @Override
    public void onResume() {
        super.onResume();
        // Com o app na tela, o próprio site toca o aviso da chamada: para o toque da notificação.
        ChamadaMessagingService.pararAviso(this);
    }

    private void abrirPaginaDoAviso(Intent intent) {
        String url = intent == null ? null : intent.getStringExtra(EXTRA_URL);
        if (url == null || !url.startsWith("/")) return;
        intent.removeExtra(EXTRA_URL);
        if (getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(SITE + url));
    }

    /**
     * Aviso de chamada nova: aparece no topo da tela por cima de qualquer app (WhatsApp,
     * YouTube...), toca o som próprio da Millenio (res/raw/chamada.ogg) no volume do toque
     * do telefone, vibra e aparece na tela bloqueada.
     *
     * O Android não deixa mudar o som de um canal depois de criado, por isso o canal antigo
     * ("chamadas", com o som padrão) é apagado.
     */
    private void criarCanalDeChamadas() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager gerenciador = getSystemService(NotificationManager.class);
        if (gerenciador == null) return;

        gerenciador.deleteNotificationChannel("chamadas");

        NotificationChannel canal = new NotificationChannel(
            CANAL_CHAMADAS,
            "Chamadas de corrida",
            NotificationManager.IMPORTANCE_HIGH
        );
        canal.setDescription("Aviso com som quando chega uma chamada nova para o motorista");
        canal.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        canal.enableVibration(true);
        canal.setVibrationPattern(new long[] { 0, 600, 300, 600, 300, 600 });
        canal.enableLights(true);
        canal.setLightColor(0xFF8EE000);
        Uri som = Uri.parse(ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + getPackageName() + "/raw/chamada");
        AudioAttributes audio = new AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .build();
        canal.setSound(som, audio);
        gerenciador.createNotificationChannel(canal);
    }
}
