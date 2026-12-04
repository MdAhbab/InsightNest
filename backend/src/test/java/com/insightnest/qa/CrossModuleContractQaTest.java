package com.insightnest.qa;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.community.BlogCategory;
import com.insightnest.community.BlogComment;
import com.insightnest.community.BlogCommentRepository;
import com.insightnest.community.BlogLike;
import com.insightnest.community.BlogLikeRepository;
import com.insightnest.community.BlogPost;
import com.insightnest.community.BlogPostRepository;
import com.insightnest.community.CommunityService;
import com.insightnest.community.UserFollow;
import com.insightnest.community.UserFollowRepository;
import com.insightnest.community.dto.BlogCommentRequest;
import com.insightnest.community.dto.BlogLikeToggleResponse;
import com.insightnest.community.dto.BlogPostRequest;
import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.community.dto.FollowStatusResponse;
import com.insightnest.contact.ContactController;
import com.insightnest.contact.ContactRepository;
import com.insightnest.contact.ContactRequest;
import com.insightnest.contact.ContactStatus;
import com.insightnest.contact.dto.ContactRequestDto;
import com.insightnest.contact.dto.ContactResponse;
import com.insightnest.contact.dto.ContactStatusRequest;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyGateService;
import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewSessionRepository;
import com.insightnest.faculty.FacultyInterviewTurnRepository;
import com.insightnest.faculty.FacultyMaterial;
import com.insightnest.faculty.FacultyMaterialOutlineUtil;
import com.insightnest.faculty.FacultyMaterialRead;
import com.insightnest.faculty.FacultyMaterialReadRepository;
import com.insightnest.faculty.FacultyMaterialRepository;
import com.insightnest.faculty.FacultyMaterialType;
import com.insightnest.faculty.InterviewSessionStatus;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.faq.Faq;
import com.insightnest.faq.FaqController;
import com.insightnest.faq.FaqRepository;
import com.insightnest.faq.dto.FaqRequest;
import com.insightnest.faq.dto.FaqResponse;
import com.insightnest.forum.ForumComment;
import com.insightnest.forum.ForumCommentRepository;
import com.insightnest.forum.ForumQaService;
import com.insightnest.forum.ForumThread;
import com.insightnest.forum.ForumThreadRepository;
import com.insightnest.forum.ForumThreadUpvoteRepository;
import com.insightnest.forum.dto.CommentRequest;
import com.insightnest.forum.dto.CommentResponse;
import com.insightnest.forum.dto.ThreadRequest;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.messaging.Conversation;
import com.insightnest.messaging.ConversationMessage;
import com.insightnest.messaging.ConversationMessageRepository;
import com.insightnest.messaging.ConversationRepository;
import com.insightnest.messaging.MessagingService;
import com.insightnest.messaging.dto.ConversationSummaryResponse;
import com.insightnest.messaging.dto.ConversationThreadResponse;
import com.insightnest.notification.NotificationService;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchJoinRequest;
import com.insightnest.research.ResearchJoinRequestRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.research.ResearchService;
import com.insightnest.research.dto.ResearchJoinRequestResponse;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemService;
import com.insightnest.saved.SavedItemType;
import com.insightnest.saved.dto.SavedItemRequest;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.seed.AtlasSeedSchema;
import com.insightnest.seed.GlobalAcademicAtlasSeeder;
import com.insightnest.subscription.BillingCycle;
import com.insightnest.subscription.SubscriptionPlan;
import com.insightnest.subscription.SubscriptionService;
import com.insightnest.subscription.UserSubscription;
import com.insightnest.subscription.UserSubscriptionRepository;
import com.insightnest.subscription.dto.ActivateSubscriptionRequest;
import com.insightnest.subscription.dto.SubscriptionPerksDto;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import com.insightnest.webinar.Webinar;
import com.insightnest.webinar.WebinarRegistration;
import com.insightnest.webinar.WebinarRegistrationRepository;
import com.insightnest.webinar.WebinarRegistrationStatus;
import com.insightnest.webinar.WebinarRepository;
import com.insightnest.webinar.WebinarService;
import com.insightnest.webinar.WebinarStatus;
import com.insightnest.webinar.dto.WebinarRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Cross-module contract QA suite verifying end-to-end invariants across Community, Blogs,
 * Forums, Webinars, SavedItems, Subscriptions, Priority Inbox isolation, FAQs, Contact,
 * and dual-pack Global Academic Atlas JSON integrity.
 */
@ExtendWith(MockitoExtension.class)
class CrossModuleContractQaTest {

    @Mock private BlogPostRepository blogPostRepository;
    @Mock private BlogCommentRepository blogCommentRepository;
    @Mock private BlogLikeRepository blogLikeRepository;
    @Mock private UserFollowRepository userFollowRepository;
    @Mock private ForumThreadRepository forumThreadRepository;
    @Mock private ForumCommentRepository forumCommentRepository;
    @Mock private ForumThreadUpvoteRepository forumUpvoteRepository;
    @Mock private WebinarRepository webinarRepository;
    @Mock private WebinarRegistrationRepository webinarRegistrationRepository;
    @Mock private SavedItemRepository savedItemRepository;
    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private ResearchJoinRequestRepository joinRequestRepository;
    @Mock private LibraryResourceRepository libraryResourceRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private UserRepository userRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private LearnerProfileRepository learnerProfileRepository;
    @Mock private UserProfileRepository userProfileRepository;
    @Mock private FacultyMaterialRepository materialRepository;
    @Mock private FacultyMaterialReadRepository materialReadRepository;
    @Mock private FacultyInterviewSessionRepository interviewSessionRepository;
    @Mock private FacultyInterviewTurnRepository interviewTurnRepository;
    @Mock private ConversationRepository conversationRepository;
    @Mock private ConversationMessageRepository conversationMessageRepository;
    @Mock private UserSubscriptionRepository subscriptionRepository;
    @Mock private ContactRepository contactRepository;
    @Mock private FaqRepository faqRepository;
    @Mock private UserService userService;
    @Mock private NotificationService notificationService;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private PasswordEncoder passwordEncoder;

    private final AtomicLong idSeq = new AtomicLong(1000L);

