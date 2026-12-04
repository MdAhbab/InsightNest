package com.insightnest.community;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.community.dto.BlogCommentRequest;
import com.insightnest.community.dto.BlogCommentResponse;
import com.insightnest.community.dto.BlogLikeToggleResponse;
import com.insightnest.community.dto.BlogPostRequest;
import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.community.dto.CommunityNetworkResponse;
import com.insightnest.community.dto.FollowStatusResponse;
import com.insightnest.community.dto.UserNetworkResponse;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.notification.NotificationService;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.ProfileService;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import com.insightnest.user.dto.UserSummary;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class CommunityService {
    private static final int MAX_TAGS_LENGTH = 500;

    private final BlogPostRepository blogPostRepository;
    private final BlogCommentRepository blogCommentRepository;
    private final BlogLikeRepository blogLikeRepository;
    private final UserFollowRepository userFollowRepository;
    private final UserRepository userRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final UserService userService;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final ProfileService profileService;

    public CommunityService(
            BlogPostRepository blogPostRepository,
            BlogCommentRepository blogCommentRepository,
            BlogLikeRepository blogLikeRepository,
            UserFollowRepository userFollowRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            ResearchProjectRepository researchProjectRepository,
            FundingCampaignRepository fundingCampaignRepository,
            UserService userService,
            NotificationService notificationService,
            ApplicationEventPublisher eventPublisher
    ) {
        this(blogPostRepository, blogCommentRepository, blogLikeRepository, userFollowRepository,
                userRepository, facultyProfileRepository, learnerProfileRepository,
                researchProjectRepository, fundingCampaignRepository, userService,
                notificationService, eventPublisher, null);
    }

    @Autowired
    public CommunityService(
            BlogPostRepository blogPostRepository,
            BlogCommentRepository blogCommentRepository,
            BlogLikeRepository blogLikeRepository,
            UserFollowRepository userFollowRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            LearnerProfileRepository learnerProfileRepository,
            ResearchProjectRepository researchProjectRepository,
            FundingCampaignRepository fundingCampaignRepository,
            UserService userService,
            NotificationService notificationService,
            ApplicationEventPublisher eventPublisher,
            ProfileService profileService
    ) {
        this.blogPostRepository = blogPostRepository;
        this.blogCommentRepository = blogCommentRepository;
        this.blogLikeRepository = blogLikeRepository;
        this.userFollowRepository = userFollowRepository;
        this.userRepository = userRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.userService = userService;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.profileService = profileService;
    }

    public int computeReadMinutes(String bodyMarkdown) {
        if (bodyMarkdown == null || bodyMarkdown.isBlank()) {
            return 1;
        }
        String[] words = bodyMarkdown.trim().split("\\s+");
        return Math.max(1, (int) Math.ceil(words.length / 200.0));
    }

    @Transactional(readOnly = true)
    public List<BlogPostResponse> listBlogs(String q, String category, String tag) {
        return listBlogs(q, category, tag, null, null, null);
    }

    @Transactional(readOnly = true)
    public List<BlogPostResponse> listBlogs(String q, String category, String tag, Long authorId, Boolean followingOnly, String sort) {
        Optional<User> currentUser = userService.findCurrentUser();
        Set<Long> likedPostIds = new HashSet<>();
        Set<Long> followedUserIds = new HashSet<>();

        if (currentUser.isPresent() && currentUser.get().getId() != null) {
            Long viewerId = currentUser.get().getId();
            blogLikeRepository.findByUserId(viewerId).forEach(like -> {
                if (like.getPost() != null && like.getPost().getId() != null) {
                    likedPostIds.add(like.getPost().getId());
                }
            });
            userFollowRepository.findByFollowerId(viewerId).forEach(follow -> {
                if (follow.getTarget() != null && follow.getTarget().getId() != null) {
                    followedUserIds.add(follow.getTarget().getId());
                }
            });
        }

        String qLower = q != null ? q.trim().toLowerCase(Locale.ROOT) : "";
        String tagLower = tag != null ? tag.trim().toLowerCase(Locale.ROOT) : "";
        BlogCategory parsedCategory = parseCategory(category);
        String sortKey = sort != null ? sort.trim().toLowerCase(Locale.ROOT) : "newest";

        Comparator<BlogPost> comparator = switch (sortKey) {
            case "popular", "likes", "top" -> Comparator.comparingInt(BlogPost::getLikesCount).reversed()
                    .thenComparing(BlogPost::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()));
            case "discussed", "comments" -> Comparator.comparingInt(BlogPost::getCommentsCount).reversed()
                    .thenComparing(BlogPost::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()));
            case "oldest" -> Comparator.comparing(BlogPost::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()));
            default -> Comparator.comparing(BlogPost::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(BlogPost::getId, Comparator.nullsLast(Comparator.reverseOrder()));
        };

        List<BlogPost> filtered = blogPostRepository.findAll().stream()
                .filter(p -> parsedCategory == null || p.getCategory() == parsedCategory)
                .filter(p -> authorId == null || (p.getAuthor() != null && authorId.equals(p.getAuthor().getId())))
                .filter(p -> !Boolean.TRUE.equals(followingOnly)
                        || (p.getAuthor() != null && p.getAuthor().getId() != null && followedUserIds.contains(p.getAuthor().getId())))
                .filter(p -> tagLower.isEmpty() || parseTags(p.getTags()).stream()
                        .anyMatch(t -> t.toLowerCase(Locale.ROOT).equals(tagLower)
                                || t.toLowerCase(Locale.ROOT).contains(tagLower)))
                .filter(p -> qLower.isEmpty() || matchesBlogQuery(p, qLower))
                .sorted(comparator)
                .toList();

        Map<Long, Long> followerCountCache = new HashMap<>();
        return filtered.stream()
                .map(post -> {
                    Long postAuthorId = post.getAuthor() != null ? post.getAuthor().getId() : null;
                    long authorFollowers = postAuthorId != null
                            ? followerCountCache.computeIfAbsent(postAuthorId, userFollowRepository::countByTargetId)
                            : 0L;
                    boolean liked = post.getId() != null && likedPostIds.contains(post.getId());
                    boolean following = postAuthorId != null && followedUserIds.contains(postAuthorId);
                    return toPostResponse(post, authorFollowers, liked, following, false);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public BlogPostResponse getBlog(Long id) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        BlogPost post = blogPostRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));
        Optional<User> currentUser = userService.findCurrentUser();
        Long authorId = post.getAuthor() != null ? post.getAuthor().getId() : null;
        long authorFollowers = authorId != null ? userFollowRepository.countByTargetId(authorId) : 0L;
        boolean liked = currentUser.isPresent() && currentUser.get().getId() != null
                && blogLikeRepository.existsByPostIdAndUserId(id, currentUser.get().getId());
        boolean following = currentUser.isPresent() && currentUser.get().getId() != null && authorId != null
                && userFollowRepository.existsByFollowerIdAndTargetId(currentUser.get().getId(), authorId);
        return toPostResponse(post, authorFollowers, liked, following, true);
    }

    @Transactional
    public BlogPostResponse createBlog(BlogPostRequest request) {
        User author = userService.getCurrentUser();

        BlogPost post = new BlogPost();
        post.setTitle(request.getTitle().trim());
        post.setSummary(request.getSummary().trim());
        post.setBodyMarkdown(request.getBodyMarkdown().trim());
        post.setCategory(request.getCategory() != null ? request.getCategory() : BlogCategory.RESEARCH_NOTE);
        post.setTags(normalizeTags(request.getTags()));
        post.setReadMinutes(computeReadMinutes(request.getBodyMarkdown()));
        post.setAuthor(author);

        String institution = trimOrNull(request.getInstitution());
        if (institution == null && facultyProfileRepository != null) {
            institution = facultyProfileRepository.findByUser(author)
                    .map(FacultyProfile::getDepartment)
                    .orElse(null);
        }
        post.setInstitution(institution);
        post.setLinkedProjectId(request.getLinkedProjectId());
        post.setLinkedCampaignId(request.getLinkedCampaignId());
        post.setLikesCount(0);
        post.setCommentsCount(0);

        BlogPost saved = blogPostRepository.save(post);
        eventPublisher.publishEvent(new AuditEvent(
                author,
                "BLOG_POST_PUBLISHED",
                "BlogPost",
                saved.getId(),
                saved.getTitle()
        ));

        long followerCount = author.getId() != null ? userFollowRepository.countByTargetId(author.getId()) : 0L;
        return toPostResponse(saved, followerCount, false, false, true);
    }

    @Transactional
    public BlogPostResponse updateBlog(Long postId, BlogPostRequest request) {
        if (postId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        User currentUser = userService.getCurrentUser();
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));
        boolean isAuthor = isSameUser(post.getAuthor(), currentUser);
        boolean isAdmin = currentUser.getRoles() != null && currentUser.getRoles().contains(Role.ADMIN);
        if (!isAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the author or an admin can edit this post");
        }
        post.setTitle(request.getTitle().trim());
        post.setSummary(request.getSummary().trim());
        post.setBodyMarkdown(request.getBodyMarkdown().trim());
        if (request.getCategory() != null) {
            post.setCategory(request.getCategory());
        }
        post.setTags(normalizeTags(request.getTags()));
        post.setReadMinutes(computeReadMinutes(request.getBodyMarkdown()));
        if (request.getInstitution() != null) {
            post.setInstitution(trimOrNull(request.getInstitution()));
        }
        post.setLinkedProjectId(request.getLinkedProjectId());
        post.setLinkedCampaignId(request.getLinkedCampaignId());
        BlogPost saved = blogPostRepository.save(post);
        eventPublisher.publishEvent(new AuditEvent(currentUser, "BLOG_POST_UPDATED", "BlogPost", saved.getId(), saved.getTitle()));
        Long authorId = saved.getAuthor() != null ? saved.getAuthor().getId() : null;
        long followers = authorId != null ? userFollowRepository.countByTargetId(authorId) : 0L;
        boolean liked = currentUser.getId() != null && blogLikeRepository.existsByPostIdAndUserId(saved.getId(), currentUser.getId());
        boolean following = currentUser.getId() != null
                && authorId != null
                && !authorId.equals(currentUser.getId())
                && userFollowRepository.existsByFollowerIdAndTargetId(currentUser.getId(), authorId);
        return toPostResponse(saved, followers, liked, following, true);
    }

    @Transactional
    public void deleteBlog(Long postId) {
        if (postId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        User currentUser = userService.getCurrentUser();
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));
        boolean isAuthor = isSameUser(post.getAuthor(), currentUser);
        boolean isAdmin = currentUser.getRoles() != null && currentUser.getRoles().contains(Role.ADMIN);
        if (!isAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the author or an admin can delete this post");
        }
        blogCommentRepository.deleteByPostId(postId);
        blogLikeRepository.deleteByPostId(postId);
        blogPostRepository.delete(post);
        eventPublisher.publishEvent(new AuditEvent(currentUser, "BLOG_POST_DELETED", "BlogPost", postId, post.getTitle()));
    }

    @Transactional
    public void deleteComment(Long postId, Long commentId) {
        if (postId == null || commentId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Post id and comment id are required");
        }
        User currentUser = userService.getCurrentUser();
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));
        BlogComment comment = blogCommentRepository.findById(commentId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Comment not found"));
        if (comment.getPost() == null || !postId.equals(comment.getPost().getId())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Comment does not belong to this post");
        }
        boolean isCommentAuthor = isSameUser(comment.getAuthor(), currentUser);
        boolean isPostAuthor = isSameUser(post.getAuthor(), currentUser);
        boolean isAdmin = currentUser.getRoles() != null && currentUser.getRoles().contains(Role.ADMIN);
        if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not allowed to delete this comment");
        }
        blogCommentRepository.delete(comment);
        post.setCommentsCount(Math.max(0, post.getCommentsCount() - 1));
        blogPostRepository.save(post);
    }

    @Transactional(readOnly = true)
    public UserNetworkResponse getUserNetwork(Long userId) {
        if (userId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "User id is required");
        }
        if (!userRepository.existsById(userId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "User not found");
        }
        List<UserSummary> followers = userFollowRepository.findByTargetId(userId).stream()
                .map(UserFollow::getFollower)
                .filter(u -> u != null && u.isEnabled() && !u.isSuspended())
                .map(UserSummary::from)
                .toList();
        List<UserSummary> following = userFollowRepository.findByFollowerId(userId).stream()
                .map(UserFollow::getTarget)
                .filter(u -> u != null && u.isEnabled() && !u.isSuspended())
                .map(UserSummary::from)
                .toList();
        return new UserNetworkResponse(followers, following);
    }

    @Transactional
    public BlogLikeToggleResponse toggleLike(Long postId) {
        if (postId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        User user = userService.getCurrentUser();
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));

        Optional<BlogLike> existing = blogLikeRepository.findByPostIdAndUserId(postId, user.getId());
        boolean liked;
        if (existing.isPresent()) {
            blogLikeRepository.delete(existing.get());
            post.setLikesCount(Math.max(0, post.getLikesCount() - 1));
            liked = false;
        } else {
            BlogLike like = new BlogLike();
            like.setPost(post);
            like.setUser(user);
            blogLikeRepository.save(like);
            post.setLikesCount(post.getLikesCount() + 1);
            liked = true;
        }
        blogPostRepository.save(post);
        return new BlogLikeToggleResponse(liked, post.getLikesCount());
    }

    @Transactional(readOnly = true)
    public List<BlogCommentResponse> listComments(Long postId) {
        if (postId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        if (!blogPostRepository.existsById(postId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Blog post not found");
        }
        return blogCommentRepository.findByPostIdOrderByCreatedAtAsc(postId).stream()
                .map(BlogCommentResponse::from)
                .toList();
    }

    @Transactional
    public BlogCommentResponse addComment(Long postId, BlogCommentRequest request) {
        if (postId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Blog post id is required");
        }
        User author = userService.getCurrentUser();
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Blog post not found"));

        BlogComment comment = new BlogComment();
        comment.setPost(post);
        comment.setAuthor(author);
        comment.setBody(request.getBody().trim());
        BlogComment saved = blogCommentRepository.save(comment);

        post.setCommentsCount(post.getCommentsCount() + 1);
        blogPostRepository.save(post);

        if (notificationService != null && post.getAuthor() != null
                && !isSameUser(author, post.getAuthor())) {
            notificationService.notify(
                    post.getAuthor(),
                    "New comment on your research note",
                    author.getFullName() + " commented on \"" + post.getTitle() + "\"."
            );
        }

        return BlogCommentResponse.from(saved);
    }

    @Transactional
    public FollowStatusResponse followUser(Long targetUserId) {
        if (targetUserId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Target user id is required");
        }
        User follower = userService.getCurrentUser();
        if (follower.getId() != null && follower.getId().equals(targetUserId)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot follow yourself");
        }
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        if (!userFollowRepository.existsByFollowerIdAndTargetId(follower.getId(), targetUserId)) {
            UserFollow follow = new UserFollow();
            follow.setFollower(follower);
            follow.setTarget(target);
            userFollowRepository.save(follow);

            eventPublisher.publishEvent(new AuditEvent(
                    follower,
                    "USER_FOLLOWED",
                    "User",
                    targetUserId,
                    "followed=" + target.getFullName()
            ));

            if (notificationService != null) {
                notificationService.notify(
                        target,
                        "New academic follower",
                        follower.getFullName() + " started following your research notes and updates."
                );
            }
        }

        long count = userFollowRepository.countByTargetId(targetUserId);
        return new FollowStatusResponse(true, count);
    }

    @Transactional
    public FollowStatusResponse unfollowUser(Long targetUserId) {
        if (targetUserId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Target user id is required");
        }
        User follower = userService.getCurrentUser();
        if (!userRepository.existsById(targetUserId)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "User not found");
        }

        userFollowRepository.findByFollowerIdAndTargetId(follower.getId(), targetUserId)
                .ifPresent(userFollowRepository::delete);

        long count = userFollowRepository.countByTargetId(targetUserId);
        return new FollowStatusResponse(false, count);
    }

    @Transactional(readOnly = true)
    public CommunityNetworkResponse getNetwork() {
        Optional<User> currentUser = userService.findCurrentUser();
        Long viewerId = currentUser.map(User::getId).orElse(null);

        Set<Long> followingIds = new HashSet<>();
        long myFollowingCount = 0;
        long myFollowerCount = 0;
        if (viewerId != null) {
            userFollowRepository.findByFollowerId(viewerId).forEach(f -> {
                if (f.getTarget() != null && f.getTarget().getId() != null) {
                    followingIds.add(f.getTarget().getId());
                }
            });
            myFollowingCount = userFollowRepository.countByFollowerId(viewerId);
            myFollowerCount = userFollowRepository.countByTargetId(viewerId);
        }

        List<User> activeUsers = userRepository.findActiveUsers();
        Map<Long, FacultyProfile> facultyProfiles = new HashMap<>();
        facultyProfileRepository.findAll().forEach(fp -> {
            if (fp.getUser() != null && fp.getUser().getId() != null) {
                facultyProfiles.put(fp.getUser().getId(), fp);
            }
        });
        Map<Long, LearnerProfile> learnerProfiles = new HashMap<>();
        learnerProfileRepository.findAll().forEach(lp -> {
            if (lp.getUser() != null && lp.getUser().getId() != null) {
                learnerProfiles.put(lp.getUser().getId(), lp);
            }
        });

        List<ResearchProject> allProjects = researchProjectRepository.findAll();
        Map<Long, Long> projectCountByUser = new HashMap<>();
        Set<Long> openProjectOwners = new HashSet<>();
        for (ResearchProject project : allProjects) {
            if (project.getCreatedBy() != null && project.getCreatedBy().getId() != null) {
                Long ownerId = project.getCreatedBy().getId();
                projectCountByUser.merge(ownerId, 1L, Long::sum);
                if (project.getStatus() == ResearchProjectStatus.OPEN) {
                    openProjectOwners.add(ownerId);
                }
            }
        }

        List<BlogPost> allBlogs = blogPostRepository.findAll();
        Map<Long, Long> blogCountByUser = new HashMap<>();
        for (BlogPost post : allBlogs) {
            if (post.getAuthor() != null && post.getAuthor().getId() != null) {
                blogCountByUser.merge(post.getAuthor().getId(), 1L, Long::sum);
            }
        }

        List<CommunityNetworkResponse.SuggestedPersonDto> people = new ArrayList<>();
        for (User u : activeUsers) {
            if (u.getId() == null || u.getId().equals(viewerId)) {
                continue;
            }
            Set<Role> roles = u.getRoles() != null ? u.getRoles() : Set.of();
            if (roles.contains(Role.ADMIN) && roles.size() == 1) {
                continue;
            }
            if (profileService != null) {
                UserPreferencesDto userPrefs = profileService.getPreferences(u);
                if (!userPrefs.showInCommunityDirectory()) {
                    continue;
                }
                if (viewerId == null && "MEMBERS_ONLY".equalsIgnoreCase(userPrefs.profileVisibility())) {
                    continue;
                }
            }

            FacultyProfile fp = facultyProfiles.get(u.getId());
            LearnerProfile lp = learnerProfiles.get(u.getId());
            long followers = userFollowRepository.countByTargetId(u.getId());
            long blogs = blogCountByUser.getOrDefault(u.getId(), 0L);
            long projects = projectCountByUser.getOrDefault(u.getId(), 0L);

            String headline;
            String department;
            boolean openToCollaborate;

            if (roles.contains(Role.FACULTY)) {
                headline = firstNonBlank(
                        fp != null ? fp.getExpertise() : null,
                        fp != null ? fp.getResearchInterests() : null,
                        "Principal Investigator & Academic Mentor"
                );
                department = firstNonBlank(fp != null ? fp.getDepartment() : null, "Faculty Research");
                openToCollaborate = openProjectOwners.contains(u.getId()) || fp != null;
            } else if (roles.contains(Role.FUNDER)) {
                headline = "Science Philanthropy & Milestone Grant Backer";
                department = "Research Funding";
                openToCollaborate = true;
            } else {
                headline = firstNonBlank(
                        lp != null ? lp.getEducationHistory() : null,
                        lp != null ? lp.getProjects() : null,
                        "Graduate Research Candidate"
                );
                department = firstNonBlank(lp != null ? lp.getNationality() : null, "Scholar Community");
                openToCollaborate = lp != null || blogs > 0;
            }

            people.add(new CommunityNetworkResponse.SuggestedPersonDto(
                    u.getId(),
                    u.getFullName(),
                    roles,
                    truncate(headline, 95),
                    department,
                    openToCollaborate,
                    followers,
                    blogs,
                    projects,
                    followingIds.contains(u.getId())
            ));
        }

        people.sort(Comparator
                .comparing((CommunityNetworkResponse.SuggestedPersonDto p) -> p.roles().contains(Role.FACULTY) ? 0 : 1)
                .thenComparingLong(p -> -(p.projectCount() * 3 + p.blogCount() * 2 + p.followerCount()))
                .thenComparing(CommunityNetworkResponse.SuggestedPersonDto::fullName));

        List<CommunityNetworkResponse.SuggestedPersonDto> topPeople = people.size() > 12 ? people.subList(0, 12) : people;

        int communityBase = Math.max(12, activeUsers.size());
        List<CommunityNetworkResponse.ResearchCircleDto> circles = List.of(
                new CommunityNetworkResponse.ResearchCircleDto(
                        "Climate & Delta Resilience",
                        "climate",
                        communityBase + 18,
                        "Hydrology, early-warning sensors, urban heat islands, and open environmental telemetry."
                ),
                new CommunityNetworkResponse.ResearchCircleDto(
                        "Reproducible ML & Low-Resource NLP",
                        "nlp",
                        communityBase + 24,
                        "Bangla datasets, privacy-preserving edge ML, ablation checklists, and open benchmarks."
                ),
                new CommunityNetworkResponse.ResearchCircleDto(
                        "Open Science & Grant Transparency",
                        "open-science",
                        communityBase + 14,
                        "Itemized budgets, pre-registered lab notes, NDA ethics, and verifiable milestone funding."
                ),
                new CommunityNetworkResponse.ResearchCircleDto(
                        "Graduate Admissions & Faculty Outreach",
                        "grad-school",
                        communityBase + 31,
                        "Cold-email craft, reading lab papers before reaching out, SOP reviews, and fellowship prep."
                )
        );

        return new CommunityNetworkResponse(topPeople, circles, myFollowingCount, myFollowerCount);
    }

    private BlogPostResponse toPostResponse(
            BlogPost post,
            long authorFollowers,
            boolean likedByMe,
            boolean followingAuthor,
            boolean resolveLinks
    ) {
        String linkedProjectTitle = null;
        String linkedCampaignTitle = null;
        if (resolveLinks) {
            if (post.getLinkedProjectId() != null && researchProjectRepository != null) {
                linkedProjectTitle = researchProjectRepository.findById(post.getLinkedProjectId())
                        .map(ResearchProject::getTitle)
                        .orElse(null);
            }
            if (post.getLinkedCampaignId() != null && fundingCampaignRepository != null) {
                linkedCampaignTitle = fundingCampaignRepository.findById(post.getLinkedCampaignId())
                        .map(FundingCampaign::getTitle)
                        .orElse(null);
            }
        }
        return new BlogPostResponse(
                post.getId(),
                post.getTitle(),
                post.getSummary(),
                post.getBodyMarkdown(),
                post.getCategory(),
                parseTags(post.getTags()),
                post.getReadMinutes(),
                UserSummary.from(post.getAuthor()),
                authorFollowers,
                post.getInstitution(),
                post.getLinkedProjectId(),
                linkedProjectTitle,
                post.getLinkedCampaignId(),
                linkedCampaignTitle,
                post.getLikesCount(),
                post.getCommentsCount(),
                likedByMe,
                followingAuthor,
                post.getCreatedAt(),
                post.getUpdatedAt()
        );
    }

    private boolean matchesBlogQuery(BlogPost post, String q) {
        return containsLower(post.getTitle(), q)
                || containsLower(post.getSummary(), q)
                || containsLower(post.getBodyMarkdown(), q)
                || containsLower(post.getTags(), q)
                || containsLower(post.getInstitution(), q)
                || (post.getAuthor() != null && containsLower(post.getAuthor().getFullName(), q));
    }

    private boolean containsLower(String val, String q) {
        return val != null && val.toLowerCase(Locale.ROOT).contains(q);
    }

    private BlogCategory parseCategory(String category) {
        if (category == null || category.isBlank() || "ALL".equalsIgnoreCase(category.trim())) {
            return null;
        }
        try {
            return BlogCategory.valueOf(category.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private List<String> parseTags(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        Map<String, String> unique = new LinkedHashMap<>();
        for (String part : raw.split(",")) {
            String cleaned = part.trim().replaceAll("^#+", "").trim();
            if (!cleaned.isEmpty()) {
                unique.putIfAbsent(cleaned.toLowerCase(Locale.ROOT), cleaned);
            }
        }
        return List.copyOf(unique.values());
    }

    private String normalizeTags(String raw) {
        List<String> list = parseTags(raw);
        if (list.isEmpty()) {
            return null;
        }
        String joined = String.join(", ", list);
        return joined.length() <= MAX_TAGS_LENGTH ? joined : joined.substring(0, MAX_TAGS_LENGTH);
    }

    private static boolean isSameUser(User a, User b) {
        return a != null && b != null && a.getId() != null && a.getId().equals(b.getId());
    }

    private static String trimOrNull(String s) {
        if (s == null) {
            return null;
        }
        String trimmed = s.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }

    private static String truncate(String s, int maxLen) {
        if (s == null || s.length() <= maxLen) {
            return s;
        }
        return s.substring(0, maxLen - 1).trim() + "…";
    }
}
