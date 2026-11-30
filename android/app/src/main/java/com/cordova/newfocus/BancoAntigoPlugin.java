package com.cordova.newfocus;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Arquivos da pasta de bancos do app (<dados do app>/databases), usada pela importação do banco
 * do app Cordova antigo.
 *
 * O @capacitor/filesystem trata caminhos fora das pastas que conhece (como "databases") como
 * armazenamento externo: no Android 12 ou anterior ele exige READ_EXTERNAL_STORAGE e a chamada
 * falha. Aqui o acesso é direto, sem permissão, em qualquer versão. Só nomes de arquivo simples
 * são aceitos: nada sai da pasta de bancos.
 */
@CapacitorPlugin(name = "BancoAntigo")
public class BancoAntigoPlugin extends Plugin {

    private static final Pattern NOME_VALIDO = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._-]*$");

    private File pasta() {
        return getContext().getDatabasePath("x").getParentFile();
    }

    private File arquivo(PluginCall call, String chave) {
        String nome = call.getString(chave);
        if (nome == null || !NOME_VALIDO.matcher(nome).matches() || nome.contains("..")) {
            throw new IllegalArgumentException("Nome de arquivo inválido: " + nome);
        }
        return new File(pasta(), nome);
    }

    private void falha(PluginCall call, String acao, Exception e) {
        String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
        call.reject(acao + ": " + msg, e);
    }

    /** Versão do Android e espaço livre na partição dos dados do app, para o diagnóstico. */
    @PluginMethod
    public void info(PluginCall call) {
        File p = pasta();
        JSObject r = new JSObject();
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("aparelho", Build.MANUFACTURER + " " + Build.MODEL);
        r.put("livre", (p.exists() ? p : getContext().getFilesDir()).getUsableSpace());
        call.resolve(r);
    }

    @PluginMethod
    public void existe(PluginCall call) {
        try {
            JSObject r = new JSObject();
            r.put("existe", arquivo(call, "nome").exists());
            call.resolve(r);
        } catch (Exception e) {
            falha(call, "Falha ao verificar arquivo", e);
        }
    }

    @PluginMethod
    public void tamanho(PluginCall call) {
        try {
            File f = arquivo(call, "nome");
            JSObject r = new JSObject();
            r.put("bytes", f.exists() ? f.length() : 0);
            call.resolve(r);
        } catch (Exception e) {
            falha(call, "Falha ao ler tamanho", e);
        }
    }

    /** Copia e força a gravação em disco (fsync): a cópia só "vale" quando está inteira. */
    @PluginMethod
    public void copiar(PluginCall call) {
        try {
            File de = arquivo(call, "de");
            File para = arquivo(call, "para");
            if (!de.exists()) throw new IOException("origem não existe (" + de.getName() + ")");
            if (para.exists()) throw new IOException("destino já existe (" + para.getName() + ")");
            byte[] buf = new byte[256 * 1024];
            try (InputStream in = new FileInputStream(de); FileOutputStream out = new FileOutputStream(para)) {
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                out.flush();
                out.getFD().sync();
            } catch (IOException e) {
                //noinspection ResultOfMethodCallIgnored
                para.delete();
                throw e;
            }
            if (para.length() != de.length()) {
                //noinspection ResultOfMethodCallIgnored
                para.delete();
                throw new IOException("cópia incompleta de " + de.getName());
            }
            call.resolve();
        } catch (Exception e) {
            falha(call, "Falha ao copiar", e);
        }
    }

    @PluginMethod
    public void renomear(PluginCall call) {
        try {
            File de = arquivo(call, "de");
            File para = arquivo(call, "para");
            if (!de.exists()) throw new IOException("origem não existe (" + de.getName() + ")");
            if (para.exists() && !para.delete()) throw new IOException("não foi possível substituir " + para.getName());
            if (!de.renameTo(para)) throw new IOException("não foi possível renomear " + de.getName());
            call.resolve();
        } catch (Exception e) {
            falha(call, "Falha ao renomear", e);
        }
    }

    @PluginMethod
    public void apagar(PluginCall call) {
        try {
            File f = arquivo(call, "nome");
            if (f.exists() && !f.delete()) throw new IOException("não foi possível apagar " + f.getName());
            call.resolve();
        } catch (Exception e) {
            falha(call, "Falha ao apagar", e);
        }
    }

    /**
     * Executa consultas de contagem (SELECT COUNT(*) ...) num banco da pasta, só leitura, com o
     * SQLite do sistema (o mesmo que o app antigo usava). Cada total é null se a consulta falhar
     * (tabela ou coluna ausente numa versão antiga). Se o banco não abrir, rejeita.
     */
    @PluginMethod
    public void contar(PluginCall call) {
        SQLiteDatabase db = null;
        try {
            File f = arquivo(call, "nome");
            JSONArray consultas = call.getArray("consultas", new JSArray());
            db = SQLiteDatabase.openDatabase(f.getPath(), null, SQLiteDatabase.OPEN_READONLY);
            JSArray totais = new JSArray();
            for (int i = 0; i < consultas.length(); i++) {
                totais.put(contarUma(db, consultas.getString(i)));
            }
            JSObject r = new JSObject();
            r.put("totais", totais);
            call.resolve(r);
        } catch (Exception e) {
            falha(call, "Falha ao ler banco antigo", e);
        } finally {
            if (db != null) db.close();
        }
    }

    private Object contarUma(SQLiteDatabase db, String sql) {
        try (Cursor c = db.rawQuery(sql, null)) {
            return c.moveToFirst() ? c.getLong(0) : 0L;
        } catch (Exception e) {
            return JSONObject.NULL;
        }
    }
}
