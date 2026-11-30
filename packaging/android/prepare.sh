#!/usr/bin/env bash
# Ajusta o projeto Android gerado por "tauri android init" (src-tauri/gen/android, que não fica no git):
#  1. ícones do GCP-Mail (em vez do ícone padrão do Tauri);
#  2. a interface não fica atrás da barra de status, do entalhe da câmera nem da barra de navegação
#  3. faixa no meio da borda direita reservada ao gesto "avançar" do app
#     (o Android 15 desenha o app de ponta a ponta; aqui reservamos esse espaço e o espaço do teclado).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
gen="$root/src-tauri/gen/android"
res="$gen/app/src/main/res"
[ -d "$res" ] || { echo "Projeto Android não encontrado em $gen (rode 'npx tauri android init' antes)"; exit 1; }

# 1. Ícones
rm -f "$res"/mipmap-*/ic_launcher*.png "$res"/mipmap-*/ic_launcher*.webp
cp -r "$root/src-tauri/icons/android/." "$res/"

# 2. Margens das barras do sistema
main=$(find "$gen/app/src/main" -name MainActivity.kt | head -1)
[ -n "$main" ] || { echo "MainActivity.kt não encontrado"; exit 1; }
pkg=$(grep -m1 '^package ' "$main")
cat > "$main" <<KOTLIN
$pkg

import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // O conteúdo fica entre a barra de status/entalhe e a barra de navegação; o teclado empurra a tela.
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val content = findViewById<View>(android.R.id.content)
    val light = (resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) != android.content.res.Configuration.UI_MODE_NIGHT_YES
    content.setBackgroundColor(if (light) Color.parseColor("#F6F4FE") else Color.parseColor("#14121F"))
    WindowCompat.getInsetsController(window, content).apply {
      isAppearanceLightStatusBars = light
      isAppearanceLightNavigationBars = light
    }
    ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
      WindowInsetsCompat.CONSUMED
    }
    // Gesto "avançar" do app: reserva ao app uma faixa no meio da borda direita (o sistema usa as bordas para "voltar").
    content.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
      if (android.os.Build.VERSION.SDK_INT >= 29) {
        val d = resources.displayMetrics.density
        val band = (200 * d).toInt()
        val edge = (32 * d).toInt()
        val top = maxOf(0, (v.height - band) / 2)
        v.systemGestureExclusionRects = listOf(android.graphics.Rect(v.width - edge, top, v.width, top + band))
      }
    }
  }
}
KOTLIN
echo "Android preparado: ícones do GCP-Mail e margens das barras do sistema ($main)"
