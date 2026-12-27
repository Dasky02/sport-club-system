package cz.jpmad.springprojecttemplate;

import cz.jpmad.springprojecttemplate.service.account.AdminPasswordRecovery;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SpringProjectTemplateApplication {

    public static void main(String[] args) {
        if (args.length == 1 && "migrate".equals(args[0])) {
            var env = System.getenv();
            org.flywaydb.core.Flyway.configure()
                    .dataSource("jdbc:postgresql://db:5432/" + env.get("POSTGRES_DB"),
                            env.get("POSTGRES_USER"), env.get("POSTGRES_PASSWORD"))
                    .load().migrate();
            return;
        }
        if (args.length > 0 && AdminPasswordRecovery.COMMAND.equals(args[0])) {
            if (args.length != 1) {
                System.err.println("Příkaz obnovy nepřijímá žádné argumenty.");
                System.exit(1);
                return;
            }
            int status = AdminPasswordRecovery.run(System.console(), System.getenv());
            if (status != 0) System.exit(status);
            return;
        }
        SpringApplication.run(SpringProjectTemplateApplication.class, args);
    }

}
