package cz.jpmad.springprojecttemplate;

import cz.jpmad.springprojecttemplate.service.person.Phone;
import cz.jpmad.springprojecttemplate.api.ApiException;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class PhoneTests {
    @Test
    void internationalNumbers() {
        assertThat(Phone.normalize("+420745896325")).isEqualTo("+420745896325");
        assertThat(Phone.normalize("+420 742455685")).isEqualTo("+420742455685");
        assertThat(Phone.normalize("+420 777 12 25 36")).isEqualTo("+420777122536");
        assertThat(Phone.normalize("+420\u202f777\u00a012 25 36")).isEqualTo("+420777122536");
        assertThat(Phone.normalize("  ")).isNull();
        assertThatThrownBy(() -> Phone.normalize("777122536")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> Phone.normalize("+420 123")).isInstanceOf(ApiException.class);
    }
}
