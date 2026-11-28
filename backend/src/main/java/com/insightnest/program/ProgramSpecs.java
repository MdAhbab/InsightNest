package com.insightnest.program;

import com.insightnest.common.Specs;
import org.springframework.data.jpa.domain.Specification;

import java.util.Arrays;

/** Filters for {@code GET /api/v1/programs}. Every argument is optional. */
final class ProgramSpecs {

    private ProgramSpecs() {
    }

    static Specification<Program> filter(String q, String type, String department, Long universityId) {
        return Specification.allOf(Arrays.asList(
                Specs.containsAny(q, "name", "department", "description"),
                Specs.equalsIgnoreCase("type", type),
                Specs.equalsIgnoreCase("department", department),
                Specs.joinedIdEquals("university", universityId)));
    }
}
