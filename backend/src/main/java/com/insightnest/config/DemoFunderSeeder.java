package com.insightnest.config;

import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

/**
 * Ensures a seeded demo FUNDER account exists before FundingDataSeeder (@Order(20)) runs
 * so the demo funder portfolio, NDA vault, and bookmarks are populated cleanly.
 */
@Component
@Order(5)
public class DemoFunderSeeder implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(DemoFunderSeeder.class);

    public static final String DEMO_FUNDER_EMAIL = "funder.demo@insightnest.com";
    public static final String DEMO_FUNDER_NAME = "Dr. Arif Chowdhury";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String demoPassword;

    public DemoFunderSeeder(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.demo.funder-password:Admin@123}") String demoPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.demoPassword = demoPassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        Optional<User> existingOpt = userRepository.findByEmail(DEMO_FUNDER_EMAIL);
        if (existingOpt.isPresent()) {
            User existing = existingOpt.get();
            boolean changed = false;
            if (existing.getFullName() == null
                    || existing.getFullName().contains("· Science Funder")
                    || existing.getFullName().isBlank()) {
                existing.setFullName(DEMO_FUNDER_NAME);
                changed = true;
            }
            if (existing.getRoles() == null || !existing.getRoles().contains(Role.FUNDER)) {
                Set<Role> roles = existing.getRoles() != null ? new HashSet<>(existing.getRoles()) : new HashSet<>();
                roles.add(Role.FUNDER);
                existing.setRoles(roles);
                changed = true;
            }
            if (changed) {
                userRepository.save(existing);
                log.info("Normalized demo FUNDER account ({})", DEMO_FUNDER_EMAIL);
            }
            return;
        }
        User funder = new User();
        funder.setFullName(DEMO_FUNDER_NAME);
        funder.setEmail(DEMO_FUNDER_EMAIL);
        funder.setPassword(passwordEncoder.encode(demoPassword));
        funder.setRoles(new HashSet<>(Set.of(Role.FUNDER)));
        funder.setEnabled(true);
        funder.setSuspended(false);
        userRepository.save(funder);
        log.info("Seeded demo FUNDER account ({})", DEMO_FUNDER_EMAIL);
    }
}
