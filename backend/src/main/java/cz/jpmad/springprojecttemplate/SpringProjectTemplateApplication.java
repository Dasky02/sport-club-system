package cz.jpmad.springprojecttemplate;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SpringProjectTemplateApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpringProjectTemplateApplication.class, args);
    }

}
