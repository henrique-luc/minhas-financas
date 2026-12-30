package app.coffree.celular;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/** A tela é toda do React (celular/src); aqui só o necessário para ela ir de ponta a ponta. */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Enquanto a página carrega: claro ou escuro, como o celular (o do capacitor.config.json é um só)
        getBridge().getWebView().setBackgroundColor(getColor(R.color.fundo));
    }
}
