package db.migration;

import cz.jpmad.springprojecttemplate.repository.MessageCipher;
import cz.jpmad.springprojecttemplate.repository.MessageCipher.Field;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;

public class V25__ProtectContacts extends BaseJavaMigration {
    @Override
    public void migrate(Context context) throws SQLException {
        Connection db = context.getConnection();
        try (var sql = db.createStatement()) {
            sql.execute("ALTER TABLE persons DROP CONSTRAINT persons_phone_format, "
                    + "ALTER COLUMN email TYPE text, ALTER COLUMN phone TYPE text");
            sql.execute("ALTER TABLE conversations ALTER COLUMN title TYPE text");
            sql.execute("ALTER TABLE messages DROP CONSTRAINT encrypted_body");
            protect(db, "persons", "email", Field.EMAIL);
            protect(db, "persons", "phone", Field.PHONE);
            protect(db, "conversations", "title", Field.TITLE);
            for (String column : new String[]{"persons.email", "persons.phone", "conversations.title", "messages.body"}) {
                String table = column.substring(0, column.indexOf('.'));
                String name = column.substring(column.indexOf('.') + 1);
                String constraint = name.equals("phone") ? "persons_phone_format" : "encrypted_" + name;
                sql.execute("ALTER TABLE " + table + " ADD CONSTRAINT " + constraint
                        + " CHECK (" + name + " ~ '^g[1-9][0-9]*:[A-Za-z0-9+/]{38,}={0,2}$')");
            }
        }
    }

    private void protect(Connection db, String table, String column, Field field) throws SQLException {
        var cipher = MessageCipher.initialize(field);
        try (var query = db.createStatement();
             var update = db.prepareStatement("UPDATE " + table + " SET " + column + "=? WHERE id=?")) {
            query.setFetchSize(200);
            try (var rows = query.executeQuery("SELECT id," + column + " FROM " + table
                    + " WHERE " + column + " IS NOT NULL")) {
                while (rows.next()) {
                    UUID id = rows.getObject(1, UUID.class);
                    update.setString(1, cipher.encrypt(id, rows.getString(2)));
                    update.setObject(2, id);
                    update.executeUpdate();
                }
            }
        }
    }
}
