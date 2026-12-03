package com.insightnest.config;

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
 * can accept newly added enum values ({@code Role.FUNDER}, new {@code SavedItemType}
 * values) without manual SQL migrations. Hibernate's {@code ddl-auto: update} creates
 * MySQL {@code ENUM(...)} columns for {@code @Enumerated(EnumType.STRING)} but does not
 * widen them automatically when new enum constants are introduced.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SchemaEvolutionRunner implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(SchemaEvolutionRunner.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbcTemplate;

    public SchemaEvolutionRunner(DataSource dataSource, JdbcTemplate jdbcTemplate) {
        this.dataSource = dataSource;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        if (!isMySql()) {
            return;
        }
        widenEnumColumnIfNeeded("user_roles", "roles", "VARCHAR(40) NOT NULL");
        widenEnumColumnIfNeeded("saved_items", "item_type", "VARCHAR(40) NOT NULL");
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
}
