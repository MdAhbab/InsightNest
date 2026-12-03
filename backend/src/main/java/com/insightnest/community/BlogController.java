package com.insightnest.community;

import com.insightnest.community.dto.BlogCommentRequest;
import com.insightnest.community.dto.BlogCommentResponse;
import com.insightnest.community.dto.BlogLikeToggleResponse;
import com.insightnest.community.dto.BlogPostRequest;
import com.insightnest.community.dto.BlogPostResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/blogs")
public class BlogController {

    private final CommunityService communityService;

    public BlogController(CommunityService communityService) {
        this.communityService = communityService;
    }

    @GetMapping
    public List<BlogPostResponse> listBlogs(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String tag
    ) {
        return communityService.listBlogs(q, category, tag);
    }

    @GetMapping("/{id}")
    public BlogPostResponse getBlog(@PathVariable Long id) {
        return communityService.getBlog(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public BlogPostResponse createBlog(@Valid @RequestBody BlogPostRequest request) {
        return communityService.createBlog(request);
    }

    @PostMapping("/{id}/like")
    @PreAuthorize("isAuthenticated()")
    public BlogLikeToggleResponse toggleLike(@PathVariable Long id) {
        return communityService.toggleLike(id);
    }

    @GetMapping("/{id}/comments")
    public List<BlogCommentResponse> listComments(@PathVariable Long id) {
        return communityService.listComments(id);
    }

    @PostMapping("/{id}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public BlogCommentResponse addComment(
            @PathVariable Long id,
            @Valid @RequestBody BlogCommentRequest request
    ) {
        return communityService.addComment(id, request);
    }
}
