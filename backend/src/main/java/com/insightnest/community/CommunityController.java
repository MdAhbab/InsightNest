package com.insightnest.community;

import com.insightnest.community.dto.CommunityNetworkResponse;
import com.insightnest.community.dto.FollowStatusResponse;
import com.insightnest.community.dto.UserNetworkResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/community")
public class CommunityController {

    private final CommunityService communityService;

    public CommunityController(CommunityService communityService) {
        this.communityService = communityService;
    }

    @PostMapping("/follow/{userId}")
    @PreAuthorize("isAuthenticated()")
    public FollowStatusResponse followUser(@PathVariable Long userId) {
        return communityService.followUser(userId);
    }

    @DeleteMapping("/follow/{userId}")
    @PreAuthorize("isAuthenticated()")
    public FollowStatusResponse unfollowUser(@PathVariable Long userId) {
        return communityService.unfollowUser(userId);
    }

    @GetMapping("/network")
    public CommunityNetworkResponse getNetwork() {
        return communityService.getNetwork();
    }

    @GetMapping("/users/{id}/network")
    public UserNetworkResponse getUserNetwork(@PathVariable Long id) {
        return communityService.getUserNetwork(id);
    }
}
