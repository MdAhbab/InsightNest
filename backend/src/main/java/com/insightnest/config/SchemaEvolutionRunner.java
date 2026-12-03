package com.insightnest.config;

import com.insightnest.user.UserCleanupService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.List;
import java.util.Locale;

/**
 * Ensures pre-existing MySQL databases created under earlier versions of InsightNest
 * evolve cleanly on startup without manual SQL migrations:
 * 1. Widens ENUM columns (user_roles.roles, saved_items.item_type, submission_plans.status).
 * 2. Rewrites broken thumb.wikimedia.org university hero URLs to upload.wikimedia.org.
 * 3. Purges stale E2E test accounts (> 5 minutes old).
 * 4. Renames Rep Demo -> Tanvir Ahmed and binds demo UNIVERSITY_REP accounts to BUET & BRAC University.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SchemaEvolutionRunner implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(SchemaEvolutionRunner.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbcTemplate;
    private final UserCleanupService userCleanupService;

    public SchemaEvolutionRunner(DataSource dataSource,
                                 JdbcTemplate jdbcTemplate,
                                 UserCleanupService userCleanupService) {
        this.dataSource = dataSource;
        this.jdbcTemplate = jdbcTemplate;
        this.userCleanupService = userCleanupService;
    }

    @Override
    public void run(String... args) {
        if (isMySql()) {
            widenEnumColumnIfNeeded("user_roles", "roles", "VARCHAR(40) NOT NULL");
            widenEnumColumnIfNeeded("saved_items", "item_type", "VARCHAR(40) NOT NULL");
            widenEnumColumnIfNeeded("submission_plans", "status", "VARCHAR(40) NOT NULL");
        }
        repairUniversityMediaUrls();
        userCleanupService.purgeTestUsers(5);
        alignDemoUniversityReps();
    }

    private boolean isMySql() {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            return product != null && product.toLowerCase(Locale.ROOT).contains("mysql");
        } catch (Exception ex) {
            log.warn("Could not inspect database product for schema evolution: {}", ex.getMessage());
            return false;
        }
    }

    private void widenEnumColumnIfNeeded(String table, String column, String targetType) {
        try {
            List<String> types = jdbcTemplate.queryForList(
                    "SELECT DATA_TYPE FROM information_schema.COLUMNS " +
                            "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
                    String.class,
                    table,
                    column
            );
            if (!types.isEmpty() && "enum".equalsIgnoreCase(types.get(0))) {
                jdbcTemplate.execute("ALTER TABLE `" + table + "` MODIFY COLUMN `" + column + "` " + targetType);
                log.info("Widened MySQL enum column {}.{} to {}", table, column, targetType);
            }
        } catch (Exception ex) {
            log.warn("Skipping schema evolution for {}.{}: {}", table, column, ex.getMessage());
        }
    }

    private void repairUniversityMediaUrls() {
        try {
            int updated = jdbcTemplate.update(
                    "UPDATE universities SET image_url = REPLACE(image_url, 'https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/') " +
                            "WHERE image_url LIKE 'https://thumb.wikimedia.org/%'"
            );
            if (updated > 0) {
                log.info("Rewrote {} broken thumb.wikimedia.org university image URL(s) to upload.wikimedia.org", updated);
            }
        } catch (Exception ex) {
            log.debug("Skipping university image URL repair: {}", ex.getMessage());
        }
    }

    private void alignDemoUniversityReps() {
        try {
            int renamed = jdbcTemplate.update(
                    "UPDATE users SET full_name = 'Tanvir Ahmed' WHERE LOWER(email) = 'rep.demo@insightnest.com' AND full_name = 'Rep Demo'"
            );
            if (renamed > 0) {
                log.info("Updated rep.demo@insightnest.com display name to Tanvir Ahmed");
            }
            bindRepUniversity("rep.demo@insightnest.com", "Bangladesh University of Engineering and Technology");
            bindRepUniversity("ayesha.siddika@insightnest.com", "BRAC University");
        } catch (Exception ex) {
            log.debug("Skipping demo university rep alignment: {}", ex.getMessage());
        }
    }

    private void bindRepUniversity(String email, String universityName) {
        List<Long> uniIds = jdbcTemplate.queryForList(
                "SELECT id FROM universities WHERE LOWER(name) = LOWER(?) LIMIT 1",
                Long.class,
                universityName
        );
        if (uniIds.isEmpty()) {
            return;
        }
        Long uniId = uniIds.get(0);
        int updated = jdbcTemplate.update(
                "UPDATE users SET represented_university_id = ? WHERE LOWER(email) = LOWER(?) AND represented_university_id IS NULL",
                uniId,
                email
        );
        if (updated > 0) {
            log.info("Bound university rep {} to {} (id={})", email, universityName, uniId);
        }
    }
}
