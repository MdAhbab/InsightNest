package com.insightnest.forum;

import com.insightnest.common.Specs;
import com.insightnest.exception.ApiException;
import com.insightnest.forum.dto.CommentRequest;
import com.insightnest.forum.dto.CommentResponse;
import com.insightnest.forum.dto.ThreadRequest;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.forum.dto.UpvoteResponse;
import com.insightnest.notification.NotificationService;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Service
public class ForumQaService {
    private static final int MAX_TAGS_LENGTH = 500;
    private static final int MAX_PAGE_SIZE = 100;
    private static final int DEFAULT_PAGE_SIZE = 20;

    private final ForumThreadRepository threadRepository;
    private final ForumCommentRepository commentRepository;
    private final ForumThreadUpvoteRepository upvoteRepository;
    private final UserService userService;
    private final NotificationService notificationService;

    public ForumQaService(ForumThreadRepository threadRepository,
                          ForumCommentRepository commentRepository,
                          ForumThreadUpvoteRepository upvoteRepository,
                          UserService userService) {
        this(threadRepository, commentRepository, upvoteRepository, userService, null);
    }

    @Autowired
    public ForumQaService(ForumThreadRepository threadRepository,
                          ForumCommentRepository commentRepository,
                          ForumThreadUpvoteRepository upvoteRepository,
                          UserService userService,
                          NotificationService notificationService) {
        this.threadRepository = threadRepository;
        this.commentRepository = commentRepository;
        this.upvoteRepository = upvoteRepository;
        this.userService = userService;
        this.notificationService = notificationService;
    }

