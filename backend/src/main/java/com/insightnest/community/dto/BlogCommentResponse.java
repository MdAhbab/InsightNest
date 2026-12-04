package com.insightnest.community.dto;

import com.insightnest.community.BlogComment;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;

public record BlogCommentResponse(
        Long id,
        Long postId,
        UserSummary author,
        String body,
        Instant createdAt
) {
    public static BlogCommentResponse from(BlogComment comment) {
        if (comment == null) {
            return null;
        }
        return new BlogCommentResponse(
                comment.getId(),
                comment.getPost() != null ? comment.getPost().getId() : null,
                UserSummary.from(comment.getAuthor()),
                comment.getBody(),
                comment.getCreatedAt()
        );
    }
}
