package cz.jpmad.springprojecttemplate.repository;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;
import static cz.jpmad.springprojecttemplate.repository.MessageCipher.Field.EMAIL;

class MessageCipherTests {
    @Test
    void rotationPreservesOlderRecordsAndMissingKeysStopReads(@TempDir Path keys) {
        UUID id = UUID.randomUUID();
        var original = new MessageCipher(EMAIL, 1, true, keys);
        String old = original.encrypt(id, "old@example.test");
        assertThatThrownBy(() -> new MessageCipher(EMAIL, 2, false, keys))
                .isInstanceOf(IllegalStateException.class);
        var rotated = new MessageCipher(EMAIL, 2, true, keys);
        assertThat(rotated.decrypt(id, old)).isEqualTo("old@example.test");
        String current = rotated.encrypt(id, "new@example.test");
        assertThat(current).startsWith("g2:").doesNotContain("new@example.test");
        assertThat(new MessageCipher(EMAIL, 2, false, keys).decrypt(id, current))
                .isEqualTo("new@example.test");
        assertThatThrownBy(() -> new MessageCipher(EMAIL, 2, true, keys.resolve("other")).decrypt(id, old))
                .isInstanceOf(IllegalStateException.class);
    }
}
