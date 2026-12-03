package com.insightnest.agent;

import com.insightnest.agent.dto.DigestResponse;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.ProfileService;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.publishing.SubmissionPlanRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.resource.LibraryResourceService;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemType;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.webinar.WebinarRegistrationRepository;
import com.insightnest.webinar.WebinarRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AgentAndLibraryV3Test {

    @Mock private ProgramRepository programRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private LibraryResourceRepository resourceRepository;
    @Mock private LearnerProfileRepository learnerProfileRepository;
    @Mock private SavedItemRepository savedItemRepository;
    @Mock private WebinarRegistrationRepository webinarRegistrationRepository;
    @Mock private SubmissionPlanRepository submissionPlanRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private WebinarRepository webinarRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private ProfileService profileService;
    @Mock private UserService userService;

    @Test
    void tokenizePreservesAcademicTwoLetterTokens() {
        Set<String> tokens = HeuristicBrain.tokenize("Looking for AI and ML MSc scholarships in the UK or US for CS");
        assertTrue(tokens.contains("ai"));
        assertTrue(tokens.contains("ml"));
        assertTrue(tokens.contains("uk"));
        assertTrue(tokens.contains("us"));
        assertTrue(tokens.contains("cs"));
        assertFalse(tokens.contains("in"));
        assertFalse(tokens.contains("or"));
    }

    @Test
    void digestSortsChronologicallyIncludesResearchAndFundingAndSetsTrackedFlag() {
        HeuristicBrain brain = new HeuristicBrain(
                programRepository, scholarshipRepository, researchProjectRepository, resourceRepository,
                learnerProfileRepository, savedItemRepository, webinarRegistrationRepository,
                submissionPlanRepository, facultyProfileRepository, fundingCampaignRepository,
                webinarRepository, academicVenueRepository, profileService, userService
        );

        User user = new User();
        ReflectionTestUtils.setField(user, "id", 1L);

        LocalDate today = LocalDate.now();
        Program pLate = new Program();
        ReflectionTestUtils.setField(pLate, "id", 10L);
        pLate.setName("Later Programme");
        pLate.setType("MSc");
        pLate.setApplicationDeadline(today.plusDays(12));

        ResearchProject rpEarly = new ResearchProject();
        ReflectionTestUtils.setField(rpEarly, "id", 20L);
        rpEarly.setTitle("Earlier Lab Opening");
        rpEarly.setLab("Hydro Lab");
        rpEarly.setDeadline(today.plusDays(3));

        FundingCampaign fcMid = new FundingCampaign();
        ReflectionTestUtils.setField(fcMid, "id", 30L);
        fcMid.setTitle("Mid Funding Proposal");
        fcMid.setInstitution("BUET");
        fcMid.setDeadline(today.plusDays(8));

        SavedItem s1 = new SavedItem(); s1.setItemType(SavedItemType.PROGRAM); s1.setItemId(10L);
        SavedItem s2 = new SavedItem(); s2.setItemType(SavedItemType.RESEARCH_PROJECT); s2.setItemId(20L);
        SavedItem s3 = new SavedItem(); s3.setItemType(SavedItemType.FUNDING_CAMPAIGN); s3.setItemId(30L);

        when(profileService.getPreferences(user)).thenReturn(UserPreferencesDto.defaults());
        when(savedItemRepository.findByUserOrderByCreatedAtDesc(user)).thenReturn(List.of(s1, s2, s3));
        when(programRepository.findById(10L)).thenReturn(Optional.of(pLate));
        when(researchProjectRepository.findById(20L)).thenReturn(Optional.of(rpEarly));
        when(fundingCampaignRepository.findById(30L)).thenReturn(Optional.of(fcMid));
        when(submissionPlanRepository.findByUserOrderByTargetDeadlineAscCreatedAtDesc(user)).thenReturn(List.of());
        when(webinarRegistrationRepository.findByUser(user)).thenReturn(List.of());

        DigestResponse digest = brain.digest(user);
        assertEquals(3, digest.urgent().size());
        assertEquals("Earlier Lab Opening", digest.urgent().get(0).title());
        assertEquals("Mid Funding Proposal", digest.urgent().get(1).title());
        assertEquals("Later Programme", digest.urgent().get(2).title());
        assertTrue(digest.urgent().stream().allMatch(d -> d.tracked()));
    }

    @Test
    void libraryResourceDerivesSlidesAndDatasetTypesCorrectly() {
        LibraryResourceService service = new LibraryResourceService(resourceRepository, userService, null, null);
        assertEquals("SLIDES", service.deriveResourceType("ppt"));
        assertEquals("SLIDES", service.deriveResourceType("pptx"));
        assertEquals("DATASET", service.deriveResourceType("csv"));
        assertEquals("DATASET", service.deriveResourceType("json"));
        assertEquals("DATASET", service.deriveResourceType("zip"));
        assertEquals("PAPER", service.deriveResourceType("md"));
        assertEquals("PDF", service.deriveResourceType("pdf"));
    }
}
