package com.insightnest.research;

import com.insightnest.common.Specs;
import org.springframework.data.jpa.domain.Specification;

import java.util.Arrays;

/** Filters for {@code GET /api/v1/research/projects}. Every argument is optional. */
final class ResearchSpecs {

    private ResearchSpecs() {
    }

    static Specification<ResearchProject> filter(String q, ResearchProjectStatus status, String field) {
        return Specification.allOf(Arrays.asList(
                Specs.containsAny(q, "title", "description", "field", "tags", "requiredSkills"),
                hasStatus(status),
                Specs.equalsIgnoreCase("field", field)));
    }

    private static Specification<ResearchProject> hasStatus(ResearchProjectStatus status) {
        return status == null ? null : (root, query, cb) -> cb.equal(root.get("status"), status);
    }
}
