package com.insightnest.program;

import com.insightnest.common.Specs;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.Locale;

/** Filters for {@code GET /api/v1/programs}. Every argument is optional. */
final class ProgramSpecs {

    private ProgramSpecs() {
    }

    static Specification<Program> filter(String q, String type, String department, Long universityId) {
        return filter(q, type, department, universityId, null, null, null);
    }

    static Specification<Program> filter(
            String q,
            String type,
            String department,
            Long universityId,
            String country,
            Boolean openOnly,
            Boolean includeArchived
    ) {
        Specification<Program> countrySpec = (country == null || country.isBlank()) ? null
                : (root, query, cb) -> cb.equal(cb.lower(root.get("university").get("country")),
                country.trim().toLowerCase(Locale.ROOT));

        Specification<Program> openOnlySpec = Boolean.TRUE.equals(openOnly)
                ? (root, query, cb) -> cb.or(
                cb.isNull(root.get("applicationDeadline")),
                cb.greaterThanOrEqualTo(root.get("applicationDeadline"), LocalDate.now()))
                : null;

        Specification<Program> archivedSpec = Boolean.TRUE.equals(includeArchived)
                ? null
                : (root, query, cb) -> cb.isFalse(root.get("archived"));

        return Specification.allOf(Arrays.asList(
                Specs.containsAny(q, "name", "department", "description"),
                Specs.equalsIgnoreCase("type", type),
                Specs.equalsIgnoreCase("department", department),
                Specs.joinedIdEquals("university", universityId),
                countrySpec,
                openOnlySpec,
                archivedSpec
        ));
    }
}
