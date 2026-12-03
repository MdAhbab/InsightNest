package com.insightnest.faculty.dto;

import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.research.dto.ResearchProjectResponse;

import java.util.List;

public record FacultyDirectoryItemResponse(
        Long userId,
        String fullName,
        String institution,
        List<String> labs,
        FacultyProfileResponse profile,
        List<ResearchProjectResponse> projects,
        int totalMaterialsCount,
        int requiredMaterialsCount,
        int readRequiredCount,
        boolean dmUnlocked,
        boolean authenticatedView,
        ScholarlyProfileDto scholarlyProfile
) {
}
