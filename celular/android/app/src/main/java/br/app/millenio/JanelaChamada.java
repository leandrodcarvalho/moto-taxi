package br.app.millenio;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Janela da chamada por cima de outros apps ("pop-up"). Só aparece se o motorista liberou
 * "Sobrepor a outros apps" para a Millenio. Some ao tocar em um botão ou quando a chamada expira.
 */
final class JanelaChamada {

    private static final int VERDE = 0xFF8EE000;
    private static final int FUNDO = 0xFF0A0F0A;

    private static View janela;
    private static final Handler principal = new Handler(Looper.getMainLooper());
    private static final Runnable fecharAoExpirar = JanelaChamada::fechar;

    private JanelaChamada() {}

    static void mostrar(Context contexto, String titulo, String corpo, String url, long validadeMs) {
        fechar();
        WindowManager gerenciador = (WindowManager) contexto.getSystemService(Context.WINDOW_SERVICE);
        if (gerenciador == null) return;

        LinearLayout caixa = new LinearLayout(contexto);
        caixa.setOrientation(LinearLayout.VERTICAL);
        int margem = dp(contexto, 20);
        caixa.setPadding(margem, margem, margem, margem);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(FUNDO);
        fundo.setCornerRadius(dp(contexto, 20));
        fundo.setStroke(dp(contexto, 3), VERDE);
        caixa.setBackground(fundo);
        caixa.setElevation(dp(contexto, 12));

        TextView textoTitulo = new TextView(contexto);
        textoTitulo.setText(titulo);
        textoTitulo.setTextColor(VERDE);
        textoTitulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 24);
        textoTitulo.setTypeface(Typeface.DEFAULT_BOLD);
        caixa.addView(textoTitulo);

        TextView textoCorpo = new TextView(contexto);
        textoCorpo.setText(corpo);
        textoCorpo.setTextColor(Color.WHITE);
        textoCorpo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        textoCorpo.setPadding(0, dp(contexto, 8), 0, dp(contexto, 16));
        caixa.addView(textoCorpo);

        Button ver = botao(contexto, "Ver chamada", VERDE, Color.BLACK);
        ver.setOnClickListener((v) -> {
            fechar();
            contexto.startActivity(ChamadaMessagingService.abrirApp(contexto, url));
        });
        caixa.addView(ver, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(contexto, 56)));

        Button fecharBotao = botao(contexto, "Fechar", 0x00000000, 0xFFBBBBBB);
        fecharBotao.setOnClickListener((v) -> fechar());
        LinearLayout.LayoutParams lpFechar = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(contexto, 48));
        lpFechar.topMargin = dp(contexto, 6);
        caixa.addView(fecharBotao, lpFechar);

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        lp.horizontalMargin = 0.04f;
        lp.y = dp(contexto, 48);

        try {
            gerenciador.addView(caixa, lp);
            janela = caixa;
            principal.postDelayed(fecharAoExpirar, validadeMs);
        } catch (RuntimeException e) {
            janela = null; // permissão retirada no meio do caminho
        }
    }

    static void fechar() {
        principal.removeCallbacks(fecharAoExpirar);
        View atual = janela;
        janela = null;
        if (atual == null) return;
        try {
            WindowManager gerenciador = (WindowManager) atual.getContext().getSystemService(Context.WINDOW_SERVICE);
            if (gerenciador != null) gerenciador.removeView(atual);
        } catch (RuntimeException ignorado) {}
    }

    private static Button botao(Context contexto, String texto, int corFundo, int corTexto) {
        Button b = new Button(contexto);
        b.setText(texto);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(corTexto);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setColor(corFundo);
        fundo.setCornerRadius(dp(contexto, 14));
        b.setBackground(fundo);
        return b;
    }

    private static int dp(Context contexto, int valor) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, valor, contexto.getResources().getDisplayMetrics()));
    }
}
