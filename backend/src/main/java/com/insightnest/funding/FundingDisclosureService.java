package com.insightnest.funding;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.dto.BudgetItemDto;
import com.insightnest.funding.dto.DisclosurePillarDto;
import com.insightnest.funding.dto.FundingCampaignDetailResponse;
import com.insightnest.funding.dto.FundingCampaignRequest;
import com.insightnest.funding.dto.FundingCampaignSummaryResponse;
import com.insightnest.funding.dto.FundingLabUpdateRequest;
import com.insightnest.funding.dto.FundingLabUpdateResponse;
import com.insightnest.funding.dto.FundingPledgeRequest;
import com.insightnest.funding.dto.FundingPledgeResponse;
import com.insightnest.funding.dto.MilestoneItemDto;
import com.insightnest.funding.dto.MyFundingPortfolioResponse;
import com.insightnest.notification.NotificationService;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.user.dto.UserSummary;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class FundingDisclosureService {

    private static final String PRIVATE_DOSSIER_NOTICE =
            "Private Technical Dossier — Full experimental methodology, preliminary findings, and repository links are available after 1-click confidentiality acknowledgment.";

    private final FundingCampaignRepository campaignRepository;
    private final FundingPledgeRepository pledgeRepository;
    private final FundingLabUpdateRepository labUpdateRepository;
    private final FundingNdaAccessRepository ndaAccessRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final UserService userService;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public FundingDisclosureService(
            FundingCampaignRepository campaignRepository,
            FundingPledgeRepository pledgeRepository,
            FundingLabUpdateRepository labUpdateRepository,
            FundingNdaAccessRepository ndaAccessRepository,
            ResearchProjectRepository researchProjectRepository,
            UserService userService,
            NotificationService notificationService,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper
    ) {
        this.campaignRepository = campaignRepository;
        this.pledgeRepository = pledgeRepository;
        this.labUpdateRepository = labUpdateRepository;
        this.ndaAccessRepository = ndaAccessRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.userService = userService;
        this.notificationService = notificationService;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public record DisclosureEvaluation(
            int score,
            DisclosureTier tier,
            List<DisclosurePillarDto> breakdown
    ) {
    }

    public DisclosureEvaluation evaluateDisclosure(FundingCampaign campaign) {
        List<DisclosurePillarDto> pillars = new ArrayList<>();
        int score = 0;

        boolean hasSummary = hasText(campaign.getPublicSummary());
        int summaryPts = hasSummary ? 25 : 0;
        score += summaryPts;
        pillars.add(new DisclosurePillarDto(
                "publicSummary",
                1,
                "Public Research Summary",
                25,
                summaryPts,
                hasSummary,
                false,
                hasSummary ? "Clear plain-language objective and significance disclosed." : "Not yet disclosed."
        ));

        List<BudgetItemDto> budgetItems = parseBudgetItems(campaign.getBudgetBreakdownJson());
        boolean hasBudget = !budgetItems.isEmpty();
        int budgetPts = hasBudget ? 15 : 0;
        score += budgetPts;
        pillars.add(new DisclosurePillarDto(
                "budgetBreakdown",
                2,
                "Itemized Budget Breakdown",
                15,
                budgetPts,
                hasBudget,
                false,
                hasBudget ? budgetItems.size() + " budget line items itemized with rationale." : "No itemized budget provided."
        ));

        List<MilestoneItemDto> milestones = parseMilestones(campaign.getMilestonesJson());
        boolean hasMilestones = !milestones.isEmpty();
        int milestonePts = hasMilestones ? 10 : 0;
        score += milestonePts;
        pillars.add(new DisclosurePillarDto(
                "milestones",
                2,
                "Milestone Delivery Schedule",
                10,
                milestonePts,
                hasMilestones,
                false,
                hasMilestones ? milestones.size() + " verifiable milestones with deliverables." : "No milestone roadmap provided."
        ));

        boolean ndaDeep = campaign.isNdaRequiredForDeepDetails();

        boolean hasMethod = hasText(campaign.getMethodologyDisclosure());
        int methodPts = hasMethod ? 15 : 0;
        score += methodPts;
        pillars.add(new DisclosurePillarDto(
                "methodologyDisclosure",
                3,
                "Experimental Methodology & Protocol",
                15,
                methodPts,
                hasMethod,
                ndaDeep && hasMethod,
                hasMethod
                        ? (ndaDeep ? "Disclosed inside Private Technical Dossier (1-click NDA)." : "Full study protocol publicly disclosed.")
                        : "Methodology protocol not yet disclosed."
        ));

        boolean hasEthics = hasText(campaign.getEthicsAndRisksDisclosure());
        int ethicsPts = hasEthics ? 10 : 0;
        score += ethicsPts;
        pillars.add(new DisclosurePillarDto(
                "ethicsAndRisksDisclosure",
                3,
                "Ethics, Compliance & Risk Mitigation",
                10,
                ethicsPts,
                hasEthics,
                false,
                hasEthics ? "IRB/ethics review and failure modes documented." : "Ethics and risk analysis not yet provided."
        ));

        boolean hasPrelim = hasText(campaign.getPreliminaryFindings());
        int prelimPts = hasPrelim ? 15 : 0;
        score += prelimPts;
        pillars.add(new DisclosurePillarDto(
                "preliminaryFindings",
                4,
                "Preliminary Findings & Pilot Evidence",
                15,
                prelimPts,
                hasPrelim,
                ndaDeep && hasPrelim,
                hasPrelim
                        ? (ndaDeep ? "Pilot benchmarks included in Private Technical Dossier (1-click NDA)." : "Early pilot data and benchmarks disclosed.")
                        : "No preliminary findings uploaded yet."
        ));

        boolean hasRepo = hasText(campaign.getDataRepoUrl());
        int repoPts = hasRepo ? 10 : 0;
        score += repoPts;
        pillars.add(new DisclosurePillarDto(
                "dataRepoUrl",
                4,
                "Open Code & Dataset Repository",
                10,
                repoPts,
                hasRepo,
                ndaDeep && hasRepo,
                hasRepo
                        ? (ndaDeep ? "Repository link available upon 1-click NDA acknowledgment." : "Reproducible code/data repository linked.")
                        : "No public repository linked."
        ));

        DisclosureTier tier = DisclosureTier.fromScore(score);
        return new DisclosureEvaluation(score, tier, pillars);
    }

    public void applyDisclosureScore(FundingCampaign campaign) {
        DisclosureEvaluation eval = evaluateDisclosure(campaign);
        campaign.setDisclosureScore(eval.score());
        campaign.setDisclosureTier(eval.tier());
    }

    @Transactional(readOnly = true)
    public List<FundingCampaignSummaryResponse> listCampaigns(
            String q,
            String field,
            Integer minDisclosure,
            String sort
    ) {
        String queryLower = q != null ? q.trim().toLowerCase(Locale.ROOT) : "";
        String fieldLower = field != null ? field.trim().toLowerCase(Locale.ROOT) : "";
        int minScore = minDisclosure != null ? Math.max(0, Math.min(100, minDisclosure)) : 0;
        String sortMode = sort != null ? sort.trim().toLowerCase(Locale.ROOT) : "disclosure";

        List<FundingCampaign> all = campaignRepository.findAll();
        List<FundingCampaign> filtered = all.stream()
                .filter(c -> c.getDisclosureScore() >= minScore)
                .filter(c -> fieldLower.isEmpty() || "all".equals(fieldLower)
                        || (c.getField() != null && c.getField().toLowerCase(Locale.ROOT).contains(fieldLower)))
                .filter(c -> queryLower.isEmpty() || matchesQuery(c, queryLower))
                .sorted(buildComparator(sortMode))
                .toList();

        return filtered.stream().map(this::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public FundingCampaignDetailResponse getCampaignDetail(Long id) {
        FundingCampaign campaign = campaignRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Funding campaign not found"));
        Optional<User> currentUser = userService.findCurrentUser();
        return toDetail(campaign, currentUser.orElse(null));
    }

    @Transactional
    public FundingCampaignDetailResponse createCampaign(FundingCampaignRequest request) {
        User researcher = userService.getCurrentUser();
        if (request.getGoalAmountUsd() == null || request.getGoalAmountUsd().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Funding goal must be a positive amount");
        }

        FundingCampaign campaign = new FundingCampaign();
        campaign.setTitle(request.getTitle().trim());
        campaign.setTagline(trimOrNull(request.getTagline()));
        campaign.setField(trimOrNull(request.getField()));
        campaign.setInstitution(trimOrNull(request.getInstitution()));
        campaign.setLab(trimOrNull(request.getLab()));
        campaign.setResearcher(researcher);
        campaign.setGoalAmountUsd(request.getGoalAmountUsd().setScale(2, RoundingMode.HALF_UP));
        campaign.setRaisedAmountUsd(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        campaign.setBackersCount(0);
        campaign.setStatus(FundingCampaignStatus.ACTIVE);
        campaign.setDeadline(request.getDeadline() != null ? request.getDeadline() : LocalDate.now().plusDays(60));
        campaign.setImageUrl(trimOrNull(request.getImageUrl()));

        if (request.getLinkedProjectId() != null) {
            ResearchProject project = researchProjectRepository.findById(request.getLinkedProjectId())
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Linked research project not found"));
            campaign.setLinkedProject(project);
            if (campaign.getInstitution() == null && project.getInstitution() != null) {
                campaign.setInstitution(project.getInstitution());
            }
            if (campaign.getLab() == null && project.getLab() != null) {
                campaign.setLab(project.getLab());
            }
            if (campaign.getField() == null && project.getField() != null) {
                campaign.setField(project.getField());
            }
        }

        campaign.setPublicSummary(trimOrNull(request.getPublicSummary()));
        campaign.setBudgetBreakdownJson(resolveBudgetJson(request));
        campaign.setMilestonesJson(resolveMilestonesJson(request));
        campaign.setMethodologyDisclosure(trimOrNull(request.getMethodologyDisclosure()));
        campaign.setEthicsAndRisksDisclosure(trimOrNull(request.getEthicsAndRisksDisclosure()));
        campaign.setPreliminaryFindings(trimOrNull(request.getPreliminaryFindings()));
        campaign.setDataRepoUrl(trimOrNull(request.getDataRepoUrl()));
        campaign.setNdaRequiredForDeepDetails(request.isNdaRequiredForDeepDetails());

        applyDisclosureScore(campaign);

        FundingCampaign saved = campaignRepository.save(campaign);
        eventPublisher.publishEvent(new AuditEvent(
                researcher,
                "FUNDING_CAMPAIGN_CREATED",
                "FundingCampaign",
                saved.getId(),
                "score=" + saved.getDisclosureScore() + ",tier=" + saved.getDisclosureTier()
        ));
        return toDetail(saved, researcher);
    }

    @Transactional
    public FundingPledgeResponse createPledge(Long campaignId, FundingPledgeRequest request) {
        User funder = userService.getCurrentUser();
        if (request.getAmountUsd() == null || request.getAmountUsd().compareTo(BigDecimal.ZERO) <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Pledge amount must be positive");
        }

        FundingCampaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Funding campaign not found"));

        if (campaign.getStatus() == FundingCampaignStatus.PAUSED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "This funding campaign is currently paused");
        }

        BigDecimal normalizedAmount = request.getAmountUsd().setScale(2, RoundingMode.HALF_UP);
        FundingPledge pledge = new FundingPledge();
        pledge.setCampaign(campaign);
        pledge.setFunder(funder);
        pledge.setAmountUsd(normalizedAmount);
        pledge.setFundingType(request.getFundingType() != null ? request.getFundingType() : FundingType.MICRO_GRANT);
        pledge.setMilestoneLabel(trimOrNull(request.getMilestoneLabel()));
        pledge.setAnonymous(request.isAnonymous());
        pledge.setNote(trimOrNull(request.getNote()));

        FundingPledge savedPledge = pledgeRepository.save(pledge);

        BigDecimal currentRaised = campaign.getRaisedAmountUsd() != null ? campaign.getRaisedAmountUsd() : BigDecimal.ZERO;
        BigDecimal newRaised = currentRaised.add(normalizedAmount).setScale(2, RoundingMode.HALF_UP);
        campaign.setRaisedAmountUsd(newRaised);
        campaign.setBackersCount(campaign.getBackersCount() + 1);
        if (campaign.getGoalAmountUsd() != null
                && campaign.getGoalAmountUsd().compareTo(BigDecimal.ZERO) > 0
                && newRaised.compareTo(campaign.getGoalAmountUsd()) >= 0) {
            campaign.setStatus(FundingCampaignStatus.FUNDED);
        }
        campaignRepository.save(campaign);

        eventPublisher.publishEvent(new AuditEvent(
                funder,
                "FUNDING_PLEDGE_CREATED",
                "FundingCampaign",
                campaign.getId(),
                "amountUsd=" + normalizedAmount + ",type=" + savedPledge.getFundingType()
        ));

        if (notificationService != null && campaign.getResearcher() != null) {
            String backerLabel = savedPledge.isAnonymous() ? "An anonymous funder" : funder.getFullName();
            String msg = backerLabel + " pledged $" + normalizedAmount.stripTrailingZeros().toPlainString()
                    + " (" + savedPledge.getFundingType().name().replace('_', ' ').toLowerCase(Locale.ROOT)
                    + ") to \"" + campaign.getTitle() + "\".";
            notificationService.notify(campaign.getResearcher(), "New research funding pledge", msg);
        }

        return FundingPledgeResponse.fromPublic(savedPledge);
    }

    @Transactional
    public FundingCampaignDetailResponse unlockNda(Long campaignId) {
        User currentUser = userService.getCurrentUser();
        FundingCampaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Funding campaign not found"));

        if (!ndaAccessRepository.existsByCampaignIdAndUserId(campaignId, currentUser.getId())) {
            FundingNdaAccess access = new FundingNdaAccess();
            access.setCampaign(campaign);
            access.setUser(currentUser);
            access.setAcceptedAt(Instant.now());
            ndaAccessRepository.save(access);
            eventPublisher.publishEvent(new AuditEvent(
                    currentUser,
                    "FUNDING_NDA_ACCEPTED",
                    "FundingCampaign",
                    campaign.getId(),
                    "Unlocked private technical dossier"
            ));
        }

        return toDetail(campaign, currentUser);
    }

    @Transactional
    public FundingLabUpdateResponse publishLabUpdate(Long campaignId, FundingLabUpdateRequest request) {
        User currentUser = userService.getCurrentUser();
        FundingCampaign campaign = campaignRepository.findById(campaignId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Funding campaign not found"));

        if (!isOwnerOrAdmin(campaign, currentUser)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only the campaign researcher or an admin can publish lab updates");
        }

        FundingLabUpdate update = new FundingLabUpdate();
        update.setCampaign(campaign);
        update.setAuthor(currentUser);
        update.setTitle(request.getTitle().trim());
        update.setWhatWeDid(request.getWhatWeDid().trim());
        update.setFindings(trimOrNull(request.getFindings()));
        update.setSpendSummary(trimOrNull(request.getSpendSummary()));
        update.setNextMilestone(trimOrNull(request.getNextMilestone()));

        FundingLabUpdate saved = labUpdateRepository.save(update);
        eventPublisher.publishEvent(new AuditEvent(
                currentUser,
                "FUNDING_LAB_UPDATE_PUBLISHED",
                "FundingCampaign",
                campaign.getId(),
                saved.getTitle()
        ));

        return FundingLabUpdateResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public MyFundingPortfolioResponse getMyPortfolio() {
        User currentUser = userService.getCurrentUser();
        List<FundingPledge> pledges = pledgeRepository.findByFunderIdOrderByCreatedAtDesc(currentUser.getId());

        BigDecimal total = BigDecimal.ZERO;
        Set<Long> uniqueCampaignIds = new LinkedHashSet<>();
        List<MyFundingPortfolioResponse.MyPledgeItem> items = new ArrayList<>();

        for (FundingPledge p : pledges) {
            if (p.getAmountUsd() != null) {
                total = total.add(p.getAmountUsd());
            }
            FundingCampaign c = p.getCampaign();
            if (c != null && c.getId() != null) {
                uniqueCampaignIds.add(c.getId());
            }
            items.add(new MyFundingPortfolioResponse.MyPledgeItem(
                    p.getId(),
                    c != null ? c.getId() : null,
                    c != null ? c.getTitle() : "Research Campaign",
                    c != null ? c.getInstitution() : null,
                    c != null ? c.getField() : null,
                    c != null && c.getResearcher() != null ? c.getResearcher().getFullName() : null,
                    c != null ? c.getStatus() : null,
                    c != null ? c.getDisclosureScore() : 0,
                    c != null ? c.getDisclosureTier() : DisclosureTier.BASIC,
                    c != null ? c.getGoalAmountUsd() : BigDecimal.ZERO,
                    c != null ? c.getRaisedAmountUsd() : BigDecimal.ZERO,
                    p.getAmountUsd(),
                    p.getFundingType(),
                    p.getMilestoneLabel(),
                    p.isAnonymous(),
                    p.getNote(),
                    p.getCreatedAt()
            ));
        }

        return new MyFundingPortfolioResponse(
                total.setScale(2, RoundingMode.HALF_UP),
                pledges.size(),
                uniqueCampaignIds.size(),
                items
        );
    }

    private FundingCampaignSummaryResponse toSummary(FundingCampaign c) {
        List<BudgetItemDto> budgets = parseBudgetItems(c.getBudgetBreakdownJson());
        List<MilestoneItemDto> milestones = parseMilestones(c.getMilestonesJson());
        long updatesCount = labUpdateRepository.countByCampaignId(c.getId());
        return new FundingCampaignSummaryResponse(
                c.getId(),
                c.getTitle(),
                c.getTagline(),
                c.getField(),
                c.getInstitution(),
                c.getLab(),
                UserSummary.from(c.getResearcher()),
                c.getLinkedProject() != null ? c.getLinkedProject().getId() : null,
                c.getLinkedProject() != null ? c.getLinkedProject().getTitle() : null,
                c.getGoalAmountUsd(),
                c.getRaisedAmountUsd(),
                computeProgressPct(c.getRaisedAmountUsd(), c.getGoalAmountUsd()),
                c.getBackersCount(),
                c.getStatus(),
                c.getDeadline(),
                c.getImageUrl(),
                c.getPublicSummary(),
                c.isNdaRequiredForDeepDetails(),
                c.getDisclosureScore(),
                c.getDisclosureTier(),
                budgets.size(),
                milestones.size(),
                updatesCount,
                c.getCreatedAt()
        );
    }

    private FundingCampaignDetailResponse toDetail(FundingCampaign c, User viewer) {
        boolean isOwner = isOwnerOrAdmin(c, viewer);
        boolean ndaUnlocked = !c.isNdaRequiredForDeepDetails()
                || isOwner
                || (viewer != null && viewer.getId() != null
                && ndaAccessRepository.existsByCampaignIdAndUserId(c.getId(), viewer.getId()));

        boolean maskDeep = c.isNdaRequiredForDeepDetails() && !ndaUnlocked && !isOwner;
        DisclosureEvaluation eval = evaluateDisclosure(c);
        List<BudgetItemDto> budgets = parseBudgetItems(c.getBudgetBreakdownJson());
        List<MilestoneItemDto> milestones = parseMilestones(c.getMilestonesJson());

        List<FundingPledgeResponse> recentPledges = c.getId() != null
                ? pledgeRepository.findTop20ByCampaignIdOrderByCreatedAtDesc(c.getId()).stream()
                .map(FundingPledgeResponse::fromPublic).toList()
                : List.of();

        List<FundingLabUpdateResponse> labUpdates = c.getId() != null
                ? labUpdateRepository.findByCampaignIdOrderByCreatedAtDesc(c.getId()).stream()
                .map(FundingLabUpdateResponse::from).toList()
                : List.of();

        return new FundingCampaignDetailResponse(
                c.getId(),
                c.getTitle(),
                c.getTagline(),
                c.getField(),
                c.getInstitution(),
                c.getLab(),
                UserSummary.from(c.getResearcher()),
                c.getLinkedProject() != null ? c.getLinkedProject().getId() : null,
                c.getLinkedProject() != null ? c.getLinkedProject().getTitle() : null,
                c.getGoalAmountUsd(),
                c.getRaisedAmountUsd(),
                computeProgressPct(c.getRaisedAmountUsd(), c.getGoalAmountUsd()),
                c.getBackersCount(),
                c.getStatus(),
                c.getDeadline(),
                c.getImageUrl(),
                c.getPublicSummary(),
                c.getBudgetBreakdownJson(),
                budgets,
                c.getMilestonesJson(),
                milestones,
                maskDeep ? null : c.getMethodologyDisclosure(),
                c.getEthicsAndRisksDisclosure(),
                maskDeep ? null : c.getPreliminaryFindings(),
                maskDeep ? null : c.getDataRepoUrl(),
                c.isNdaRequiredForDeepDetails(),
                ndaUnlocked,
                isOwner,
                maskDeep ? PRIVATE_DOSSIER_NOTICE : null,
                eval.score(),
                eval.tier(),
                eval.breakdown(),
                recentPledges,
                labUpdates,
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }

    private boolean isOwnerOrAdmin(FundingCampaign campaign, User user) {
        if (user == null) {
            return false;
        }
        if (user.getRoles() != null && user.getRoles().contains(Role.ADMIN)) {
            return true;
        }
        return campaign.getResearcher() != null
                && campaign.getResearcher().getId() != null
                && campaign.getResearcher().getId().equals(user.getId());
    }

    private boolean matchesQuery(FundingCampaign c, String q) {
        return containsLower(c.getTitle(), q)
                || containsLower(c.getTagline(), q)
                || containsLower(c.getField(), q)
                || containsLower(c.getInstitution(), q)
                || containsLower(c.getLab(), q)
                || containsLower(c.getPublicSummary(), q)
                || (c.getResearcher() != null && containsLower(c.getResearcher().getFullName(), q));
    }

    private boolean containsLower(String value, String q) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(q);
    }

    private Comparator<FundingCampaign> buildComparator(String sort) {
        return switch (sort) {
            case "raised" -> Comparator.comparing(
                    (FundingCampaign c) -> c.getRaisedAmountUsd() != null ? c.getRaisedAmountUsd() : BigDecimal.ZERO,
                    Comparator.reverseOrder()
            ).thenComparing(FundingCampaign::getDisclosureScore, Comparator.reverseOrder());
            case "deadline" -> Comparator.comparing(
                    FundingCampaign::getDeadline,
                    Comparator.nullsLast(Comparator.naturalOrder())
            ).thenComparing(FundingCampaign::getDisclosureScore, Comparator.reverseOrder());
            case "newest" -> Comparator.comparing(
                    FundingCampaign::getCreatedAt,
                    Comparator.nullsLast(Comparator.reverseOrder())
            ).thenComparing(FundingCampaign::getId, Comparator.nullsLast(Comparator.reverseOrder()));
            default -> Comparator.comparingInt(FundingCampaign::getDisclosureScore).reversed()
                    .thenComparing(
                            (FundingCampaign c) -> c.getRaisedAmountUsd() != null ? c.getRaisedAmountUsd() : BigDecimal.ZERO,
                            Comparator.reverseOrder()
                    );
        };
    }

    private int computeProgressPct(BigDecimal raised, BigDecimal goal) {
        if (raised == null || goal == null || goal.compareTo(BigDecimal.ZERO) <= 0) {
            return 0;
        }
        BigDecimal pct = raised.multiply(BigDecimal.valueOf(100))
                .divide(goal, 0, RoundingMode.HALF_UP);
        return Math.min(100, Math.max(0, pct.intValue()));
    }

    private String resolveBudgetJson(FundingCampaignRequest req) {
        if (req.getBudgetItems() != null && !req.getBudgetItems().isEmpty()) {
            List<BudgetItemDto> valid = req.getBudgetItems().stream()
                    .filter(b -> b != null && hasText(b.category())
                            && b.amountUsd() != null && b.amountUsd().compareTo(BigDecimal.ZERO) > 0)
                    .toList();
            if (!valid.isEmpty()) {
                try {
                    return objectMapper.writeValueAsString(valid);
                } catch (JsonProcessingException ignored) {
                    return null;
                }
            }
        }
        return trimOrNull(req.getBudgetBreakdownJson());
    }

    private String resolveMilestonesJson(FundingCampaignRequest req) {
        if (req.getMilestones() != null && !req.getMilestones().isEmpty()) {
            List<MilestoneItemDto> valid = req.getMilestones().stream()
                    .filter(m -> m != null && hasText(m.title()))
                    .toList();
            if (!valid.isEmpty()) {
                try {
                    return objectMapper.writeValueAsString(valid);
                } catch (JsonProcessingException ignored) {
                    return null;
                }
            }
        }
        return trimOrNull(req.getMilestonesJson());
    }

    public List<BudgetItemDto> parseBudgetItems(String json) {
        if (!hasText(json)) {
            return List.of();
        }
        try {
            List<BudgetItemDto> items = objectMapper.readValue(json, new TypeReference<>() {
            });
            if (items == null) {
                return List.of();
            }
            return items.stream()
                    .filter(b -> b != null && hasText(b.category())
                            && b.amountUsd() != null && b.amountUsd().compareTo(BigDecimal.ZERO) > 0)
                    .toList();
        } catch (Exception ex) {
            return List.of();
        }
    }

    public List<MilestoneItemDto> parseMilestones(String json) {
        if (!hasText(json)) {
            return List.of();
        }
        try {
            List<MilestoneItemDto> items = objectMapper.readValue(json, new TypeReference<>() {
            });
            if (items == null) {
                return List.of();
            }
            return items.stream()
                    .filter(m -> m != null && hasText(m.title()))
                    .toList();
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static boolean hasText(String s) {
        return s != null && !s.trim().isEmpty();
    }

    private static String trimOrNull(String s) {
        if (s == null) {
            return null;
        }
        String trimmed = s.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
