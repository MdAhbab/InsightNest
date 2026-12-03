package com.insightnest.funding;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.dto.FunderWorkspaceResponse;
import com.insightnest.funding.dto.FundingCampaignDetailResponse;
import com.insightnest.funding.dto.FundingLabUpdateRequest;
import com.insightnest.funding.dto.FundingPledgeRequest;
import com.insightnest.funding.dto.FundingPledgeResponse;
import com.insightnest.funding.dto.MyFundingPortfolioResponse;
import com.insightnest.notification.NotificationService;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemType;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FundingDisclosureServiceTest {

    @Mock
    private FundingCampaignRepository campaignRepository;
    @Mock
    private FundingPledgeRepository pledgeRepository;
    @Mock
    private FundingLabUpdateRepository labUpdateRepository;
    @Mock
    private FundingNdaAccessRepository ndaAccessRepository;
    @Mock
    private ResearchProjectRepository researchProjectRepository;
    @Mock
    private UserService userService;
    @Mock
    private NotificationService notificationService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private FundingDisclosureService service;

    @BeforeEach
    void setUp() {
        service = new FundingDisclosureService(
                campaignRepository,
                pledgeRepository,
                labUpdateRepository,
                ndaAccessRepository,
                researchProjectRepository,
                userService,
                notificationService,
                eventPublisher,
                new ObjectMapper()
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

    private FundingCampaign makeFullCampaign(Long id, User researcher, boolean ndaRequired) {
        FundingCampaign c = new FundingCampaign();
        ReflectionTestUtils.setField(c, "id", id);
        c.setTitle("Open River Telemetry");
        c.setField("Earth Sciences");
        c.setInstitution("BUET");
        c.setResearcher(researcher);
        c.setGoalAmountUsd(new BigDecimal("10000.00"));
        c.setRaisedAmountUsd(new BigDecimal("4000.00"));
        c.setBackersCount(2);
        c.setStatus(FundingCampaignStatus.ACTIVE);
        c.setPublicSummary("Deploying open ultrasonic sensors for monsoon forecasting.");
        c.setBudgetBreakdownJson("[{\"category\":\"Hardware\",\"amountUsd\":6000,\"rationale\":\"Sensors\"}]");
        c.setMilestonesJson("[{\"phase\":\"Phase 1\",\"title\":\"Calibration\",\"targetAmountUsd\":4000,\"deliverable\":\"Lab report\",\"completed\":true}]");
        c.setMethodologyDisclosure("1 Hz burst ultrasonic sampling with median filter.");
        c.setEthicsAndRisksDisclosure("Mounted on public bridge piers with local authorization.");
        c.setPreliminaryFindings("Pilot achieved 13.4 cm MAE over 90 days.");
        c.setDataRepoUrl("https://github.com/insightnest-labs/open-river");
        c.setNdaRequiredForDeepDetails(ndaRequired);
        service.applyDisclosureScore(c);
        return c;
    }

    @Test
    void evaluateDisclosureComputesAccurateScoreAndTiers() {
        FundingCampaign basic = new FundingCampaign();
        basic.setPublicSummary("Basic project pitch only.");
        service.applyDisclosureScore(basic);
        assertEquals(25, basic.getDisclosureScore());
        assertEquals(DisclosureTier.BASIC, basic.getDisclosureTier());

        FundingCampaign structured = new FundingCampaign();
        structured.setPublicSummary("Structured pitch.");
        structured.setBudgetBreakdownJson("[{\"category\":\"Lab\",\"amountUsd\":2500,\"rationale\":\"Consumables\"}]");
        structured.setMilestonesJson("[{\"phase\":\"P1\",\"title\":\"Pilot\",\"targetAmountUsd\":2500,\"deliverable\":\"Report\",\"completed\":false}]");
        service.applyDisclosureScore(structured);
        assertEquals(50, structured.getDisclosureScore());
        assertEquals(DisclosureTier.STRUCTURED, structured.getDisclosureTier());

        FundingCampaign verified = new FundingCampaign();
        verified.setPublicSummary("Verified pitch.");
        verified.setBudgetBreakdownJson("[{\"category\":\"Lab\",\"amountUsd\":2500,\"rationale\":\"Consumables\"}]");
        verified.setMilestonesJson("[{\"phase\":\"P1\",\"title\":\"Pilot\",\"targetAmountUsd\":2500,\"deliverable\":\"Report\",\"completed\":false}]");
        verified.setMethodologyDisclosure("Double-blind randomized block protocol.");
        verified.setEthicsAndRisksDisclosure("IRB #2026-04 approved.");
        service.applyDisclosureScore(verified);
        assertEquals(75, verified.getDisclosureScore());
        assertEquals(DisclosureTier.VERIFIED, verified.getDisclosureTier());

        User researcher = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        FundingCampaign openScience = makeFullCampaign(1L, researcher, false);
        assertEquals(100, openScience.getDisclosureScore());
        assertEquals(DisclosureTier.OPEN_SCIENCE, openScience.getDisclosureTier());

        // Malformed budget JSON should earn 0 pts instead of throwing
        FundingCampaign malformed = new FundingCampaign();
        malformed.setPublicSummary("Summary present.");
        malformed.setBudgetBreakdownJson("not-valid-json");
        service.applyDisclosureScore(malformed);
        assertEquals(25, malformed.getDisclosureScore());
    }

    @Test
    void ndaProtectionMasksDeepDetailsUntilUnlockedAndNeverMasksOwner() {
        User researcher = makeUser(10L, "Dr. Anisur", Role.FACULTY);
        User funder = makeUser(20L, "Funder Maya", Role.FUNDER);
        FundingCampaign campaign = makeFullCampaign(5L, researcher, true);

        when(campaignRepository.findById(5L)).thenReturn(Optional.of(campaign));
        when(pledgeRepository.findTop20ByCampaignIdOrderByCreatedAtDesc(5L)).thenReturn(List.of());
        when(labUpdateRepository.findByCampaignIdOrderByCreatedAtDesc(5L)).thenReturn(List.of());

        // 1. Anonymous viewer sees masked deep details but visible ethics
        when(userService.findCurrentUser()).thenReturn(Optional.empty());
        FundingCampaignDetailResponse anonDetail = service.getCampaignDetail(5L);
        assertFalse(anonDetail.ndaUnlocked());
        assertFalse(anonDetail.isOwner());
        assertNull(anonDetail.methodologyDisclosure());
        assertNull(anonDetail.preliminaryFindings());
        assertNull(anonDetail.dataRepoUrl());
        assertNotNull(anonDetail.ethicsAndRisksDisclosure());
        assertNotNull(anonDetail.deepDetailsNotice());
        assertEquals(100, anonDetail.disclosureScore());

        // 2. Signed-in funder unlocks NDA -> sees full technical dossier
        when(userService.getCurrentUser()).thenReturn(funder);
        when(ndaAccessRepository.existsByCampaignIdAndUserId(5L, 20L))
                .thenReturn(false) // first check inside unlockNda
                .thenReturn(true); // check inside toDetail
        when(ndaAccessRepository.save(any(FundingNdaAccess.class))).thenAnswer(inv -> inv.getArgument(0));

        FundingCampaignDetailResponse unlocked = service.unlockNda(5L);
        assertTrue(unlocked.ndaUnlocked());
        assertNotNull(unlocked.methodologyDisclosure());
        assertNotNull(unlocked.preliminaryFindings());
        assertNotNull(unlocked.dataRepoUrl());
        assertNull(unlocked.deepDetailsNotice());
        verify(ndaAccessRepository).save(any(FundingNdaAccess.class));

        // 3. Campaign owner sees full dossier without needing NDA row
        when(userService.findCurrentUser()).thenReturn(Optional.of(researcher));
        FundingCampaignDetailResponse ownerDetail = service.getCampaignDetail(5L);
        assertTrue(ownerDetail.isOwner());
        assertTrue(ownerDetail.ndaUnlocked());
        assertNotNull(ownerDetail.methodologyDisclosure());
    }

    @Test
    void createPledgeUpdatesTotalsMarksFundedAndNotifiesResearcher() {
        User researcher = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        User funder = makeUser(22L, "Impact Funder", Role.FUNDER);
        FundingCampaign campaign = makeFullCampaign(3L, researcher, false);

        when(userService.getCurrentUser()).thenReturn(funder);
        when(campaignRepository.findById(3L)).thenReturn(Optional.of(campaign));
        when(pledgeRepository.save(any(FundingPledge.class))).thenAnswer(inv -> {
            FundingPledge p = inv.getArgument(0);
            ReflectionTestUtils.setField(p, "id", 99L);
            return p;
        });
        when(campaignRepository.save(any(FundingCampaign.class))).thenAnswer(inv -> inv.getArgument(0));

        FundingPledgeRequest req = new FundingPledgeRequest();
        req.setAmountUsd(new BigDecimal("6000.00"));
        req.setFundingType(FundingType.MILESTONE_TRANCHE);
        req.setMilestoneLabel("Phase 2");
        req.setAnonymous(true);
        req.setNote("Excited for open data.");

        FundingPledgeResponse resp = service.createPledge(3L, req);

        assertEquals(new BigDecimal("10000.00"), campaign.getRaisedAmountUsd());
        assertEquals(3, campaign.getBackersCount());
        assertEquals(FundingCampaignStatus.FUNDED, campaign.getStatus());
        assertTrue(resp.anonymous());
        assertNull(resp.funderId());
        assertEquals("Anonymous Funder", resp.funderName());
        assertEquals(FundingCampaignStatus.FUNDED, resp.campaignStatus());

        verify(eventPublisher).publishEvent(any(AuditEvent.class));
        verify(notificationService).notify(eq(researcher), eq("New research funding pledge"), contains("An anonymous funder"));
    }

    @Test
    void createPledgeRejectsNonPositiveAmountAndPausedCampaign() {
        User researcher = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        User funder = makeUser(22L, "Impact Funder", Role.FUNDER);
        when(userService.getCurrentUser()).thenReturn(funder);

        FundingPledgeRequest zeroReq = new FundingPledgeRequest();
        zeroReq.setAmountUsd(BigDecimal.ZERO);
        ApiException zeroEx = assertThrows(ApiException.class, () -> service.createPledge(1L, zeroReq));
        assertEquals(HttpStatus.BAD_REQUEST, zeroEx.getStatus());

        FundingCampaign paused = makeFullCampaign(7L, researcher, false);
        paused.setStatus(FundingCampaignStatus.PAUSED);
        when(campaignRepository.findById(7L)).thenReturn(Optional.of(paused));

        FundingPledgeRequest validReq = new FundingPledgeRequest();
        validReq.setAmountUsd(new BigDecimal("250.00"));
        ApiException pausedEx = assertThrows(ApiException.class, () -> service.createPledge(7L, validReq));
        assertEquals(HttpStatus.BAD_REQUEST, pausedEx.getStatus());
        verify(pledgeRepository, never()).save(any());
    }

    @Test
    void publishLabUpdateRestrictsToOwnerOrAdmin() {
        User researcher = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        User stranger = makeUser(30L, "Other Learner", Role.LEARNER);
        FundingCampaign campaign = makeFullCampaign(4L, researcher, false);

        when(campaignRepository.findById(4L)).thenReturn(Optional.of(campaign));
        when(userService.getCurrentUser()).thenReturn(stranger);

        FundingLabUpdateRequest req = new FundingLabUpdateRequest();
        req.setTitle("Unauthorized update");
        req.setWhatWeDid("Nothing");

        ApiException ex = assertThrows(ApiException.class, () -> service.publishLabUpdate(4L, req));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void getMyPortfolioAggregatesTotalAndUniqueCampaigns() {
        User researcher = makeUser(10L, "Dr. Farhan", Role.FACULTY);
        User funder = makeUser(22L, "Impact Funder", Role.FUNDER);
        FundingCampaign c1 = makeFullCampaign(1L, researcher, false);
        FundingCampaign c2 = makeFullCampaign(2L, researcher, false);

        FundingPledge p1 = new FundingPledge();
        ReflectionTestUtils.setField(p1, "id", 101L);
        p1.setCampaign(c1);
        p1.setFunder(funder);
        p1.setAmountUsd(new BigDecimal("500.00"));
        p1.setFundingType(FundingType.MICRO_GRANT);

        FundingPledge p2 = new FundingPledge();
        ReflectionTestUtils.setField(p2, "id", 102L);
        p2.setCampaign(c1);
        p2.setFunder(funder);
        p2.setAmountUsd(new BigDecimal("750.00"));
        p2.setFundingType(FundingType.MILESTONE_TRANCHE);

        FundingPledge p3 = new FundingPledge();
        ReflectionTestUtils.setField(p3, "id", 103L);
        p3.setCampaign(c2);
        p3.setFunder(funder);
        p3.setAmountUsd(new BigDecimal("1250.00"));
        p3.setFundingType(FundingType.LAB_SPONSORSHIP);

        when(userService.getCurrentUser()).thenReturn(funder);
        when(pledgeRepository.findByFunderIdOrderByCreatedAtDesc(22L)).thenReturn(List.of(p1, p2, p3));

        MyFundingPortfolioResponse portfolio = service.getMyPortfolio();
        assertEquals(new BigDecimal("2500.00"), portfolio.totalFundedUsd());
        assertEquals(3, portfolio.pledgesCount());
        assertEquals(2, portfolio.campaignsSupportedCount());
        assertEquals(3, portfolio.pledges().size());
        assertEquals("IN-GR-2026-0101", portfolio.pledges().get(0).grantRef());
    }

    @Test
    void ndaGatedCampaignCapsTierAtVerifiedAndWorkspaceAggregatesGrantsNdaAndReports() {
        SavedItemRepository savedItemRepo = org.mockito.Mockito.mock(SavedItemRepository.class);
        FundingDisclosureService workspaceService = new FundingDisclosureService(
                campaignRepository,
                pledgeRepository,
                labUpdateRepository,
                ndaAccessRepository,
                researchProjectRepository,
                userService,
                notificationService,
                eventPublisher,
                new ObjectMapper(),
                savedItemRepo
        );

        User researcher = makeUser(10L, "Dr. Anisur", Role.FACULTY);
        User funder = makeUser(25L, "Dr. Arif Chowdhury", Role.FUNDER);

        FundingCampaign ndaCampaign = makeFullCampaign(2L, researcher, true);
        assertEquals(100, ndaCampaign.getDisclosureScore());
        assertEquals(DisclosureTier.VERIFIED, ndaCampaign.getDisclosureTier());

        FundingCampaign shortlisted = makeFullCampaign(4L, researcher, false);
        shortlisted.setTitle("Urban Heat Registry");

        FundingPledge p1 = new FundingPledge();
        ReflectionTestUtils.setField(p1, "id", 7L);
        p1.setCampaign(ndaCampaign);
        p1.setFunder(funder);
        p1.setAmountUsd(new BigDecimal("8500.00"));
        p1.setFundingType(FundingType.MILESTONE_TRANCHE);

        FundingNdaAccess access = new FundingNdaAccess();
        access.setCampaign(ndaCampaign);
        access.setUser(funder);
        access.setAcceptedAt(java.time.Instant.now());

        SavedItem bookmark = new SavedItem();
        bookmark.setUser(funder);
        bookmark.setItemType(SavedItemType.FUNDING_CAMPAIGN);
        bookmark.setItemId(4L);

        FundingLabUpdate update = new FundingLabUpdate();
        ReflectionTestUtils.setField(update, "id", 50L);
        update.setCampaign(ndaCampaign);
        update.setAuthor(researcher);
        update.setTitle("ICP-MS validation complete");
        update.setWhatWeDid("Validated effluent below 6 ppb.");

        when(userService.getCurrentUser()).thenReturn(funder);
        when(pledgeRepository.findByFunderIdOrderByCreatedAtDesc(25L)).thenReturn(List.of(p1));
        when(ndaAccessRepository.findByUserIdOrderByAcceptedAtDesc(25L)).thenReturn(List.of(access));
        when(savedItemRepo.findByUserOrderByCreatedAtDesc(funder)).thenReturn(List.of(bookmark));
        when(campaignRepository.findById(4L)).thenReturn(Optional.of(shortlisted));
        when(labUpdateRepository.countByCampaignId(4L)).thenReturn(0L);
        when(labUpdateRepository.findByCampaignIdOrderByCreatedAtDesc(2L)).thenReturn(List.of(update));
        when(labUpdateRepository.findByCampaignIdOrderByCreatedAtDesc(4L)).thenReturn(List.of());

        FunderWorkspaceResponse ws = workspaceService.getMyWorkspace();
        assertEquals(new BigDecimal("8500.00"), ws.totalCommittedUsd());
        assertEquals(1, ws.activeGrantsCount());
        assertEquals(1, ws.pledgesCount());
        assertEquals(1, ws.completedMilestonesFundedCount());
        assertEquals(100, ws.weightedDisclosureAvg());
        assertEquals(1, ws.unlockedNdaCount());
        assertEquals(1, ws.shortlistedCount());
        assertEquals("IN-GR-2026-0007", ws.pledges().get(0).grantRef());
        assertTrue(ws.pledges().get(0).ndaUnlocked());
        assertEquals(1, ws.labReportsFeed().size());
        assertEquals("BACKED", ws.labReportsFeed().get(0).relation());
    }
}
