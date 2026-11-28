package com.insightnest.common;

import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.Arrays;
import java.util.Locale;

/**
 * Reusable building blocks for list-endpoint filters. Each factory returns {@code null} for a
 * blank input, and {@link Specification#allOf} skips nulls, so optional request parameters
 * compose without if-chains.
 */
public final class Specs {

    private static final char LIKE_ESCAPE = '\\';

    private Specs() {
    }

    /** Case-insensitive substring match of {@code term} against any of the given string attributes. */
    public static <T> Specification<T> containsAny(String term, String... attributes) {
        if (isBlank(term)) {
            return null;
        }
        String pattern = "%" + escapeLike(term.trim().toLowerCase(Locale.ROOT)) + "%";
        return (root, query, cb) -> cb.or(Arrays.stream(attributes)
                .map(attribute -> cb.like(cb.lower(root.get(attribute)), pattern, LIKE_ESCAPE))
                .toArray(Predicate[]::new));
    }

    /** Case-insensitive equality on a string attribute. */
    public static <T> Specification<T> equalsIgnoreCase(String attribute, String value) {
        if (isBlank(value)) {
            return null;
        }
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return (root, query, cb) -> cb.equal(cb.lower(root.get(attribute)), normalized);
    }

    /** Equality on an attribute of an associated entity, e.g. {@code university.id}. */
    public static <T> Specification<T> joinedIdEquals(String association, Long id) {
        if (id == null) {
            return null;
        }
        return (root, query, cb) -> cb.equal(root.get(association).get("id"), id);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
