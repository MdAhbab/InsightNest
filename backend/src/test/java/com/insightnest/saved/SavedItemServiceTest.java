package com.insightnest.saved;

import com.insightnest.community.BlogPost;
import com.insightnest.community.BlogPostRepository;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.webinar.Webinar;
import com.insightnest.webinar.WebinarRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SavedItemServiceTest {

    @Mock private SavedItemRepository savedItemRepository;
    @Mock private UserService userService;
    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private WebinarRepository webinarRepository;
    @Mock private LibraryResourceRepository libraryResourceRepository;
    @Mock private BlogPostRepository blogPostRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;

    private SavedItemService service;

    @BeforeEach
    void setUp() {
        service = new SavedItemService(
                savedItemRepository, userService, universityRepository, programRepository,
                scholarshipRepository, researchProjectRepository, webinarRepository,
                libraryResourceRepository, blogPostRepository, fundingCampaignRepository,
                academicVenueRepository
        );
    }

    private SavedItem saved(Long id, SavedItemType type, Long itemId) {
        SavedItem s = new SavedItem();
        ReflectionTestUtils.setField(s, "id", id);
        s.setItemType(type);
        s.setItemId(itemId);
        return s;
    }

    @Test
    void enrichesAllNineSavedItemTypesWithTitleSubtitleDeadlineAndRoute() {
        User user = new User();
        ReflectionTestUtils.setField(user, "id", 1L);

        University uni = new University();
        uni.setName("University of Oxford");
        uni.setCity("Oxford");
        uni.setCountry("United Kingdom");
        uni.setRanking(1);
        when(universityRepository.findById(1L)).thenReturn(Optional.of(uni));

        Program prog = new Program();
        prog.setName("MSc Computer Science");
        prog.setType("MSc");
        prog.setUniversity(uni);
        prog.setApplicationDeadline(LocalDate.of(2027, 1, 15));
        when(programRepository.findById(2L)).thenReturn(Optional.of(prog));

        Scholarship sch = new Scholarship();
        sch.setTitle("Clarendon Fund");
        sch.setFunder("Oxford");
        sch.setRegion("UK");
        sch.setDeadline(LocalDate.of(2027, 1, 20));
        when(scholarshipRepository.findById(3L)).thenReturn(Optional.of(sch));

        ResearchProject rp = new ResearchProject();
        rp.setTitle("Monsoon Flood Sensing");
        rp.setLab("Climate Lab");
        rp.setInstitution("BUET");
        rp.setDeadline(LocalDate.of(2027, 2, 1));
        when(researchProjectRepository.findById(4L)).thenReturn(Optional.of(rp));

        Webinar web = new Webinar();
        web.setTitle("Open Science Reproducibility");
        web.setSpeakerAffiliation("MIT");
        web.setScheduledAt(LocalDateTime.of(2027, 3, 10, 15, 0));
        when(webinarRepository.findById(5L)).thenReturn(Optional.of(web));

        LibraryResource res = new LibraryResource();
        res.setTitle("Bangla Benchmark Dataset");
        res.setAuthor("Dr. Tasnim");
        res.setResourceType("DATASET");
        when(libraryResourceRepository.findById(6L)).thenReturn(Optional.of(res));

        BlogPost blog = new BlogPost();
        blog.setTitle("Field Sensor Notes");
        blog.setInstitution("BUET");
        when(blogPostRepository.findById(7L)).thenReturn(Optional.of(blog));

        FundingCampaign camp = new FundingCampaign();
        camp.setTitle("Jamuna Flood Array");
        camp.setInstitution("BUET");
        camp.setField("Earth Sciences");
        camp.setDeadline(LocalDate.of(2027, 4, 1));
        when(fundingCampaignRepository.findById(8L)).thenReturn(Optional.of(camp));

        AcademicVenue venue = new AcademicVenue();
        venue.setName("Conference on Neural Information Processing Systems");
        venue.setShortName("NeurIPS");
        venue.setQuartileOrTier("A*");
        venue.setNextDeadline(LocalDate.of(2027, 5, 15));
        when(academicVenueRepository.findById(9L)).thenReturn(Optional.of(venue));

        when(savedItemRepository.findByUserOrderByCreatedAtDesc(user)).thenReturn(List.of(
                saved(11L, SavedItemType.UNIVERSITY, 1L),
                saved(12L, SavedItemType.PROGRAM, 2L),
                saved(13L, SavedItemType.SCHOLARSHIP, 3L),
                saved(14L, SavedItemType.RESEARCH_PROJECT, 4L),
                saved(15L, SavedItemType.WEBINAR, 5L),
                saved(16L, SavedItemType.RESOURCE, 6L),
                saved(17L, SavedItemType.BLOG_POST, 7L),
                saved(18L, SavedItemType.FUNDING_CAMPAIGN, 8L),
                saved(19L, SavedItemType.VENUE, 9L)
        ));

        List<SavedItemResponse> enriched = service.listEnrichedForUser(user);
        assertEquals(9, enriched.size());
        assertEquals("University of Oxford", enriched.get(0).title());
        assertEquals("#/universities/1", enriched.get(0).route());
        assertEquals("MSc Computer Science", enriched.get(1).title());
        assertEquals(LocalDate.of(2027, 1, 15), enriched.get(1).deadline());
        assertEquals("#/scholarships/3", enriched.get(2).route());
        assertEquals("#/research/4", enriched.get(3).route());
        assertEquals(LocalDate.of(2027, 3, 10), enriched.get(4).deadline());
        assertEquals("#/resources/6", enriched.get(5).route());
        assertEquals("#/blogs/7", enriched.get(6).route());
        assertEquals("#/funding/8", enriched.get(7).route());
        assertEquals("#/publishing?stage=discover&venue=9", enriched.get(8).route());

        // Backward-compatible 1-arg factory remains functional
        SavedItemResponse raw = SavedItemResponse.from(saved(99L, SavedItemType.UNIVERSITY, 1L));
        assertEquals(99L, raw.id());
        assertNull(raw.title());
    }
}
