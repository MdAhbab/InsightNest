package com.insightnest.messaging;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.common.events.NewMessageEvent;
import com.insightnest.community.UserFollowRepository;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyGateService;
import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.faculty.dto.GateStatusResponse;
import com.insightnest.messaging.dto.ConversationSummaryResponse;
import com.insightnest.messaging.dto.ConversationThreadResponse;
import com.insightnest.messaging.dto.MessageResponse;
import com.insightnest.messaging.dto.NewConversationRequest;
import com.insightnest.messaging.dto.ReplyRequest;
import com.insightnest.profile.ProfileService;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import com.insightnest.user.dto.UserSummary;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@Service
public class MessagingService {
    private final ConversationRepository conversationRepository;
    private final ConversationMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;
    private final FacultyGateService facultyGateService;
    private final ProfileService profileService;
    private final UserFollowRepository userFollowRepository;

    public MessagingService(ConversationRepository conversationRepository,
                            ConversationMessageRepository messageRepository,
                            UserRepository userRepository,
                            UserService userService,
                            ApplicationEventPublisher eventPublisher,
                            FacultyGateService facultyGateService) {
        this(conversationRepository, messageRepository, userRepository, userService,
                eventPublisher, facultyGateService, null, null);
    }

    @Autowired
    public MessagingService(ConversationRepository conversationRepository,
                            ConversationMessageRepository messageRepository,
                            UserRepository userRepository,
                            UserService userService,
                            ApplicationEventPublisher eventPublisher,
                            FacultyGateService facultyGateService,
                            ProfileService profileService,
                            UserFollowRepository userFollowRepository) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
        this.facultyGateService = facultyGateService;
        this.profileService = profileService;
        this.userFollowRepository = userFollowRepository;
    }

    @Transactional(readOnly = true)
    public Page<ConversationSummaryResponse> listMyConversations(Pageable pageable) {
        return listMyConversations(pageable, "ALL");
    }

    @Transactional(readOnly = true)
    public Page<ConversationSummaryResponse> listMyConversations(Pageable pageable, String filter) {
        User me = userService.getCurrentUser();
        Pageable effectivePageable = pageable != null ? pageable : PageRequest.of(0, 20);
        String normalizedFilter = filter == null ? "ALL" : filter.trim().toUpperCase(Locale.ROOT);
        boolean viewerIsFaculty = me.getRoles() != null && me.getRoles().contains(Role.FACULTY);

        List<Conversation> conversations = conversationRepository.findAllByParticipant(me);
        if ((conversations == null || conversations.isEmpty())) {
            Page<Conversation> fallbackPage = conversationRepository.findByParticipant(me, effectivePageable);
            if (fallbackPage != null && !fallbackPage.isEmpty()) {
                conversations = fallbackPage.getContent();
            } else if (conversations == null) {
                conversations = List.of();
            }
        }

        List<ConversationSummaryResponse> summaries = new ArrayList<>(conversations.size());
        for (Conversation conv : conversations) {
            boolean isInitiator = conv.getInitiator() != null
                    && conv.getInitiator().getId() != null
                    && conv.getInitiator().getId().equals(me.getId());
            long unread = messageRepository.countUnreadForUser(conv, me);
            List<ConversationMessage> lastMsgs = messageRepository.findLastMessage(conv, PageRequest.of(0, 1));
            String preview = (lastMsgs == null || lastMsgs.isEmpty() || lastMsgs.get(0).getBody() == null)
                    ? ""
                    : lastMsgs.get(0).getBody();
            if (preview.length() > 100) {
                preview = preview.substring(0, 100) + "...";
            }

            ThreadFacultyContext ctx = resolveFacultyCandidatePair(conv);
            CandidateReadinessDto readiness = null;
            FacultyInboxPriorityDto priority = null;
            if (viewerIsFaculty
                    && ctx != null
                    && me.getId() != null
                    && me.getId().equals(ctx.faculty().getId())) {
                readiness = facultyGateService.buildCandidateReadiness(
                        ctx.candidate(),
                        ctx.faculty(),
                        conv.getInterviewSessionId()
                );
                priority = facultyGateService.buildFacultyInboxPriority(
                        ctx.candidate(),
                        ctx.faculty(),
                        me,
                        conv.getInterviewSessionId()
                );
            }

            summaries.add(ConversationSummaryResponse.from(conv, unread, preview, isInitiator, readiness, priority));
        }

        List<ConversationSummaryResponse> filtered = summaries.stream()
                .filter(c -> {
                    if ("PRIORITY".equals(normalizedFilter)) {
                        return c.facultyPriority() != null && c.facultyPriority().priorityQualified();
                    }
                    if ("UNREAD".equals(normalizedFilter)) {
                        return c.unreadCount() > 0;
                    }
                    return true;
                })
                .collect(Collectors.toCollection(ArrayList::new));

        if (viewerIsFaculty) {
            filtered.sort(Comparator
                    .comparing((ConversationSummaryResponse c) ->
                            c.facultyPriority() != null && c.facultyPriority().priorityQualified(), Comparator.reverseOrder())
                    .thenComparing(c -> c.unreadCount() > 0, Comparator.reverseOrder())
                    .thenComparingInt(c -> c.facultyPriority() != null ? -c.facultyPriority().priorityScore() : 0)
                    .thenComparing(ConversationSummaryResponse::lastMessageAt, Comparator.nullsLast(Comparator.reverseOrder())));
        } else {
            filtered.sort(Comparator.comparing(
                    ConversationSummaryResponse::lastMessageAt,
                    Comparator.nullsLast(Comparator.reverseOrder())
            ));
        }

        if (effectivePageable.isUnpaged()) {
            return new PageImpl<>(filtered, effectivePageable, filtered.size());
        }
        int start = (int) Math.min(filtered.size(), effectivePageable.getOffset());
        int end = Math.min(filtered.size(), start + effectivePageable.getPageSize());
        return new PageImpl<>(filtered.subList(start, end), effectivePageable, filtered.size());
    }

    @Transactional(readOnly = true)
    public long getUnreadCount() {
        User me = userService.getCurrentUser();
        return messageRepository.countTotalUnreadForUser(me);
    }

    @Transactional
    public ConversationSummaryResponse startConversation(NewConversationRequest request) {
        User me = userService.getCurrentUser();
        // Resolve recipient: exactly one of recipientId / recipientEmail must be provided
        if (request.getRecipientId() == null && (request.getRecipientEmail() == null || request.getRecipientEmail().isBlank())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Provide either recipientId or recipientEmail");
        }
        if (request.getRecipientId() != null && request.getRecipientEmail() != null && !request.getRecipientEmail().isBlank()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Provide only one of recipientId or recipientEmail");
        }

        User recipient;
        if (request.getRecipientId() != null) {
            recipient = userRepository.findById(request.getRecipientId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Recipient not found"));
        } else {
            recipient = userRepository.findByEmail(request.getRecipientEmail().trim().toLowerCase())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Recipient not found"));
        }

        // Enforce recipient's direct message privacy preference
        boolean senderIsAdmin = me.getRoles() != null && me.getRoles().contains(Role.ADMIN);
        if (!senderIsAdmin && profileService != null && userFollowRepository != null
                && recipient.getId() != null && me.getId() != null && !recipient.getId().equals(me.getId())) {
            UserPreferencesDto recipientPrefs = profileService.getPreferences(recipient);
            if ("FOLLOWING_ONLY".equalsIgnoreCase(recipientPrefs.allowDirectMessages())
                    && !userFollowRepository.existsByFollowerIdAndTargetId(recipient.getId(), me.getId())) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        recipient.getFullName() + " only accepts direct messages from scholars they follow.");
            }
        }

        // Prerequisite reading gate: ADMIN, FACULTY, FUNDER, and UNIVERSITY_REP bypass undergraduate reading gates.
        boolean recipientIsFaculty = recipient.getRoles() != null && recipient.getRoles().contains(Role.FACULTY);
        boolean senderExempt = facultyGateService.isExemptFromGate(me);
        if (recipientIsFaculty && !senderExempt) {
            GateStatusResponse gate = facultyGateService.checkGate(me, recipient);
            if (!gate.dmUnlocked()) {
                String unreadTitles = gate.missingMaterials().stream()
                        .map(m -> "\"" + m.title() + "\" (" + m.materialType().name().replace('_', ' ') + ")")
                        .collect(Collectors.joining(", "));
                throw new ApiException(
                        HttpStatus.FORBIDDEN,
                        "Direct messaging " + recipient.getFullName() + " is locked until you read their required prerequisite work"
                                + (gate.missingMaterials().size() == 1 ? "" : "s")
                                + " (" + gate.readCount() + "/" + gate.requiredCount() + " completed). Unread: "
                                + unreadTitles + ". Visit #/faculty/" + recipient.getId()
                                + " to read and unlock direct messaging."
                );
            }
        }

        Conversation conv = new Conversation();
        conv.setSubject(request.getSubject());
        conv.setInitiator(me);
        conv.setRecipient(recipient);
        conv.setLastMessageAt(Instant.now());
        conv.setInterviewSessionId(request.getInterviewSessionId());
        conv = conversationRepository.save(conv);

        ConversationMessage msg = new ConversationMessage();
        msg.setConversation(conv);
        msg.setSender(me);
        msg.setBody(request.getBody());
        msg.setSentAt(Instant.now());
        messageRepository.save(msg);

        // Notify recipient
        String preview = request.getBody().length() > 100 ? request.getBody().substring(0, 100) + "..." : request.getBody();
        eventPublisher.publishEvent(new NewMessageEvent(recipient, me.getFullName(), request.getSubject(), preview));
        eventPublisher.publishEvent(new AuditEvent(me, "MESSAGE_SENT", "Conversation", conv.getId(), request.getSubject()));

        return ConversationSummaryResponse.from(conv, 1L, preview, true);
    }

    @Transactional
    public ConversationThreadResponse getThread(Long conversationId) {
        User me = userService.getCurrentUser();
        Conversation conv = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Conversation not found"));
        assertParticipant(conv, me);

        // Mark incoming messages as read
        messageRepository.markReadForUser(conv, me);

        List<MessageResponse> messages = messageRepository.findByConversationOrderBySentAtAsc(conv)
                .stream().map(MessageResponse::from).toList();
        User otherParty = conv.getInitiator().getId().equals(me.getId()) ? conv.getRecipient() : conv.getInitiator();

        CandidateReadinessDto readiness = null;
        FacultyInboxPriorityDto priority = null;
        ThreadFacultyContext ctx = resolveFacultyCandidatePair(conv);
        if (ctx != null
                && me.getId() != null
                && me.getId().equals(ctx.faculty().getId())
                && me.getRoles() != null
                && me.getRoles().contains(Role.FACULTY)) {
            readiness = facultyGateService.buildCandidateReadiness(
                    ctx.candidate(),
                    ctx.faculty(),
                    conv.getInterviewSessionId()
            );
            priority = facultyGateService.buildFacultyInboxPriority(
                    ctx.candidate(),
                    ctx.faculty(),
                    me,
                    conv.getInterviewSessionId()
            );
        }

        return ConversationThreadResponse.from(conv, messages, UserSummary.from(otherParty), readiness, priority);
    }

    private ThreadFacultyContext resolveFacultyCandidatePair(Conversation conv) {
        User init = conv.getInitiator();
        User rec = conv.getRecipient();
        if (init == null || rec == null) {
            return null;
        }
        boolean initFaculty = init.getRoles() != null && init.getRoles().contains(Role.FACULTY);
        boolean recFaculty = rec.getRoles() != null && rec.getRoles().contains(Role.FACULTY);
        boolean initLearner = init.getRoles() != null && init.getRoles().contains(Role.LEARNER);
        boolean recLearner = rec.getRoles() != null && rec.getRoles().contains(Role.LEARNER);

        if (recFaculty && !initFaculty && initLearner) {
            return new ThreadFacultyContext(init, rec);
        }
        if (initFaculty && !recFaculty && recLearner) {
            return new ThreadFacultyContext(rec, init);
        }
        if (recFaculty && !initFaculty) {
            return new ThreadFacultyContext(init, rec);
        }
        if (initFaculty && !recFaculty) {
            return new ThreadFacultyContext(rec, init);
        }
        return null;
    }

    private record ThreadFacultyContext(User candidate, User faculty) {}

    @Transactional
    public MessageResponse reply(Long conversationId, ReplyRequest request) {
        User me = userService.getCurrentUser();
        Conversation conv = conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Conversation not found"));
        assertParticipant(conv, me);

        ConversationMessage msg = new ConversationMessage();
        msg.setConversation(conv);
        msg.setSender(me);
        msg.setBody(request.getBody());
        msg.setSentAt(Instant.now());
        ConversationMessage saved = messageRepository.save(msg);

        // Update conversation's lastMessageAt
        conv.setLastMessageAt(saved.getSentAt());
        conversationRepository.save(conv);

        // Notify the other party
        User otherParty = conv.getInitiator().getId().equals(me.getId()) ? conv.getRecipient() : conv.getInitiator();
        String preview = request.getBody().length() > 100 ? request.getBody().substring(0, 100) + "..." : request.getBody();
        eventPublisher.publishEvent(new NewMessageEvent(otherParty, me.getFullName(), conv.getSubject(), preview));
        eventPublisher.publishEvent(new AuditEvent(me, "MESSAGE_SENT", "Conversation", conv.getId(), conv.getSubject()));

        return MessageResponse.from(saved);
    }

    private void assertParticipant(Conversation conv, User user) {
        boolean isParticipant = conv.getInitiator().getId().equals(user.getId())
                || conv.getRecipient().getId().equals(user.getId());
        if (!isParticipant) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not a participant in this conversation");
        }
    }
}
