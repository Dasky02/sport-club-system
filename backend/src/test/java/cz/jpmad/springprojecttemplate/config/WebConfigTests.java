package cz.jpmad.springprojecttemplate.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class WebConfigTests {
    private final WebConfig config = new WebConfig();

    @Test
    void credentialedCorsOnlyAllowsExplicitOrigins() {
        var source = config.corsConfigurationSource(
                " https://club.example.test, ,https://admin.example.test ");
        var request = new MockHttpServletRequest("OPTIONS", "/api/auth/csrf");
        request.setContextPath("/api");
        var cors = source.getCorsConfiguration(request);
        assertThat(cors).isNotNull();
        assertThat(cors.getAllowCredentials()).isTrue();
        assertThat(cors.getAllowedOrigins())
                .containsExactly("https://club.example.test", "https://admin.example.test");
        assertThat(cors.checkOrigin("https://club.example.test")).isEqualTo("https://club.example.test");
        assertThat(cors.checkOrigin("https://unrelated.example.test")).isNull();
        assertThatIllegalArgumentException()
                .isThrownBy(() -> config.corsConfigurationSource("https://club.example.test, *"));
    }
}