    @Transactional(readOnly = true)
    public Page<ThreadResponse> listThreads(Pageable pageable) {
        return listThreads(null, null, null, null, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<ThreadResponse> listThreads(
            String q,
            String category,
            String tag,
            String status,
            String sortParam,
            Pageable pageable
    ) {
        Pageable effectivePageable = resolveSort(sortParam, pageable);
        String cleanCategory = (category != null && "ALL".equalsIgnoreCase(category.trim())) ? null : category;
        String cleanStatus = status != null ? status.trim().toUpperCase(Locale.ROOT) : "";

        String cleanedTag = tag != null ? tag.trim().replaceAll("^#+", "").trim() : "";
        Specification<ForumThread> tagSpec = cleanedTag.isEmpty() ? null
                : (root, query, cb) -> cb.like(
                cb.lower(root.get("tags")),
                "%" + escapeLike(cleanedTag.toLowerCase(Locale.ROOT)) + "%",
                '\\'
        );

        Specification<ForumThread> statusSpec = switch (cleanStatus) {
            case "SOLVED", "ANSWERED" -> (root, query, cb) -> cb.isNotNull(root.get("acceptedCommentId"));
            case "OPEN", "UNANSWERED" -> (root, query, cb) -> cb.isNull(root.get("acceptedCommentId"));
            default -> null;
        };

        boolean hasFilter = (q != null && !q.isBlank())
                || (cleanCategory != null && !cleanCategory.isBlank())
                || tagSpec != null
                || statusSpec != null;

        Page<ForumThread> threads;
        if (!hasFilter) {
            threads = threadRepository.findAll(effectivePageable);
        } else {
            Specification<ForumThread> spec = Specification.allOf(Arrays.asList(
                    Specs.containsAny(q, "title", "body", "tags", "category"),
                    Specs.equalsIgnoreCase("category", cleanCategory),
                    tagSpec,
                    statusSpec
            ));
            threads = threadRepository.findAll(spec, effectivePageable);
        }

        Optional<User> currentUser = userService.findCurrentUser();
        Set<Long> upvotedIds = Collections.emptySet();
        if (currentUser.isPresent() && currentUser.get().getId() != null && !threads.isEmpty()) {
            List<Long> threadIds = threads.getContent().stream()
                    .map(ForumThread::getId)
                    .filter(id -> id != null)
                    .toList();
            if (!threadIds.isEmpty()) {
                upvotedIds = upvoteRepository.findUpvotedThreadIds(currentUser.get().getId(), threadIds);
            }
        }
        Set<Long> finalUpvotedIds = upvotedIds;
        return threads.map(t -> ThreadResponse.from(
                t,
                commentRepository.countByThreadId(t.getId()),
                commentRepository.findLastReplyAt(t.getId()),
                t.getId() != null && finalUpvotedIds.contains(t.getId())
        ));
    }

    private Pageable resolveSort(String sortParam, Pageable pageable) {
        Sort customSort = null;
        if (sortParam != null && !sortParam.isBlank()) {
            String key = sortParam.trim().toLowerCase(Locale.ROOT);
            customSort = switch (key) {
                case "upvotes", "popular", "top" -> Sort.by(Sort.Order.desc("upvoteCount"), Sort.Order.desc("createdAt"));
                case "oldest" -> Sort.by(Sort.Order.asc("createdAt"));
                case "newest", "recent" -> Sort.by(Sort.Order.desc("createdAt"));
                default -> null;
            };
        }
        if (pageable == null || pageable.isUnpaged()) {
            Sort fallbackSort = customSort != null ? customSort : Sort.by(Sort.Order.desc("createdAt"));
            return PageRequest.of(0, DEFAULT_PAGE_SIZE, fallbackSort);
        }
        int page = Math.max(0, pageable.getPageNumber());
        int rawSize = pageable.getPageSize();
        int size = rawSize <= 0 ? DEFAULT_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, rawSize);
        if (customSort != null) {
            return PageRequest.of(page, size, customSort);
        }
        if (page != pageable.getPageNumber() || size != rawSize) {
            return PageRequest.of(page, size, pageable.getSort());
        }
        return pageable;
    }

    @Transactional(readOnly = true)
    public ThreadResponse getThread(Long id) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        ForumThread thread = threadRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));
        boolean upvotedByMe = userService.findCurrentUser()
                .map(User::getId)
                .filter(userId -> userId != null)
                .map(userId -> upvoteRepository.existsByThreadIdAndUserId(id, userId))
                .orElse(false);
        return ThreadResponse.from(
                thread,
                commentRepository.countByThreadId(id),
                commentRepository.findLastReplyAt(id),
                upvotedByMe
        );
    }

    @Transactional
    public ThreadResponse createThread(ThreadRequest request) {
        User user = userService.getCurrentUser();
        ForumThread thread = new ForumThread();
        thread.setTitle(request.getTitle().trim());
        thread.setBody(request.getBody().trim());
        thread.setCategory(request.getCategory() != null && !request.getCategory().isBlank()
                ? request.getCategory().trim()
                : null);
        thread.setTags(normalizeTags(request.getTags()));
        thread.setUpvoteCount(0);
        thread.setAuthor(user);
        return ThreadResponse.from(threadRepository.save(thread));
    }

    @Transactional
    public ThreadResponse updateThread(Long id, ThreadRequest request) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));
        boolean isAuthor = isSameUser(thread.getAuthor(), user);
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the thread author or an admin can edit this thread");
        }
        thread.setTitle(request.getTitle().trim());
        thread.setBody(request.getBody().trim());
        thread.setCategory(request.getCategory() != null && !request.getCategory().isBlank()
                ? request.getCategory().trim()
                : null);
        thread.setTags(normalizeTags(request.getTags()));
        ForumThread saved = threadRepository.save(thread);
        boolean upvotedByMe = user.getId() != null && upvoteRepository.existsByThreadIdAndUserId(id, user.getId());
        return ThreadResponse.from(
                saved,
                commentRepository.countByThreadId(id),
                commentRepository.findLastReplyAt(id),
                upvotedByMe
        );
    }

    @Transactional
    public void deleteThread(Long id) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));
        boolean isAuthor = isSameUser(thread.getAuthor(), user);
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the thread author or an admin can delete this thread");
        }
        thread.setAcceptedCommentId(null);
        threadRepository.save(thread);
        upvoteRepository.deleteByThreadId(id);
        commentRepository.deleteByThreadId(id);
        threadRepository.delete(thread);
    }

    @Transactional(readOnly = true)
    public List<CommentResponse> listComments(Long threadId) {
        if (threadId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        return commentRepository.findByThreadIdOrderByCreatedAtAsc(threadId).stream()
                .map(CommentResponse::from)
                .toList();
    }

    @Transactional
    public CommentResponse addComment(Long threadId, CommentRequest request) {
        if (threadId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(threadId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));
        ForumComment comment = new ForumComment();
        comment.setThread(thread);
        comment.setBody(request.getBody().trim());
        comment.setAuthor(user);
        ForumComment saved = commentRepository.save(comment);

        if (notificationService != null
                && thread.getAuthor() != null
                && thread.getAuthor().getId() != null
                && !isSameUser(thread.getAuthor(), user)) {
            notificationService.notify(
                    thread.getAuthor(),
                    "New reply on your forum thread",
                    user.getFullName() + " replied to \"" + thread.getTitle() + "\"."
            );
        }
        return CommentResponse.from(saved);
    }

    @Transactional
    public void deleteComment(Long threadId, Long commentId) {
        if (threadId == null || commentId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id and comment id are required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(threadId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));
        ForumComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Comment not found"));
        if (comment.getThread() == null || !threadId.equals(comment.getThread().getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Comment does not belong to this thread");
        }
        boolean isCommentAuthor = isSameUser(comment.getAuthor(), user);
        boolean isThreadAuthor = isSameUser(thread.getAuthor(), user);
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isCommentAuthor && !isThreadAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not allowed to delete this comment");
        }
        if (commentId.equals(thread.getAcceptedCommentId())) {
            thread.setAcceptedCommentId(null);
            threadRepository.save(thread);
        }
        commentRepository.delete(comment);
    }

    @Transactional
    public UpvoteResponse toggleUpvote(Long threadId) {
        if (threadId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id is required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(threadId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));

        Optional<ForumThreadUpvote> existing = upvoteRepository.findByThreadIdAndUserId(threadId, user.getId());
        boolean upvoted;
        if (existing.isPresent()) {
            upvoteRepository.delete(existing.get());
            thread.setUpvoteCount(Math.max(0, thread.getUpvoteCount() - 1));
            upvoted = false;
        } else {
            upvoteRepository.save(new ForumThreadUpvote(thread, user));
            thread.setUpvoteCount(thread.getUpvoteCount() + 1);
            upvoted = true;
        }
        ForumThread saved = threadRepository.save(thread);
        return new UpvoteResponse(upvoted, saved.getUpvoteCount());
    }

    @Transactional
    public ThreadResponse toggleAcceptedAnswer(Long threadId, Long commentId) {
        if (threadId == null || commentId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Thread id and comment id are required");
        }
        User user = userService.getCurrentUser();
        ForumThread thread = threadRepository.findById(threadId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Thread not found"));

        if (!canAcceptAnswer(thread, user)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Only the thread author, faculty, or an admin can accept an answer");
        }

        ForumComment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Comment not found"));
        if (comment.getThread() == null || !threadId.equals(comment.getThread().getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Comment does not belong to this thread");
        }

        boolean newlyAccepted = false;
        if (commentId.equals(thread.getAcceptedCommentId())) {
            thread.setAcceptedCommentId(null);
        } else {
            thread.setAcceptedCommentId(commentId);
            newlyAccepted = true;
        }
        ForumThread saved = threadRepository.save(thread);

        if (newlyAccepted
                && notificationService != null
                && comment.getAuthor() != null
                && comment.getAuthor().getId() != null
                && !isSameUser(comment.getAuthor(), user)) {
            notificationService.notify(
                    comment.getAuthor(),
                    "Your reply was marked as the accepted answer",
                    "Your answer on \"" + thread.getTitle() + "\" was accepted as the solution."
            );
        }

        Long resolvedThreadId = saved.getId() != null ? saved.getId() : threadId;
        boolean upvotedByMe = user.getId() != null
                && upvoteRepository.existsByThreadIdAndUserId(resolvedThreadId, user.getId());
        return ThreadResponse.from(
                saved,
                commentRepository.countByThreadId(resolvedThreadId),
                commentRepository.findLastReplyAt(resolvedThreadId),
                upvotedByMe
        );
    }

    static boolean canAcceptAnswer(ForumThread thread, User user) {
        if (thread == null || user == null) {
            return false;
        }
        boolean isAuthor = isSameUser(thread.getAuthor(), user);
        boolean isPrivileged = user.getRoles() != null
                && (user.getRoles().contains(Role.FACULTY) || user.getRoles().contains(Role.ADMIN));
        return isAuthor || isPrivileged;
    }

    private static boolean isSameUser(User a, User b) {
        return a != null && b != null && a.getId() != null && a.getId().equals(b.getId());
    }

    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    static String normalizeTags(String rawTags) {
        if (rawTags == null || rawTags.isBlank()) {
            return null;
        }
        Map<String, String> unique = new LinkedHashMap<>();
        for (String part : rawTags.split(",")) {
            String cleaned = part.trim().replaceAll("^#+", "").trim();
            if (!cleaned.isEmpty()) {
                unique.putIfAbsent(cleaned.toLowerCase(Locale.ROOT), cleaned);
            }
        }
        if (unique.isEmpty()) {
            return null;
        }
        String joined = String.join(", ", unique.values());
        return joined.length() <= MAX_TAGS_LENGTH ? joined : joined.substring(0, MAX_TAGS_LENGTH);
    }
}
