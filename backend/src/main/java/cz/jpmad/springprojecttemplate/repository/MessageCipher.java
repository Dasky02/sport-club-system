package cz.jpmad.springprojecttemplate.repository;

import java.nio.ByteBuffer;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.*;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class MessageCipher {
    private static final SecureRandom RANDOM = new SecureRandom();
    public enum Field { MESSAGES, EMAIL, PHONE, TITLE }

    private final Field field;
    private final int active;
    private final Map<Integer, SecretKeySpec> keys = new java.util.concurrent.ConcurrentHashMap<>();
    private final Path directory;

    // Historical Flyway V21 always writes the original message format.
    public MessageCipher() {
        this(Field.MESSAGES, 1, true);
    }

    public MessageCipher(Field field) {
        this(field, Integer.parseInt(System.getenv().getOrDefault("CLUB_KEY_VERSION", "1")), false);
    }

    public static MessageCipher initialize(Field field) {
        return new MessageCipher(field, 1, true);
    }

    private MessageCipher(Field field, int active, boolean initialize) {
        this(field, active, initialize, Path.of(System.getProperty("user.home"), ".sport-club"));
    }

    MessageCipher(Field field, int active, boolean initialize, Path directory) {
        this.field = field;
        this.active = active;
        this.directory = directory;
        if (active < 1) throw new IllegalArgumentException("Invalid key version");
        keys.put(active, load(active, initialize));
    }

    private SecretKeySpec load(int version, boolean initialize) {
        try {
            String name = field.name().toLowerCase(Locale.ROOT);
            Path file = directory.resolve(name + (version == 1 ? "" : "-v" + version) + ".key");
            if (initialize && Files.notExists(file)) {
                Files.createDirectories(directory);
                byte[] bytes = new byte[32];
                RANDOM.nextBytes(bytes);
                try {
                    if (Files.getFileStore(directory).supportsFileAttributeView("posix"))
                        Files.createFile(file, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
                    else Files.createFile(file);
                    Files.write(file, bytes);
                } catch (FileAlreadyExistsException ignored) {
                    // A concurrent startup created the key.
                }
            }
            byte[] bytes = Files.readAllBytes(file);
            if (bytes.length != 32) throw new IllegalStateException("Invalid key length for " + field);
            return new SecretKeySpec(bytes, "AES");
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Cannot load key for " + field + " version " + version, e);
        }
    }

    void verify(org.springframework.jdbc.core.JdbcTemplate db) {
        String column = field == Field.MESSAGES ? "body" : field.name().toLowerCase(Locale.ROOT);
        String table = switch (field) {
            case MESSAGES -> "messages";
            case TITLE -> "conversations";
            default -> "persons";
        };
        // One authenticated sample per key version. Never log the decrypted content.
        db.query("SELECT DISTINCT ON (split_part(" + column + ", ':', 1)) id," + column
                + " FROM " + table + " WHERE " + column + " IS NOT NULL",
                (org.springframework.jdbc.core.RowCallbackHandler) row -> {
                    decrypt(row.getObject(1, UUID.class), row.getString(2));
                });
    }

    public String encrypt(UUID id, String text) {
        if (text == null) return null;
        byte[] nonce = new byte[12];
        RANDOM.nextBytes(nonce);
        byte[] data = transform(Cipher.ENCRYPT_MODE, active, id, nonce, text.getBytes(UTF_8));
        return "g" + active + ":" + Base64.getEncoder().encodeToString(
                ByteBuffer.allocate(12 + data.length).put(nonce).put(data).array());
    }

    public String decrypt(UUID id, String stored) {
        if (stored == null) return null;
        int split = stored.indexOf(':');
        if (split < 2 || stored.charAt(0) != 'g') throw new IllegalStateException("Unknown encrypted format");
        int version = Integer.parseInt(stored.substring(1, split));
        if (version < 1) throw new IllegalStateException("Invalid key version");
        byte[] data = Base64.getDecoder().decode(stored.substring(split + 1));
        return new String(transform(Cipher.DECRYPT_MODE, version, id, Arrays.copyOf(data, 12),
                Arrays.copyOfRange(data, 12, data.length)), UTF_8);
    }

    private byte[] transform(int mode, int version, UUID id, byte[] nonce, byte[] input) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, keys.computeIfAbsent(version, v -> load(v, false)), new GCMParameterSpec(128, nonce));
            cipher.updateAAD(id.toString().getBytes(UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Message encryption or authentication failed", e);
        }
    }
}
