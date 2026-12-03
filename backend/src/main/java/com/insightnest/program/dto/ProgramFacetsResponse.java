package com.insightnest.program.dto;

import java.util.List;

/** Distinct filter values present in the live catalogue, so the UI never offers a dead option. */
public record ProgramFacetsResponse(List<String> types, List<String> departments, List<String> countries) {
    public ProgramFacetsResponse(List<String> types, List<String> departments) {
        this(types, departments, List.of());
    }
}
