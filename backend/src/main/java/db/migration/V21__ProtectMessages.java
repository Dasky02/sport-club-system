package db.migration;

import cz.jpmad.springprojecttemplate.repository.MessageCipher;
import org.flywaydb.core.api.migration.*;
import java.util.UUID;

public class V21__ProtectMessages extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws Exception {
        var db = context.getConnection();
        var cipher = new MessageCipher();
        try (var sql = db.createStatement();
             var update = db.prepareStatement("UPDATE messages SET body=? WHERE id=?")) {
            sql.execute("ALTER TABLE messages ALTER COLUMN body TYPE text");
            sql.execute("ALTER TABLE messages DISABLE TRIGGER p8_message_history");
            sql.setFetchSize(200);
            try (var rows = sql.executeQuery("SELECT id,body FROM messages")) {
                while (rows.next()) {
                    UUID id = rows.getObject(1, UUID.class);
                    update.setString(1, cipher.encrypt(id, rows.getString(2)));
                    update.setObject(2, id);
                    update.executeUpdate();
                }
            }
            sql.execute("ALTER TABLE messages ENABLE TRIGGER p8_message_history");
            sql.execute("ALTER TABLE messages ADD CONSTRAINT encrypted_body CHECK (body LIKE 'g1:%')");
        }
    }
}
