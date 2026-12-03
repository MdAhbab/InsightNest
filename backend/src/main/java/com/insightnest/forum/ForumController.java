package com.insightnest.forum;

import com.insightnest.forum.dto.CommentRequest;
import com.insightnest.forum.dto.CommentResponse;
import com.insightnest.forum.dto.ThreadRequest;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.forum.dto.UpvoteResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/forums")
public class ForumController {
    private final ForumQaService forumQaService;

    public ForumController(ForumQaService forumQaService) {
        this.forumQaService = forumQaService;
    }

    @GetMapping("/threads")
    public Page<ThreadResponse> listThreads(
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return forumQaService.listThreads(pageable);
    }

    @GetMapping("/threads/{id}")
    public ThreadResponse getThread(@PathVariable Long id) {
        return forumQaService.getThread(id);
    }

    @PostMapping("/threads")
    @PreAuthorize("isAuthenticated()")
    public ThreadResponse createThread(@Valid @RequestBody ThreadRequest request) {
        return forumQaService.createThread(request);
    }

    @GetMapping("/threads/{id}/comments")
    public List<CommentResponse> listComments(@PathVariable Long id) {
        return forumQaService.listComments(id);
    }

    @PostMapping("/threads/{id}/comments")
    @PreAuthorize("isAuthenticated()")
    public CommentResponse addComment(@PathVariable Long id, @Valid @RequestBody CommentRequest request) {
        return forumQaService.addComment(id, request);
    }

    @PostMapping("/threads/{id}/upvote")
    @PreAuthorize("isAuthenticated()")
    public UpvoteResponse toggleUpvote(@PathVariable Long id) {
        return forumQaService.toggleUpvote(id);
    }

    @PatchMapping("/threads/{threadId}/comments/{commentId}/accept")
    @PreAuthorize("isAuthenticated()")
    public ThreadResponse toggleAcceptedAnswer(@PathVariable Long threadId, @PathVariable Long commentId) {
        return forumQaService.toggleAcceptedAnswer(threadId, commentId);
    }
}
