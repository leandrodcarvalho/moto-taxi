package br.app.millenio;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.RemoteMessage;
import io.capawesome.capacitorjs.plugins.firebase.messaging.MessagingService;
import java.util.Map;

/**
 * Recebe as mensagens do Firebase (no lugar do serviço do plugin, mas repassando tudo para ele).
 *
 * Chamada nova (dados com tipo = "chamada", enviados por src/lib/push.ts):
 *  1. Notificação no topo da tela que fica tocando o som da Millenio até o motorista abrir
 *     o app, fechar o aviso ou a chamada expirar.
 *  2. Se o motorista liberou "Sobrepor a outros apps", uma janela da chamada aparece por cima
 *     de qualquer app (WhatsApp, YouTube...), com o botão "Ver chamada".
 */
public class ChamadaMessagingService extends MessagingService {

    static final String TAG_NOTIFICACAO = "chamada";
    static final int ID_NOTIFICACAO = 1;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage mensagem) {
        super.onMessageReceived(mensagem);
        Map<String, String> dados = mensagem.getData();
        if (!"chamada".equals(dados.get("tipo"))) return;

        String titulo = valor(dados.get("titulo"), "Nova chamada!");
        String corpo = valor(dados.get("corpo"), "Abra o app para aceitar a corrida.");
        String url = valor(dados.get("url"), "/motorista");
        long validadeMs = 60_000;
        try {
            validadeMs = Math.max(5, Long.parseLong(valor(dados.get("validade"), "60"))) * 1000;
        } catch (NumberFormatException ignorado) {}

        mostrarNotificacao(this, titulo, corpo, url, validadeMs);

        if (Settings.canDrawOverlays(this)) {
            final String t = titulo, c = corpo, u = url;
            final long v = validadeMs;
            new Handler(Looper.getMainLooper()).post(() -> JanelaChamada.mostrar(getApplicationContext(), t, c, u, v));
        }
    }

    private static String valor(String texto, String padrao) {
        return texto == null || texto.isEmpty() ? padrao : texto;
    }

    /** Intent que abre o app direto na página da chamada. */
    static Intent abrirApp(Context contexto, String url) {
        Intent intent = new Intent(contexto, MainActivity.class);
        intent.putExtra(MainActivity.EXTRA_URL, url);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return intent;
    }

    private static void mostrarNotificacao(Context contexto, String titulo, String corpo, String url, long validadeMs) {
        PendingIntent abrir = PendingIntent.getActivity(
            contexto,
            0,
            abrirApp(contexto, url),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification notificacao = new NotificationCompat.Builder(contexto, MainActivity.CANAL_CHAMADAS)
            .setSmallIcon(R.drawable.ic_notificacao)
            .setColor(0xFF8EE000)
            .setContentTitle(titulo)
            .setContentText(corpo)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(corpo))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .setTimeoutAfter(validadeMs)
            .build();
        // Repete o som até o motorista abrir ou fechar o aviso (ou a chamada expirar).
        notificacao.flags |= Notification.FLAG_INSISTENT;

        NotificationManager gerenciador = contexto.getSystemService(NotificationManager.class);
        if (gerenciador != null) gerenciador.notify(TAG_NOTIFICACAO, ID_NOTIFICACAO, notificacao);
    }

    /** Para o toque e tira o aviso (o motorista abriu o app). */
    static void pararAviso(Context contexto) {
        NotificationManager gerenciador = contexto.getSystemService(NotificationManager.class);
        if (gerenciador != null) gerenciador.cancel(TAG_NOTIFICACAO, ID_NOTIFICACAO);
        JanelaChamada.fechar();
    }
}
