package com.insightnest.messaging.dto;

import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.messaging.Conversation;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;

public record ConversationSummaryResponse(
        Long id,
        String subject,
        UserSummary initiator,
        UserSummary recipient,
        UserSummary otherParty,
        long unreadCount,
        Instant createdAt,
        Instant lastMessageAt,
        String lastPreview,
        CandidateReadinessDto candidateReadiness,
        FacultyInboxPriorityDto facultyPriority
) {
    public static ConversationSummaryResponse from(Conversation conversation,
                                                   long unreadCount,
                                                   String lastPreview,
                                                   boolean currentUserIsInitiator) {
        return from(conversation, unreadCount, lastPreview, currentUserIsInitiator, null, null);
    }

    public static ConversationSummaryResponse from(Conversation conversation,
                                                   long unreadCount,
                                                   String lastPreview,
                                                   boolean currentUserIsInitiator,
                                                   CandidateReadinessDto candidateReadiness,
                                                   FacultyInboxPriorityDto facultyPriority) {
        UserSummary otherParty = currentUserIsInitiator
                ? UserSummary.from(conversation.getRecipient())
                : UserSummary.from(conversation.getInitiator());
        return new ConversationSummaryResponse(
                conversation.getId(),
                conversation.getSubject(),
                UserSummary.from(conversation.getInitiator()),
                UserSummary.from(conversation.getRecipient()),
                otherParty,
                unreadCount,
                conversation.getCreatedAt(),
                conversation.getLastMessageAt(),
                lastPreview,
                candidateReadiness,
                facultyPriority
        );
    }
}