    @BeforeEach
    void resetSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @AfterEach
    void tearDownSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private User makeUser(Long id, String fullName, String email, Role... roles) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName(fullName);
        u.setEmail(email);
        u.setRoles(new HashSet<>(List.of(roles)));
        u.setEnabled(true);
        u.setSuspended(false);
        return u;
    }

    @Test
    void globalAtlasDualPacks_satisfyStrictSchemaReferentialIntegrityAndCombinedPlatformThresholds() throws Exception {
        ObjectMapper strictMapper = new ObjectMapper()
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, true);

        Set<String> allUniversityNames = new HashSet<>();
        Set<String> allCountries = new HashSet<>();
        Set<String> allFacultyEmails = new HashSet<>();
        int totalUnis = 0;
        int totalPrograms = 0;
        int totalScholarships = 0;
        int totalFaculty = 0;
        int totalProjects = 0;
        int totalMaterials = 0;
        int totalVenues = 0;
        int totalCampaigns = 0;

        for (String path : GlobalAcademicAtlasSeeder.DEFAULT_ATLAS_RESOURCES) {
            ClassPathResource resource = new ClassPathResource(path);
            assertTrue(resource.exists(), "Missing classpath atlas pack: " + path);
            String raw = new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);

            assertFalse(raw.contains("\u2014"), "Zero em-dashes allowed in " + path);
            assertFalse(raw.contains("\u2013"), "Zero en-dashes allowed in " + path);
            assertFalse(raw.contains("thumb.wikimedia.org"), "Zero Wikimedia thumb URLs allowed in " + path);

            AtlasSeedSchema pack = strictMapper.readValue(raw, AtlasSeedSchema.class);
            assertNotNull(pack.regionPackName());

            Set<String> packUniNames = new HashSet<>();
            for (AtlasSeedSchema.UniversitySeed u : pack.universities()) {
                String normName = u.name().trim().toLowerCase(Locale.ROOT);
                assertTrue(packUniNames.add(normName), "Duplicate university in pack " + path + ": " + u.name());
                assertTrue(allUniversityNames.add(normName), "Cross-pack duplicate university: " + u.name());
                allCountries.add(u.country());
                assertNotNull(u.topDepartments());
                assertEquals(20, u.topDepartments().size(), "University must list 20 topDepartments: " + u.name());
                totalUnis++;
            }

            for (AtlasSeedSchema.ProgramSeed p : pack.programs()) {
                assertTrue(packUniNames.contains(p.universityName().trim().toLowerCase(Locale.ROOT)),
                        "Program references unknown university in " + path + ": " + p.universityName());
                assertTrue(p.applicationProcedure() != null && p.applicationProcedure().length() >= 60,
                        "Program missing detailed applicationProcedure: " + p.name());
                assertTrue(p.officialUrl() != null && p.officialUrl().startsWith("http"),
                        "Program missing officialUrl: " + p.name());
                assertNotNull(LocalDate.parse(p.applicationDeadline()));
                totalPrograms++;
            }

            for (AtlasSeedSchema.ScholarshipSeed s : pack.scholarships()) {
                assertNotNull(s.amount());
                assertTrue(s.amount().signum() > 0);
                assertNotNull(s.currency());
                assertEquals(3, s.currency().trim().length(), "Currency must be 3-letter ISO on " + s.title());
                assertTrue(s.applicationProcedure() != null && s.applicationProcedure().length() >= 60,
                        "Scholarship missing applicationProcedure: " + s.title());
                assertNotNull(LocalDate.parse(s.deadline()));
                totalScholarships++;
            }

            Set<String> packFacultyEmails = new HashSet<>();
            for (AtlasSeedSchema.FacultySeed f : pack.faculty()) {
                String emailLower = f.email().trim().toLowerCase(Locale.ROOT);
                assertTrue(packFacultyEmails.add(emailLower), "Duplicate faculty email in " + path + ": " + f.email());
                assertTrue(allFacultyEmails.add(emailLower), "Cross-pack duplicate faculty email: " + f.email());
                totalFaculty++;
            }

            for (AtlasSeedSchema.ResearchProjectSeed rp : pack.researchProjects()) {
                assertTrue(packFacultyEmails.contains(rp.piEmail().trim().toLowerCase(Locale.ROOT)),
                        "ResearchProject references unknown piEmail in " + path + ": " + rp.piEmail());
                totalProjects++;
            }

            for (AtlasSeedSchema.FacultyMaterialSeed m : pack.facultyMaterials()) {
                assertTrue(packFacultyEmails.contains(m.facultyEmail().trim().toLowerCase(Locale.ROOT)),
                        "Material references unknown facultyEmail in " + path + ": " + m.facultyEmail());
                assertTrue(m.doi() != null && m.doi().startsWith("10."), "Material missing valid DOI: " + m.title());
                assertTrue(m.externalUrl() != null && m.externalUrl().startsWith("https://doi.org/"),
                        "Material externalUrl must point to https://doi.org/: " + m.title());
                assertNotNull(m.sectionOutline());
                assertTrue(m.sectionOutline().size() >= 5, "Material must expose >=5 section headings: " + m.title());
                assertTrue(m.privateSectionDigest() != null && m.privateSectionDigest().split("\\s+").length >= 90,
                        "Material privateSectionDigest too short on " + m.title());
                totalMaterials++;
            }

            totalVenues += pack.academicVenues().size();
            totalCampaigns += pack.fundingCampaigns().size();
        }

        // Combined global platform thresholds aligned with scripts/qa_verify_full_platform.py
        assertTrue(totalUnis >= 140, "Expected >= 140 combined universities, got " + totalUnis);
        assertTrue(allCountries.size() >= 20, "Expected >= 20 countries across global atlas, got " + allCountries.size());
        assertTrue(totalPrograms >= 280, "Expected >= 280 combined programs, got " + totalPrograms);
        assertTrue(totalScholarships >= 115, "Expected >= 115 combined scholarships, got " + totalScholarships);
        assertTrue(totalFaculty >= 55, "Expected >= 55 combined faculty, got " + totalFaculty);
        assertTrue(totalProjects >= 85, "Expected >= 85 combined research projects, got " + totalProjects);
        assertTrue(totalMaterials >= 110, "Expected >= 110 combined copyright-safe materials, got " + totalMaterials);
        assertTrue(totalVenues >= 35, "Expected >= 35 combined academic venues, got " + totalVenues);
        assertTrue(totalCampaigns >= 18, "Expected >= 18 combined funding campaigns, got " + totalCampaigns);

        // Verify combined seeder execution + full idempotency on second run
        List<University> uniStore = new ArrayList<>();
        List<Program> progStore = new ArrayList<>();
        List<Scholarship> schStore = new ArrayList<>();
        List<User> userStore = new ArrayList<>();
        List<FacultyProfile> fpStore = new ArrayList<>();
        List<UserProfile> upStore = new ArrayList<>();
        List<ResearchProject> rpStore = new ArrayList<>();
        List<FacultyMaterial> matStore = new ArrayList<>();
        List<AcademicVenue> venueStore = new ArrayList<>();
        List<FundingCampaign> campStore = new ArrayList<>();

        wireInMemoryJpa(universityRepository, uniStore);
        wireInMemoryJpa(programRepository, progStore);
        wireInMemoryJpa(scholarshipRepository, schStore);
        wireInMemoryJpa(userRepository, userStore);
        wireInMemoryJpa(facultyProfileRepository, fpStore);
        wireInMemoryJpa(userProfileRepository, upStore);
        wireInMemoryJpa(researchProjectRepository, rpStore);
        wireInMemoryJpa(facultyMaterialRepository(), matStore);
        wireInMemoryJpa(academicVenueRepository, venueStore);
        wireInMemoryJpa(fundingCampaignRepository, campStore);
        when(passwordEncoder.encode(anyString())).thenReturn("$2a$10$atlasSharedHash");

        GlobalAcademicAtlasSeeder seeder = new GlobalAcademicAtlasSeeder(
                universityRepository, programRepository, scholarshipRepository, userRepository,
                facultyProfileRepository, userProfileRepository, researchProjectRepository,
                materialRepository, academicVenueRepository, fundingCampaignRepository,
                passwordEncoder, new ObjectMapper()
        );

        GlobalAcademicAtlasSeeder.SeedSummary first = seeder.seedFromResources(
                GlobalAcademicAtlasSeeder.DEFAULT_ATLAS_RESOURCES
        );
        assertEquals(2, first.packsLoaded());
        assertEquals(totalUnis, first.universitiesInserted());
        assertEquals(totalPrograms, first.programsInserted());
        assertEquals(totalScholarships, first.scholarshipsInserted());
        assertEquals(totalFaculty, first.facultyUsersInserted());
        verify(passwordEncoder, times(1)).encode(anyString());

        GlobalAcademicAtlasSeeder.SeedSummary second = seeder.seedFromResources(
                GlobalAcademicAtlasSeeder.DEFAULT_ATLAS_RESOURCES
        );
        assertEquals(0, second.totalInserted(), "Second seeder execution across both packs must insert 0 duplicates");
    }

    private FacultyMaterialRepository facultyMaterialRepository() {
        return materialRepository;
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private <T> void wireInMemoryJpa(org.springframework.data.jpa.repository.JpaRepository<T, Long> repo, List<T> store) {
        lenient().when(repo.findAll()).thenAnswer(inv -> new ArrayList<>(store));
        lenient().when(repo.saveAll(anyIterable())).thenAnswer(inv -> {
            Iterable<T> batch = (Iterable<T>) inv.getArgument(0);
            List<T> out = new ArrayList<>();
            for (T item : batch) {
                if (ReflectionTestUtils.getField(item, "id") == null) {
                    ReflectionTestUtils.setField(item, "id", idSeq.getAndIncrement());
                    store.add(item);
                }
                out.add(item);
            }
            return out;
        });
    }

    @Test
    void communityBlogFollowBookmarkAndOrphanCleanup_preserveCrossModuleLinksAndAdminFollowFlag() {
        User faculty = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Role.FACULTY);
        User learner = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Role.LEARNER);
        User admin = makeUser(1L, "Dr. Kamal Uddin", "admin@insightnest.com", Role.ADMIN);

        ResearchProject linkedProject = new ResearchProject();
        ReflectionTestUtils.setField(linkedProject, "id", 701L);
        linkedProject.setTitle("LoRaWAN River-Stage Telemetry");

        FundingCampaign linkedCampaign = new FundingCampaign();
        ReflectionTestUtils.setField(linkedCampaign, "id", 801L);
        linkedCampaign.setTitle("Brahmaputra Flood Sensor Array");

        Map<Long, BlogPost> posts = new HashMap<>();
        List<BlogComment> comments = new ArrayList<>();
        List<BlogLike> likes = new ArrayList<>();
        List<UserFollow> follows = new ArrayList<>();
        Map<Long, SavedItem> savedItems = new HashMap<>();

        when(researchProjectRepository.findById(701L)).thenReturn(Optional.of(linkedProject));
        when(fundingCampaignRepository.findById(801L)).thenReturn(Optional.of(linkedCampaign));
        lenient().when(facultyProfileRepository.findByUser(faculty)).thenReturn(Optional.empty());
        when(userRepository.findById(21L)).thenReturn(Optional.of(faculty));

        when(blogPostRepository.save(any(BlogPost.class))).thenAnswer(inv -> {
            BlogPost p = inv.getArgument(0);
            if (p.getId() == null) {
                ReflectionTestUtils.setField(p, "id", 501L);
            }
            posts.put(p.getId(), p);
            return p;
        });
        when(blogPostRepository.findById(501L)).thenAnswer(inv -> Optional.ofNullable(posts.get(501L)));
        when(blogPostRepository.existsById(501L)).thenAnswer(inv -> posts.containsKey(501L));
        when(blogPostRepository.findAll()).thenAnswer(inv -> new ArrayList<>(posts.values()));
        lenient().doAnswer(inv -> {
            BlogPost p = inv.getArgument(0);
            posts.remove(p.getId());
            return null;
        }).when(blogPostRepository).delete(any(BlogPost.class));

        when(userFollowRepository.existsByFollowerIdAndTargetId(any(), any())).thenAnswer(inv -> {
            Long fId = inv.getArgument(0);
            Long tId = inv.getArgument(1);
            return follows.stream().anyMatch(f -> f.getFollower().getId().equals(fId) && f.getTarget().getId().equals(tId));
        });
        when(userFollowRepository.save(any(UserFollow.class))).thenAnswer(inv -> {
            UserFollow f = inv.getArgument(0);
            follows.add(f);
            return f;
        });
        when(userFollowRepository.findByFollowerId(any())).thenAnswer(inv -> {
            Long fId = inv.getArgument(0);
            return follows.stream().filter(f -> f.getFollower().getId().equals(fId)).toList();
        });
        when(userFollowRepository.countByTargetId(any())).thenAnswer(inv -> {
            Long tId = inv.getArgument(0);
            return follows.stream().filter(f -> f.getTarget().getId().equals(tId)).count();
        });

        when(blogLikeRepository.findByPostIdAndUserId(any(), any())).thenAnswer(inv -> {
            Long pId = inv.getArgument(0);
            Long uId = inv.getArgument(1);
            return likes.stream().filter(l -> l.getPost().getId().equals(pId) && l.getUser().getId().equals(uId)).findFirst();
        });
        when(blogLikeRepository.existsByPostIdAndUserId(any(), any())).thenAnswer(inv -> {
            Long pId = inv.getArgument(0);
            Long uId = inv.getArgument(1);
            return likes.stream().anyMatch(l -> l.getPost().getId().equals(pId) && l.getUser().getId().equals(uId));
        });
        when(blogLikeRepository.findByUserId(any())).thenAnswer(inv -> {
            Long uId = inv.getArgument(0);
            return likes.stream().filter(l -> l.getUser().getId().equals(uId)).toList();
        });
        when(blogLikeRepository.save(any(BlogLike.class))).thenAnswer(inv -> {
            BlogLike l = inv.getArgument(0);
            likes.add(l);
            return l;
        });

        when(blogCommentRepository.save(any(BlogComment.class))).thenAnswer(inv -> {
            BlogComment c = inv.getArgument(0);
            ReflectionTestUtils.setField(c, "id", 601L);
            comments.add(c);
            return c;
        });

        when(savedItemRepository.existsByUserAndItemTypeAndItemId(any(), any(), any())).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            SavedItemType t = inv.getArgument(1);
            Long itemId = inv.getArgument(2);
            return savedItems.values().stream().anyMatch(s ->
                    s.getUser().getId().equals(u.getId()) && s.getItemType() == t && s.getItemId().equals(itemId));
        });
        when(savedItemRepository.save(any(SavedItem.class))).thenAnswer(inv -> {
            SavedItem s = inv.getArgument(0);
            ReflectionTestUtils.setField(s, "id", 901L);
            savedItems.put(901L, s);
            return s;
        });
        when(savedItemRepository.findByUserOrderByCreatedAtDesc(any())).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            return savedItems.values().stream().filter(s -> s.getUser().getId().equals(u.getId())).toList();
        });

        CommunityService communityService = new CommunityService(
                blogPostRepository, blogCommentRepository, blogLikeRepository, userFollowRepository,
                userRepository, facultyProfileRepository, learnerProfileRepository,
                researchProjectRepository, fundingCampaignRepository, userService,
                notificationService, eventPublisher
        );
        SavedItemService savedItemService = new SavedItemService(
                savedItemRepository, userService, universityRepository, programRepository,
                scholarshipRepository, researchProjectRepository, webinarRepository,
                libraryResourceRepository, blogPostRepository, fundingCampaignRepository,
                academicVenueRepository
        );

        // 1. Faculty publishes research note linked to project + funding campaign
        when(userService.getCurrentUser()).thenReturn(faculty);
        BlogPostRequest createReq = new BlogPostRequest();
        createReq.setTitle("Calibrating Ultrasonic Monsoon Sensors");
        createReq.setSummary("Field protocol across Jamuna tributaries.");
        createReq.setBodyMarkdown("Detailed sensor calibration notes ".repeat(55));
        createReq.setCategory(BlogCategory.METHODOLOGY);
        createReq.setTags("#Hydrology, hydrology, LoRaWAN");
        createReq.setInstitution("BUET");
        createReq.setLinkedProjectId(701L);
        createReq.setLinkedCampaignId(801L);

        BlogPostResponse created = communityService.createBlog(createReq);
        assertEquals(501L, created.id());
        assertEquals(List.of("Hydrology", "LoRaWAN"), created.tags());
        assertEquals("LoRaWAN River-Stage Telemetry", created.linkedProjectTitle());
        assertEquals("Brahmaputra Flood Sensor Array", created.linkedCampaignTitle());

        // 2. Learner follows Faculty, likes, comments, lists followingOnly feed, and bookmarks the BlogPost
        when(userService.getCurrentUser()).thenReturn(learner);
        when(userService.findCurrentUser()).thenReturn(Optional.of(learner));
        FollowStatusResponse followResp = communityService.followUser(21L);
        assertTrue(followResp.following());
        assertEquals(1L, followResp.followerCount());

        BlogLikeToggleResponse likeResp = communityService.toggleLike(501L);
        assertTrue(likeResp.liked());
        assertEquals(1, likeResp.likesCount());

        BlogCommentRequest commentReq = new BlogCommentRequest();
        commentReq.setBody("How did solar charging hold up during 5-day cloud cover?");
        communityService.addComment(501L, commentReq);

        List<BlogPostResponse> feed = communityService.listBlogs(null, "METHODOLOGY", "lorawan", null, true, "popular");
        assertEquals(1, feed.size());
        assertTrue(feed.get(0).likedByMe());
        assertTrue(feed.get(0).followingAuthor());
        assertEquals(1, feed.get(0).commentsCount());

        SavedItemRequest saveReq = new SavedItemRequest();
        saveReq.setItemType(SavedItemType.BLOG_POST);
        saveReq.setItemId(501L);
        SavedItemResponse savedBlog = savedItemService.saveEnriched(saveReq);
        assertEquals("Calibrating Ultrasonic Monsoon Sensors", savedBlog.title());
        assertEquals("Prof. Dr. Farhan Rahman · BUET", savedBlog.subtitle());
        assertEquals("#/blogs/501", savedBlog.route());

        // 3. Admin follows Faculty and edits post -> followingAuthor must remain true!
        when(userService.getCurrentUser()).thenReturn(admin);
        communityService.followUser(21L);
        createReq.setTitle("Calibrating Ultrasonic Monsoon Sensors (v2)");
        BlogPostResponse adminEdited = communityService.updateBlog(501L, createReq);
        assertTrue(adminEdited.followingAuthor(), "Admin who follows post author must see followingAuthor=true after update");
        assertEquals(2L, adminEdited.authorFollowerCount());

        // 4. Author deletes BlogPost -> Learner's SavedItem gracefully degrades to orphan fallback without crashing
        when(userService.getCurrentUser()).thenReturn(faculty);
        communityService.deleteBlog(501L);

        when(userService.getCurrentUser()).thenReturn(learner);
        List<SavedItemResponse> afterDelete = savedItemService.listMineEnriched();
        assertEquals(1, afterDelete.size());
        assertEquals("Research Note #501", afterDelete.get(0).title());
        assertNull(afterDelete.get(0).subtitle());
        assertEquals("#/blogs/501", afterDelete.get(0).route());
    }

    @Test
    void forumAcceptedSolutionPermissions_switchNotifyAndAutoClearWhenAcceptedCommentDeleted() {
        User author = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Role.LEARNER);
        User replierA = makeUser(12L, "Arif Hossain", "arif.hossain@du.ac.bd", Role.LEARNER);
        User replierB = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Role.FACULTY);
        User universityRep = makeUser(31L, "Elena Rossi", "elena.rossi@polimi.it", Role.UNIVERSITY_REP);

        ForumQaService forumService = new ForumQaService(
                forumThreadRepository, forumCommentRepository, forumUpvoteRepository, userService, notificationService
        );

        Map<Long, ForumThread> threads = new HashMap<>();
        Map<Long, ForumComment> comments = new HashMap<>();

        when(forumThreadRepository.save(any(ForumThread.class))).thenAnswer(inv -> {
            ForumThread t = inv.getArgument(0);
            if (t.getId() == null) {
                ReflectionTestUtils.setField(t, "id", 101L);
            }
            threads.put(t.getId(), t);
            return t;
        });
        when(forumThreadRepository.findById(101L)).thenAnswer(inv -> Optional.ofNullable(threads.get(101L)));
        when(forumCommentRepository.save(any(ForumComment.class))).thenAnswer(inv -> {
            ForumComment c = inv.getArgument(0);
            long cid = idSeq.getAndIncrement();
            ReflectionTestUtils.setField(c, "id", cid);
            comments.put(cid, c);
            return c;
        });
        when(forumCommentRepository.findById(any())).thenAnswer(inv -> Optional.ofNullable(comments.get(inv.getArgument(0, Long.class))));
        lenient().doAnswer(inv -> {
            ForumComment c = inv.getArgument(0);
            comments.remove(c.getId());
            return null;
        }).when(forumCommentRepository).delete(any(ForumComment.class));
        lenient().when(forumCommentRepository.countByThreadId(101L)).thenAnswer(inv ->
                comments.values().stream().filter(c -> c.getThread().getId().equals(101L)).count());
        lenient().when(forumCommentRepository.findLastReplyAt(101L)).thenReturn(Instant.now());
        lenient().when(forumUpvoteRepository.existsByThreadIdAndUserId(eq(101L), any())).thenReturn(false);

        when(userService.getCurrentUser()).thenReturn(author);
        ThreadRequest req = new ThreadRequest();
        req.setTitle("Preventing seasonal data leakage in hydrological splits");
        req.setBody("Should we group by basin or monsoon year?");
        req.setCategory("Methodology");
        req.setTags("#Hydrology, Validation");
        ThreadResponse created = forumService.createThread(req);
        assertEquals(101L, created.id());

        when(userService.getCurrentUser()).thenReturn(replierA);
        CommentRequest cReq1 = new CommentRequest();
        cReq1.setBody("Use rolling forward-chaining splits by monsoon year.");
        CommentResponse c1 = forumService.addComment(101L, cReq1);

        when(userService.getCurrentUser()).thenReturn(replierB);
        CommentRequest cReq2 = new CommentRequest();
        cReq2.setBody("Combine forward-chaining monsoon years with spatial ungauged-basin holdouts.");
        CommentResponse c2 = forumService.addComment(101L, cReq2);

        // University Rep and non-author Learner cannot accept answers -> 403 FORBIDDEN
        when(userService.getCurrentUser()).thenReturn(universityRep);
        ApiException repDenied = assertThrows(ApiException.class,
                () -> forumService.toggleAcceptedAnswer(101L, c1.id()));
        assertEquals(HttpStatus.FORBIDDEN, repDenied.getStatus());

        when(userService.getCurrentUser()).thenReturn(replierA);
        ApiException otherLearnerDenied = assertThrows(ApiException.class,
                () -> forumService.toggleAcceptedAnswer(101L, c1.id()));
        assertEquals(HttpStatus.FORBIDDEN, otherLearnerDenied.getStatus());

        // Thread author accepts c1 -> notifies replierA
        when(userService.getCurrentUser()).thenReturn(author);
        ThreadResponse accepted1 = forumService.toggleAcceptedAnswer(101L, c1.id());
        assertEquals(c1.id(), accepted1.acceptedCommentId());
        verify(notificationService, times(1)).notify(eq(replierA), eq("Your reply was marked as the accepted answer"), anyString());

        // Faculty switches accepted answer directly to c2 -> acceptedCommentId updates to c2
        when(userService.getCurrentUser()).thenReturn(replierB);
        ThreadResponse switchedTo2 = forumService.toggleAcceptedAnswer(101L, c2.id());
        assertEquals(c2.id(), switchedTo2.acceptedCommentId());

        // Deleting the accepted comment c2 clears acceptedCommentId back to null!
        forumService.deleteComment(101L, c2.id());
        when(userService.findCurrentUser()).thenReturn(Optional.of(author));
        ThreadResponse afterCommentDelete = forumService.getThread(101L);
        assertNull(afterCommentDelete.acceptedCommentId(), "Deleting the accepted comment must reset acceptedCommentId to null");
        assertEquals(1L, afterCommentDelete.replyCount());
    }

    @Test
    void webinarLifecycleSavedBookmarkAndPolymorphicNineTypeContract_enforceConflictAndOwnership() {
        User host = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Role.FACULTY);
        User learnerA = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Role.LEARNER);
        User learnerB = makeUser(12L, "Arif Hossain", "arif.hossain@du.ac.bd", Role.LEARNER);

        WebinarService webinarService = new WebinarService(webinarRepository, webinarRegistrationRepository, userService);
        SavedItemService savedItemService = new SavedItemService(
                savedItemRepository, userService, universityRepository, programRepository,
                scholarshipRepository, researchProjectRepository, webinarRepository,
                libraryResourceRepository, blogPostRepository, fundingCampaignRepository,
                academicVenueRepository
        );

        Map<Long, Webinar> webinars = new HashMap<>();
        List<WebinarRegistration> regs = new ArrayList<>();
        Map<Long, SavedItem> savedMap = new HashMap<>();

        when(webinarRepository.save(any(Webinar.class))).thenAnswer(inv -> {
            Webinar w = inv.getArgument(0);
            if (w.getId() == null) {
                ReflectionTestUtils.setField(w, "id", 301L);
            }
            webinars.put(w.getId(), w);
            return w;
        });
        when(webinarRepository.findById(any())).thenAnswer(inv -> Optional.ofNullable(webinars.get(inv.getArgument(0, Long.class))));
        when(webinarRepository.existsById(any())).thenAnswer(inv -> webinars.containsKey(inv.getArgument(0, Long.class)));

        when(webinarRegistrationRepository.findByWebinarAndUser(any(), any())).thenAnswer(inv -> {
            Webinar w = inv.getArgument(0);
            User u = inv.getArgument(1);
            return regs.stream().filter(r -> r.getWebinar().getId().equals(w.getId()) && r.getUser().getId().equals(u.getId())).findFirst();
        });
        when(webinarRegistrationRepository.save(any(WebinarRegistration.class))).thenAnswer(inv -> {
            WebinarRegistration r = inv.getArgument(0);
            if (r.getId() == null) {
                ReflectionTestUtils.setField(r, "id", 401L);
                regs.add(r);
            }
            return r;
        });

        when(userService.getCurrentUser()).thenReturn(host);
        WebinarRequest wReq = new WebinarRequest();
        wReq.setTitle("  Writing Reproducible Methods Sections  ");
        wReq.setDescription("Checklist for top Q1 hydrological and ML venues.");
        wReq.setScheduledAt(LocalDateTime.of(2027, 4, 15, 16, 30));
        wReq.setDurationMinutes(75);
        wReq.setSpeakerAffiliation("BUET Climate Lab");
        Webinar createdWebinar = webinarService.create(wReq);
        assertEquals("Writing Reproducible Methods Sections", createdWebinar.getTitle());

        // Learner A registers -> idempotent re-register -> cancel -> idempotent re-cancel -> re-register
        when(userService.getCurrentUser()).thenReturn(learnerA);
        WebinarRegistration r1 = webinarService.register(301L);
        assertEquals(WebinarRegistrationStatus.REGISTERED, r1.getStatus());
        WebinarRegistration r2 = webinarService.register(301L);
        assertEquals(r1.getId(), r2.getId());
        assertEquals(1, regs.size(), "Repeated register must not create duplicate rows");

        WebinarRegistration c1 = webinarService.cancel(301L);
        assertEquals(WebinarRegistrationStatus.CANCELED, c1.getStatus());
        WebinarRegistration c2 = webinarService.cancel(301L);
        assertEquals(WebinarRegistrationStatus.CANCELED, c2.getStatus());

        WebinarRegistration r3 = webinarService.register(301L);
        assertEquals(WebinarRegistrationStatus.REGISTERED, r3.getStatus());

        // Canceled webinar rejects new registrations
        Webinar canceledWebinar = new Webinar();
        ReflectionTestUtils.setField(canceledWebinar, "id", 302L);
        canceledWebinar.setTitle("Canceled Seminar");
        canceledWebinar.setStatus(WebinarStatus.CANCELED);
        webinars.put(302L, canceledWebinar);
        ApiException canceledEx = assertThrows(ApiException.class, () -> webinarService.register(302L));
        assertEquals(HttpStatus.BAD_REQUEST, canceledEx.getStatus());

        // SavedItems: wire all 9 target types for polymorphic save + duplicate 409 + cross-user delete protection
        when(universityRepository.existsById(1L)).thenReturn(true);
        when(programRepository.existsById(2L)).thenReturn(true);
        when(scholarshipRepository.existsById(3L)).thenReturn(true);
        when(researchProjectRepository.existsById(4L)).thenReturn(true);
        when(libraryResourceRepository.existsById(6L)).thenReturn(true);
        when(blogPostRepository.existsById(7L)).thenReturn(true);
        when(fundingCampaignRepository.existsById(8L)).thenReturn(true);
        when(academicVenueRepository.existsById(9L)).thenReturn(true);

        when(universityRepository.findById(1L)).thenReturn(Optional.empty());
        when(programRepository.findById(2L)).thenReturn(Optional.empty());
        when(scholarshipRepository.findById(3L)).thenReturn(Optional.empty());
        when(researchProjectRepository.findById(4L)).thenReturn(Optional.empty());
        when(libraryResourceRepository.findById(6L)).thenReturn(Optional.empty());
        when(blogPostRepository.findById(7L)).thenReturn(Optional.empty());
        when(fundingCampaignRepository.findById(8L)).thenReturn(Optional.empty());
        AcademicVenue venue = new AcademicVenue();
        venue.setName("International Conference on Learning Representations");
        venue.setShortName("ICLR");
        venue.setQuartileOrTier("A*");
        venue.setField("Machine Learning");
        venue.setNextDeadline(LocalDate.of(2027, 5, 1));
        when(academicVenueRepository.findById(9L)).thenReturn(Optional.of(venue));

        when(savedItemRepository.existsByUserAndItemTypeAndItemId(any(), any(), any())).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            SavedItemType type = inv.getArgument(1);
            Long itemId = inv.getArgument(2);
            return savedMap.values().stream().anyMatch(s ->
                    s.getUser().getId().equals(u.getId()) && s.getItemType() == type && Objects.equals(s.getItemId(), itemId));
        });
        when(savedItemRepository.save(any(SavedItem.class))).thenAnswer(inv -> {
            SavedItem s = inv.getArgument(0);
            long sid = idSeq.getAndIncrement();
            ReflectionTestUtils.setField(s, "id", sid);
            savedMap.put(sid, s);
            return s;
        });
        when(savedItemRepository.findByIdAndUser(any(), any())).thenAnswer(inv -> {
            Long sid = inv.getArgument(0);
            User u = inv.getArgument(1);
            SavedItem s = savedMap.get(sid);
            return (s != null && s.getUser().getId().equals(u.getId())) ? Optional.of(s) : Optional.empty();
        });

        Map<SavedItemType, Long> targets = Map.of(
                SavedItemType.UNIVERSITY, 1L,
                SavedItemType.PROGRAM, 2L,
                SavedItemType.SCHOLARSHIP, 3L,
                SavedItemType.RESEARCH_PROJECT, 4L,
                SavedItemType.WEBINAR, 301L,
                SavedItemType.RESOURCE, 6L,
                SavedItemType.BLOG_POST, 7L,
                SavedItemType.FUNDING_CAMPAIGN, 8L,
                SavedItemType.VENUE, 9L
        );

        Long webinarBookmarkId = null;
        for (Map.Entry<SavedItemType, Long> entry : targets.entrySet()) {
            SavedItemRequest req = new SavedItemRequest();
            req.setItemType(entry.getKey());
            req.setItemId(entry.getValue());
            SavedItemResponse resp = savedItemService.saveEnriched(req);
            assertNotNull(resp.title());
            assertNotNull(resp.route());
            if (entry.getKey() == SavedItemType.WEBINAR) {
                webinarBookmarkId = resp.id();
                assertEquals(LocalDate.of(2027, 4, 15), resp.deadline());
                assertEquals("Prof. Dr. Farhan Rahman · BUET Climate Lab", resp.subtitle());
            }
            if (entry.getKey() == SavedItemType.VENUE) {
                assertEquals("#/publishing?stage=discover&venue=9", resp.route());
                assertEquals("ICLR · A* · Machine Learning", resp.subtitle());
            }
        }

        // Duplicate save throws 409 CONFLICT
        SavedItemRequest dupReq = new SavedItemRequest();
        dupReq.setItemType(SavedItemType.WEBINAR);
        dupReq.setItemId(301L);
        ApiException conflictEx = assertThrows(ApiException.class, () -> savedItemService.saveEnriched(dupReq));
        assertEquals(HttpStatus.CONFLICT, conflictEx.getStatus());

        // Learner B cannot delete Learner A's saved item -> 404 NOT_FOUND
        Long finalBookmarkId = webinarBookmarkId;
        when(userService.getCurrentUser()).thenReturn(learnerB);
        ApiException crossUserDelete = assertThrows(ApiException.class, () -> savedItemService.delete(finalBookmarkId));
        assertEquals(HttpStatus.NOT_FOUND, crossUserDelete.getStatus());
    }

    @Test
    void subscriptionCreditsAndPriorityInboxIsolation_enforceStrictRoleBoundariesAcrossMessagingAndJoinRequests() {
        User nusrat = makeUser(11L, "Nusrat Jahan", "nusrat.jahan@insightnest.com", Role.LEARNER);
        User arif = makeUser(12L, "Arif Hossain", "arif.hossain@du.ac.bd", Role.LEARNER);
        User profFarhan = makeUser(21L, "Prof. Dr. Farhan Rahman", "farhan.rahman@insightnest.com", Role.FACULTY);
        User profLukas = makeUser(22L, "Prof. Dr. Lukas Meier", "lukas.meier@ethz.ch", Role.FACULTY);
        User funder = makeUser(41L, "Dr. Sabina Yasmin", "sabina.funder@insightnest.com", Role.FUNDER);
        User rep = makeUser(31L, "Elena Rossi", "elena.rossi@polimi.it", Role.UNIVERSITY_REP);
        User admin = makeUser(1L, "Dr. Kamal Uddin", "admin@insightnest.com", Role.ADMIN);

        // 1. Subscription Free Scholar AI credit depletion + Pro upgrade
        Map<Long, UserSubscription> subs = new HashMap<>();
        when(subscriptionRepository.findByUser(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            return Optional.ofNullable(subs.get(u.getId()));
        });
        when(subscriptionRepository.save(any(UserSubscription.class))).thenAnswer(inv -> {
            UserSubscription s = inv.getArgument(0);
            if (s.getId() == null) {
                ReflectionTestUtils.setField(s, "id", idSeq.getAndIncrement());
            }
            subs.put(s.getUser().getId(), s);
            return s;
        });
        lenient().when(userProfileRepository.findByUser(any())).thenReturn(Optional.empty());
        lenient().when(learnerProfileRepository.findByUser(any())).thenReturn(Optional.empty());

        SubscriptionService subscriptionService = new SubscriptionService(
                subscriptionRepository, userProfileRepository, learnerProfileRepository, userService, eventPublisher
        );

        when(userService.getCurrentUser()).thenReturn(nusrat);
        SubscriptionPerksDto freeInitial = subscriptionService.getMySubscription();
        assertEquals(SubscriptionPlan.FREE_SCHOLAR, freeInitial.plan());
        assertEquals(5, freeInitial.aiCreditsRemaining());

        for (int i = 0; i < 6; i++) {
            subscriptionService.recordAiCreditUsage(nusrat);
        }
        SubscriptionPerksDto depleted = subscriptionService.getMySubscription();
        assertEquals(6, depleted.aiCreditsUsed());
        assertEquals(0, depleted.aiCreditsRemaining(), "Remaining AI credits must clamp cleanly at 0");

        when(userService.getCurrentUser()).thenReturn(arif);
        SubscriptionPerksDto arifAutoActivated = subscriptionService.activate(null);
        assertTrue(arifAutoActivated.isPro());
        assertEquals(BillingCycle.PPP_SCHOLAR, arifAutoActivated.billingCycle(),
                "Activate with null cycle for PPP-eligible scholar must auto-select PPP_SCHOLAR ($3.50)");
        assertEquals(3.50, arifAutoActivated.monthlyPriceUsd());

        // 2. Strict Faculty-Private Priority Inbox Isolation across ALL 5 roles
        FacultyGateService gateService = new FacultyGateService(
                materialRepository, materialReadRepository, userRepository, userService, eventPublisher,
                interviewSessionRepository, interviewTurnRepository, facultyProfileRepository,
                learnerProfileRepository, userProfileRepository, researchProjectRepository
        );
        MessagingService messagingService = new MessagingService(
                conversationRepository, conversationMessageRepository, userRepository,
                userService, eventPublisher, gateService
        );
        ResearchService researchService = new ResearchService(
                researchProjectRepository, joinRequestRepository, userService, eventPublisher, gateService
        );

        FacultyMaterial requiredPaper = new FacultyMaterial();
        ReflectionTestUtils.setField(requiredPaper, "id", 201L);
        requiredPaper.setFaculty(profFarhan);
        requiredPaper.setTitle("Monsoon River-Stage Routing");
        requiredPaper.setMaterialType(FacultyMaterialType.PAPER);
        requiredPaper.setRequiredForContact(true);
        requiredPaper.setSectionOutlineJson(FacultyMaterialOutlineUtil.toJsonArray(List.of("1. Intro", "2. Methods")));

        FacultyMaterialRead verifiedRead = new FacultyMaterialRead();
        verifiedRead.setMaterial(requiredPaper);
        verifiedRead.setReader(nusrat);
        verifiedRead.setReviewVerified(true);
        verifiedRead.setComprehensionScore(93);

        FacultyInterviewSession completedViva = new FacultyInterviewSession();
        ReflectionTestUtils.setField(completedViva, "id", 888L);
        completedViva.setCandidate(nusrat);
        completedViva.setFaculty(profFarhan);
        completedViva.setStatus(InterviewSessionStatus.COMPLETED);
        completedViva.setOverallScore(91);
        completedViva.setLiteratureScore(94);
        completedViva.setTechnicalScore(90);
        completedViva.setAlignmentScore(89);
        completedViva.setCompletedAt(Instant.now().minus(15, ChronoUnit.MINUTES));

        lenient().when(facultyProfileRepository.findByUser(profFarhan)).thenReturn(Optional.empty());
        lenient().when(researchProjectRepository.findByCreatedBy(profFarhan)).thenReturn(List.of());
        when(materialRepository.findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(profFarhan))
                .thenReturn(List.of(requiredPaper));
        when(materialReadRepository.findByReaderAndMaterialFaculty(nusrat, profFarhan))
                .thenReturn(List.of(verifiedRead));
        lenient().when(interviewSessionRepository.findById(888L)).thenReturn(Optional.of(completedViva));
        lenient().when(interviewSessionRepository.findByCandidateAndFacultyOrderByCreatedAtDesc(nusrat, profFarhan))
                .thenReturn(List.of(completedViva));

        // Owning Faculty receives full priority badge; ALL other roles + anonymous receive null!
        FacultyInboxPriorityDto ownerView = gateService.buildFacultyInboxPriority(nusrat, profFarhan, profFarhan, 888L);
        assertNotNull(ownerView);
        assertTrue(ownerView.priorityQualified());
        assertEquals(91, ownerView.vivaScore());

        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, null, 888L));
        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, nusrat, 888L));
        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, profLukas, 888L));
        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, funder, 888L));
        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, rep, 888L));
        assertNull(gateService.buildFacultyInboxPriority(nusrat, profFarhan, admin, 888L));

        // Verify Peer Faculty (Lukas) accessing Farhan's conversation thread gets 403 FORBIDDEN (IDOR blocked)
        Conversation farhanConv = new Conversation();
        ReflectionTestUtils.setField(farhanConv, "id", 950L);
        farhanConv.setInitiator(nusrat);
        farhanConv.setRecipient(profFarhan);
        farhanConv.setSubject("PhD Supervision Inquiry");
        farhanConv.setInterviewSessionId(888L);
        farhanConv.setLastMessageAt(Instant.now());

        when(conversationRepository.findById(950L)).thenReturn(Optional.of(farhanConv));
        lenient().when(conversationMessageRepository.findByConversationOrderBySentAtAsc(farhanConv))
                .thenReturn(List.of(new ConversationMessage()));

        when(userService.getCurrentUser()).thenReturn(profLukas);
        ApiException lukasIdor = assertThrows(ApiException.class, () -> messagingService.getThread(950L));
        assertEquals(HttpStatus.FORBIDDEN, lukasIdor.getStatus());

        when(userService.getCurrentUser()).thenReturn(nusrat);
        ConversationThreadResponse nusratThread = messagingService.getThread(950L);
        assertNull(nusratThread.facultyPriority(), "Learner must receive facultyPriority == null");

        when(userService.getCurrentUser()).thenReturn(profFarhan);
        ConversationThreadResponse farhanThread = messagingService.getThread(950L);
        assertNotNull(farhanThread.facultyPriority());
        assertTrue(farhanThread.facultyPriority().priorityQualified());

        // Verify ResearchJoinRequest hides facultyPriority from non-owners while exposing to owning PI
        ResearchProject proj = new ResearchProject();
        ReflectionTestUtils.setField(proj, "id", 710L);
        proj.setCreatedBy(profFarhan);
        proj.setTitle("Flood Routing Telemetry");
        proj.setStatus(ResearchProjectStatus.OPEN);

        ResearchJoinRequest joinReq = new ResearchJoinRequest();
        ReflectionTestUtils.setField(joinReq, "id", 610L);
        joinReq.setProject(proj);
        joinReq.setRequester(nusrat);
        joinReq.setInterviewSessionId(888L);

        when(userService.findCurrentUser()).thenReturn(Optional.of(profLukas));
        ResearchJoinRequestResponse peerProfJoinDto = researchService.toJoinResponse(joinReq);
        assertNull(peerProfJoinDto.facultyPriority(), "Peer faculty must never see another PI's priority tag");

        when(userService.findCurrentUser()).thenReturn(Optional.of(profFarhan));
        ResearchJoinRequestResponse ownerJoinDto = researchService.toJoinResponse(joinReq);
        assertNotNull(ownerJoinDto.facultyPriority());
        assertTrue(ownerJoinDto.facultyPriority().priorityQualified());
    }

    @Test
    void faqAndContactWorkflows_defaultFaqActiveOnCreatePreserveActiveOnPartialUpdateAndTransitionContactStatuses() {
        FaqController faqController = new FaqController(faqRepository);
        ContactController contactController = new ContactController(contactRepository);

        Map<Long, Faq> faqStore = new HashMap<>();
        when(faqRepository.save(any(Faq.class))).thenAnswer(inv -> {
            Faq f = inv.getArgument(0);
            if (f.getId() == null) {
                ReflectionTestUtils.setField(f, "id", idSeq.getAndIncrement());
            }
            faqStore.put(f.getId(), f);
            return f;
        });
        when(faqRepository.findById(any())).thenAnswer(inv -> Optional.ofNullable(faqStore.get(inv.getArgument(0, Long.class))));
        when(faqRepository.findAll()).thenAnswer(inv -> new ArrayList<>(faqStore.values()));
        when(faqRepository.findByActiveTrueOrderByCreatedAtAsc()).thenAnswer(inv ->
                faqStore.values().stream().filter(Faq::isActive).toList());

        // 1. Admin creates FAQ without specifying active -> defaults to active=true!
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("admin", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")))
        );
        FaqRequest createFaq = new FaqRequest();
        createFaq.setQuestion("  How does the AI Paper Review Judge protect copyright?  ");
        createFaq.setAnswer("  Only DOI links, public abstracts, and section headings are shared with students.  ");
        // active intentionally left null (simulating frontend faqsCreate({ question, answer }))
        FaqResponse faq1 = faqController.create(createFaq);
        assertTrue(faq1.active(), "Omitting active on POST /faqs must default to active=true");
        assertEquals("How does the AI Paper Review Judge protect copyright?", faq1.question());

        // 2. Partial PUT (active == null) preserves active=true; explicit active=false hides from public
        FaqRequest partialUpdate = new FaqRequest();
        partialUpdate.setQuestion("How does InsightNest protect paper copyright?");
        partialUpdate.setAnswer("Students read via official DOI links; full PDFs stay private to the owning professor.");
        FaqResponse updatedActive = faqController.update(faq1.id(), partialUpdate);
        assertTrue(updatedActive.active(), "Omitting active on PUT /faqs/{id} must preserve existing active state");

        FaqRequest deactivateReq = new FaqRequest();
        deactivateReq.setQuestion(updatedActive.question());
        deactivateReq.setAnswer(updatedActive.answer());
        deactivateReq.setActive(false);
        FaqResponse deactivated = faqController.update(faq1.id(), deactivateReq);
        assertFalse(deactivated.active());

        // Admin sees all FAQs (including inactive); anonymous visitor sees only active FAQs
        assertEquals(1, faqController.list().size());
        SecurityContextHolder.clearContext();
        assertEquals(0, faqController.list().size());

        // 3. Public Contact submission trims & normalizes email; Admin transitions status NEW -> IN_PROGRESS -> RESOLVED
        Map<Long, ContactRequest> contactStore = new HashMap<>();
        when(contactRepository.save(any(ContactRequest.class))).thenAnswer(inv -> {
            ContactRequest c = inv.getArgument(0);
            if (c.getId() == null) {
                ReflectionTestUtils.setField(c, "id", 777L);
            }
            contactStore.put(c.getId(), c);
            return c;
        });
        when(contactRepository.findById(777L)).thenAnswer(inv -> Optional.ofNullable(contactStore.get(777L)));
        when(contactRepository.findAll(any(Pageable.class))).thenAnswer(inv -> {
            Pageable p = inv.getArgument(0);
            return new PageImpl<>(new ArrayList<>(contactStore.values()), p, contactStore.size());
        });

        ContactRequestDto cDto = new ContactRequestDto();
        cDto.setName("  Nusrat Jahan  ");
        cDto.setEmail("  NUSRAT.JAHAN@InsightNest.COM  ");
        cDto.setSubject("  Scholarship Eligibility Enquiry  ");
        cDto.setMessage("  Confirming MEXT research student reference format.  ");

        ContactResponse submitted = contactController.create(cDto);
        assertEquals(777L, submitted.id());
        assertEquals("Nusrat Jahan", submitted.name());
        assertEquals("nusrat.jahan@insightnest.com", submitted.email());
        assertEquals(ContactStatus.NEW, submitted.status());

        Page<ContactResponse> adminPage = contactController.list(PageRequest.of(0, 20));
        assertEquals(1, adminPage.getTotalElements());

        ContactStatusRequest inProgress = new ContactStatusRequest();
        inProgress.setStatus(ContactStatus.IN_PROGRESS);
        assertEquals(ContactStatus.IN_PROGRESS, contactController.updateStatus(777L, inProgress).status());

        ContactStatusRequest resolved = new ContactStatusRequest();
        resolved.setStatus(ContactStatus.RESOLVED);
        assertEquals(ContactStatus.RESOLVED, contactController.updateStatus(777L, resolved).status());
    }
}
