package com.insightnest.community.dto;

import com.insightnest.community.BlogCategory;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;
import java.util.List;

public record BlogPostResponse(
        Long id,
        String title,
        String summary,
        String bodyMarkdown,
        BlogCategory category,
        List<String> tags,
        int readMinutes,
        UserSummary author,
        long authorFollowerCount,
        String institution,
        Long linkedProjectId,
        String linkedProjectTitle,
        Long linkedCampaignId,
        String linkedCampaignTitle,
        int likesCount,
        int commentsCount,
        boolean likedByMe,
        boolean followingAuthor,
        Instant createdAt,
        Instant updatedAt
) {
}
