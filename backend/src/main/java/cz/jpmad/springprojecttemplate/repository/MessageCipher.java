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
    private final SecretKeySpec key;

    public MessageCipher() {
        try {
            Path dir = Path.of(System.getProperty("user.home"), ".sport-club");
            Files.createDirectories(dir);
            Path file = dir.resolve("messages.key");
            if (Files.notExists(file)) {
                byte[] bytes = new byte[32];
                RANDOM.nextBytes(bytes);
                try {
                    if (Files.getFileStore(dir).supportsFileAttributeView("posix"))
                        Files.createFile(file, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
                    else Files.createFile(file);
                    Files.write(file, bytes);
                } catch (FileAlreadyExistsException ignored) {
                    // A concurrent startup created the key.
                }
            }
            byte[] bytes = Files.readAllBytes(file);
            if (bytes.length != 32) throw new IllegalStateException("Invalid message key");
            key = new SecretKeySpec(bytes, "AES");
        } catch (java.io.IOException e) {
            throw new IllegalStateException("Cannot load message key", e);
        }
    }

    public String encrypt(UUID id, String text) {
        byte[] nonce = new byte[12];
        RANDOM.nextBytes(nonce);
        byte[] data = transform(Cipher.ENCRYPT_MODE, id, nonce, text.getBytes(UTF_8));
        return "g1:" + Base64.getEncoder().encodeToString(ByteBuffer.allocate(12 + data.length).put(nonce).put(data).array());
    }

    public String decrypt(UUID id, String stored) {
        if (!stored.startsWith("g1:")) throw new IllegalStateException("Unknown message format");
        byte[] data = Base64.getDecoder().decode(stored.substring(3));
        return new String(transform(Cipher.DECRYPT_MODE, id, Arrays.copyOf(data, 12),
                Arrays.copyOfRange(data, 12, data.length)), UTF_8);
    }

    private byte[] transform(int mode, UUID id, byte[] nonce, byte[] input) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(mode, key, new GCMParameterSpec(128, nonce));
            cipher.updateAAD(id.toString().getBytes(UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Message encryption or authentication failed", e);
        }
    }
}
