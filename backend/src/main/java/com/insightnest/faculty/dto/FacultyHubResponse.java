package com.insightnest.faculty.dto;

import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.research.dto.ResearchProjectResponse;

import java.util.List;

public record FacultyHubResponse(
        Long userId,
        String fullName,
        String institution,
        List<String> labs,
        FacultyProfileResponse profile,
        List<ResearchProjectResponse> projects,
        List<FacultyMaterialResponse> materials,
        GateStatusResponse gateStatus,
        boolean geminiConfigured,
        ScholarlyProfileDto scholarlyProfile
) {
}
