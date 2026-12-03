package com.insightnest.community;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.community.dto.BlogCommentRequest;
import com.insightnest.community.dto.BlogCommentResponse;
import com.insightnest.community.dto.BlogLikeToggleResponse;
import com.insightnest.community.dto.BlogPostRequest;
import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.community.dto.CommunityNetworkResponse;
import com.insightnest.community.dto.FollowStatusResponse;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.notification.NotificationService;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CommunityServiceTest {

    @Mock
    private BlogPostRepository blogPostRepository;
    @Mock
    private BlogCommentRepository blogCommentRepository;
    @Mock
    private BlogLikeRepository blogLikeRepository;
    @Mock
    private UserFollowRepository userFollowRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private FacultyProfileRepository facultyProfileRepository;
    @Mock
    private LearnerProfileRepository learnerProfileRepository;
    @Mock
    private ResearchProjectRepository researchProjectRepository;
    @Mock
    private FundingCampaignRepository fundingCampaignRepository;
    @Mock
    private UserService userService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private CommunityService service;

    @BeforeEach
    void setUp() {
        service = new CommunityService(
                blogPostRepository,
                blogCommentRepository,
                blogLikeRepository,
                userFollowRepository,
                userRepository,
                facultyProfileRepository,
                learnerProfileRepository,
                researchProjectRepository,
                fundingCampaignRepository,
                userService,
                notificationService,
                eventPublisher
        );
    }

    private User makeUser(Long id, String name, Role role) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName(name);
        u.setEmail(name.toLowerCase().replace(" ", ".") + "@example.com");
        u.setRoles(Set.of(role));
        return u;
    }

    @Test
    void createBlogComputesReadMinutesAndNormalizesTags() {
        User author = makeUser(10L, "Dr. Tasnim", Role.FACULTY);
        when(userService.getCurrentUser()).thenReturn(author);
        when(blogPostRepository.save(any(BlogPost.class))).thenAnswer(inv -> {
            BlogPost p = inv.getArgument(0);
            ReflectionTestUtils.setField(p, "id", 42L);
            return p;
        });
        when(userFollowRepository.countByTargetId(10L)).thenReturn(7L);

        // ~420 words -> ceil(420/200) = 3 minutes
        String body = "reproducible benchmark evaluation ".repeat(140);
        BlogPostRequest req = new BlogPostRequest();
        req.setTitle("Bangla Academic Benchmarks");
        req.setSummary("Designing leakage-free evaluation splits.");
        req.setBodyMarkdown(body);
        req.setCategory(BlogCategory.METHODOLOGY);
        req.setTags("nlp, bangla, nlp, datasets");
        req.setInstitution("SUST");

        BlogPostResponse resp = service.createBlog(req);
        assertEquals(3, resp.readMinutes());
        assertEquals(List.of("nlp", "bangla", "datasets"), resp.tags());
        assertEquals(7L, resp.authorFollowerCount());
        assertEquals(BlogCategory.METHODOLOGY, resp.category());
        verify(eventPublisher).publishEvent(any(AuditEvent.class));
    }

    @Test
    void toggleLikeAddsAndRemovesLikeAccurately() {
        User user = makeUser(5L, "Nusrat Jahan", Role.LEARNER);
        BlogPost post = new BlogPost();
        ReflectionTestUtils.setField(post, "id", 11L);
        post.setTitle("Field Notes");
        post.setLikesCount(2);

        when(userService.getCurrentUser()).thenReturn(user);
        when(blogPostRepository.findById(11L)).thenReturn(Optional.of(post));
        when(blogLikeRepository.findByPostIdAndUserId(11L, 5L)).thenReturn(Optional.empty());
        when(blogPostRepository.save(any(BlogPost.class))).thenAnswer(inv -> inv.getArgument(0));

        BlogLikeToggleResponse likedResp = service.toggleLike(11L);
        assertTrue(likedResp.liked());
        assertEquals(3, likedResp.likesCount());
        verify(blogLikeRepository).save(any(BlogLike.class));

        BlogLike existing = new BlogLike();
        existing.setPost(post);
        existing.setUser(user);
        when(blogLikeRepository.findByPostIdAndUserId(11L, 5L)).thenReturn(Optional.of(existing));

        BlogLikeToggleResponse unlikedResp = service.toggleLike(11L);
        assertFalse(unlikedResp.liked());
        assertEquals(2, unlikedResp.likesCount());
        verify(blogLikeRepository).delete(existing);
    }

    @Test
    void addCommentIncrementsCountAndNotifiesAuthor() {
        User author = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        User commenter = makeUser(15L, "Rafiul Islam", Role.LEARNER);
        BlogPost post = new BlogPost();
        ReflectionTestUtils.setField(post, "id", 9L);
        post.setTitle("Monsoon Sensor Calibration");
        post.setAuthor(author);
        post.setCommentsCount(1);

        when(userService.getCurrentUser()).thenReturn(commenter);
        when(blogPostRepository.findById(9L)).thenReturn(Optional.of(post));
        when(blogCommentRepository.save(any(BlogComment.class))).thenAnswer(inv -> {
            BlogComment c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 77L);
            return c;
        });

        BlogCommentRequest req = new BlogCommentRequest();
        req.setBody("Great breakdown of burst median filtering!");

        BlogCommentResponse resp = service.addComment(9L, req);
        assertEquals(2, post.getCommentsCount());
        assertEquals("Great breakdown of burst median filtering!", resp.body());
        verify(notificationService).notify(eq(author), eq("New comment on your research note"), contains("Rafiul Islam"));
    }

    @Test
    void followRejectsSelfAndTogglesFollowCount() {
        User learner = makeUser(2L, "Nusrat", Role.LEARNER);
        User faculty = makeUser(8L, "Dr. Sabina", Role.FACULTY);

        when(userService.getCurrentUser()).thenReturn(learner);

        ApiException selfEx = assertThrows(ApiException.class, () -> service.followUser(2L));
        assertEquals(HttpStatus.BAD_REQUEST, selfEx.getStatus());

        when(userRepository.findById(8L)).thenReturn(Optional.of(faculty));
        when(userFollowRepository.existsByFollowerIdAndTargetId(2L, 8L)).thenReturn(false);
        when(userFollowRepository.countByTargetId(8L)).thenReturn(4L);

        FollowStatusResponse followed = service.followUser(8L);
        assertTrue(followed.following());
        assertEquals(4L, followed.followerCount());
        verify(userFollowRepository).save(any(UserFollow.class));

        UserFollow existingFollow = new UserFollow();
        existingFollow.setFollower(learner);
        existingFollow.setTarget(faculty);
        when(userRepository.existsById(8L)).thenReturn(true);
        when(userFollowRepository.findByFollowerIdAndTargetId(2L, 8L)).thenReturn(Optional.of(existingFollow));
        when(userFollowRepository.countByTargetId(8L)).thenReturn(3L);

        FollowStatusResponse unfollowed = service.unfollowUser(8L);
        assertFalse(unfollowed.following());
        assertEquals(3L, unfollowed.followerCount());
        verify(userFollowRepository).delete(existingFollow);
    }

    @Test
    void getNetworkBuildsSuggestedPeopleAndActiveCircles() {
        User learner = makeUser(1L, "Nusrat Jahan", Role.LEARNER);
        User faculty = makeUser(2L, "Dr. Farhan Rahman", Role.FACULTY);

        FacultyProfile fp = new FacultyProfile();
        fp.setUser(faculty);
        fp.setExpertise("Hydrological Modeling & Climate ML");
        fp.setDepartment("Civil & Water Engineering, BUET");

        UserFollow follow = new UserFollow();
        follow.setFollower(learner);
        follow.setTarget(faculty);

        when(userService.findCurrentUser()).thenReturn(Optional.of(learner));
        when(userFollowRepository.findByFollowerId(1L)).thenReturn(List.of(follow));
        when(userFollowRepository.countByFollowerId(1L)).thenReturn(1L);
        when(userFollowRepository.countByTargetId(1L)).thenReturn(2L);
        when(userFollowRepository.countByTargetId(2L)).thenReturn(5L);
        when(userRepository.findActiveUsers()).thenReturn(List.of(learner, faculty));
        when(facultyProfileRepository.findAll()).thenReturn(List.of(fp));
        when(learnerProfileRepository.findAll()).thenReturn(List.of());
        when(researchProjectRepository.findAll()).thenReturn(List.of());
        when(blogPostRepository.findAll()).thenReturn(List.of());

        CommunityNetworkResponse network = service.getNetwork();
        assertEquals(1L, network.followingCount());
        assertEquals(2L, network.followerCount());
        assertEquals(1, network.suggestedPeople().size());
        assertEquals("Dr. Farhan Rahman", network.suggestedPeople().get(0).fullName());
        assertTrue(network.suggestedPeople().get(0).following());
        assertTrue(network.suggestedPeople().get(0).openToCollaborate());
        assertFalse(network.activeCircles().isEmpty());
    }
}
