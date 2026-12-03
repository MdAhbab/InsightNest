package com.insightnest.scholarship;

import com.insightnest.common.Specs;
import jakarta.persistence.criteria.Expression;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Locale;

/** Filters for {@code GET /api/v1/scholarships}. Every argument is optional. */
final class ScholarshipSpecs {

    private ScholarshipSpecs() {
    }

    static Specification<Scholarship> filter(
            String q,
            String region,
            String level,
            Boolean openOnly,
            Boolean includeArchived
    ) {
        Specification<Scholarship> regionSpec = (region == null || region.isBlank()) ? null
                : (root, query, cb) -> cb.like(
                cb.lower(root.get("region")),
                "%" + region.trim().toLowerCase(Locale.ROOT) + "%"
        );

        Specification<Scholarship> levelSpec = buildLevelSpec(level);

        Specification<Scholarship> openOnlySpec = Boolean.TRUE.equals(openOnly)
                ? (root, query, cb) -> cb.or(
                cb.isNull(root.get("deadline")),
                cb.greaterThanOrEqualTo(root.get("deadline"), LocalDate.now()))
                : null;

        Specification<Scholarship> archivedSpec = Boolean.TRUE.equals(includeArchived)
                ? null
                : (root, query, cb) -> cb.isFalse(root.get("archived"));

        return Specification.allOf(Arrays.asList(
                Specs.containsAny(q, "title", "description", "eligibility", "funder", "region", "level"),
                regionSpec,
                levelSpec,
                openOnlySpec,
                archivedSpec
        ));
    }

    private static Specification<Scholarship> buildLevelSpec(String level) {
        if (level == null || level.isBlank() || "all".equalsIgnoreCase(level.trim())) {
            return null;
        }
        String normalized = level.trim().toLowerCase(Locale.ROOT)
                .replace("'", "")
                .replace("\u2019", "")
                .replace(".", "");
        String stem = switch (normalized) {
            case "masters", "master", "msc", "ms" -> "master";
            case "bachelors", "bachelor", "undergraduate", "bsc", "bs" -> "bachelor";
            case "phd", "doctoral", "doctorate" -> "phd";
            default -> normalized.endsWith("s") && normalized.length() > 4
                    ? normalized.substring(0, normalized.length() - 1)
                    : normalized;
        };

        return (root, query, cb) -> {
            Expression<String> cleanCol = cb.function(
                    "REPLACE",
                    String.class,
                    cb.function("REPLACE", String.class, cb.lower(root.get("level")), cb.literal("'"), cb.literal("")),
                    cb.literal("."),
                    cb.literal("")
            );
            if ("bachelor".equals(stem)) {
                return cb.or(
                        cb.like(cleanCol, "%bachelor%"),
                        cb.like(cleanCol, "%undergraduate%"),
                        cb.like(cleanCol, "%all%")
                );
            }
            if ("phd".equals(stem)) {
                return cb.or(
                        cb.like(cleanCol, "%phd%"),
                        cb.like(cleanCol, "%doctor%"),
                        cb.like(cleanCol, "%all%")
                );
            }
            return cb.or(
                    cb.like(cleanCol, "%" + stem + "%"),
                    cb.like(cleanCol, "%all%")
            );
        };
    }
}
