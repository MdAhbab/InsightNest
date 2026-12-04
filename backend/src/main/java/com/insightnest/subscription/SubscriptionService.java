package com.insightnest.subscription;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.subscription.dto.ActivateSubscriptionRequest;
import com.insightnest.subscription.dto.SubscriptionPerksDto;
import com.insightnest.university.University;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;

@Service
public class SubscriptionService {

    public static final int FREE_MONTHLY_AI_CREDITS = 5;
    public static final double PRICE_PPP_USD = 3.50;
    public static final double PRICE_ANNUAL_MONTHLY_USD = 7.00;
    public static final double PRICE_MONTHLY_USD = 9.00;

    private static final List<String> PPP_EMAIL_SUFFIXES = List.of(
            ".ac.bd", ".edu.bd", ".edu", ".edu.in", ".ac.in", ".edu.pk", ".edu.np",
            ".ac.lk", ".edu.ng", ".ac.ke", ".edu.vn", ".ac.id", ".edu.my", ".edu.ph",
            ".edu.br", ".edu.co", ".edu.pe", ".edu.mx", ".edu.eg", ".edu.gh"
    );

    private static final List<String> EMERGING_REGION_MARKERS = List.of(
            "bangladesh", "dhaka", "buet", "brac university", "sust", "shahjalal",
            "north south university", "khulna", "chittagong", "rajshahi", "jahangirnagar",
            "india", "pakistan", "nepal", "sri lanka", "nigeria", "kenya", "ghana",
            "ethiopia", "egypt", "indonesia", "vietnam", "philippines", "malaysia",
            "brazil", "colombia", "peru", "mexico"
    );

    private static final List<String> FREE_SCHOLAR_PERKS = List.of(
            "5 monthly AI Viva & Embedded Agent runs",
            "Global Academic Atlas & DOI Literature Discovery",
            "Baseline Calibrated Logistic Regression Readiness",
            "Prerequisite Paper Review Verification & Faculty Messaging"
    );

    private static final List<String> RESEARCHER_PRO_PERKS = List.of(
            "Unlimited AI Viva & Embedded Research Agents",
            "Interactive ML What-If Admission Readiness Simulator",
            "Reviewer Point-by-Point Rebuttal Matrix",
            "Full LaTeX, BibTeX & .ics Dossier Export Bundle",
            "Early Scholarship & Grant Deadline Alerts"
    );

    private final UserSubscriptionRepository subscriptionRepository;
    private final UserProfileRepository userProfileRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;

    public SubscriptionService(UserSubscriptionRepository subscriptionRepository,
                               UserProfileRepository userProfileRepository,
                               LearnerProfileRepository learnerProfileRepository,
                               UserService userService,
                               ApplicationEventPublisher eventPublisher) {
        this.subscriptionRepository = subscriptionRepository;
        this.userProfileRepository = userProfileRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public SubscriptionPerksDto getMySubscription() {
        User me = userService.getCurrentUser();
        return getSubscriptionForUser(me);
    }

    @Transactional
    public SubscriptionPerksDto getSubscriptionForUser(User user) {
        UserSubscription sub = ensureSubscriptionEntity(user);
        PppEligibility ppp = detectPppEligibility(user);
        return toDto(sub, ppp);
    }

    @Transactional
    public SubscriptionPerksDto activate(ActivateSubscriptionRequest request) {
        User me = userService.getCurrentUser();
        UserSubscription sub = ensureSubscriptionEntity(me);
        PppEligibility ppp = detectPppEligibility(me);

        BillingCycle requestedCycle = request != null ? request.getBillingCycle() : null;
        if (requestedCycle == null) {
            requestedCycle = ppp.eligible() ? BillingCycle.PPP_SCHOLAR : BillingCycle.MONTHLY;
        }
        if (requestedCycle == BillingCycle.PPP_SCHOLAR && !ppp.eligible()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "Regional PPP Scholar pricing requires a verified .ac.bd, .edu, or emerging-region academic affiliation"
            );
        }

        Instant now = Instant.now();
        long durationDays = requestedCycle == BillingCycle.ANNUAL ? 365L : 30L;

        sub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
        sub.setBillingCycle(requestedCycle);
        sub.setActive(true);
        sub.setActivatedAt(now);
        sub.setRenewsAt(now.plus(durationDays, ChronoUnit.DAYS));
        UserSubscription saved = subscriptionRepository.save(sub);

        eventPublisher.publishEvent(new AuditEvent(
                me,
                "SUBSCRIPTION_ACTIVATED",
                "UserSubscription",
                saved.getId(),
                saved.getPlan().name() + ":" + saved.getBillingCycle().name()
        ));

        return toDto(saved, ppp);
    }

    @Transactional
    public SubscriptionPerksDto cancel() {
        User me = userService.getCurrentUser();
        UserSubscription sub = ensureSubscriptionEntity(me);
        PppEligibility ppp = detectPppEligibility(me);

        sub.setPlan(SubscriptionPlan.FREE_SCHOLAR);
        sub.setBillingCycle(BillingCycle.MONTHLY);
        sub.setActive(true);
        sub.setActivatedAt(null);
        sub.setRenewsAt(null);
        UserSubscription saved = subscriptionRepository.save(sub);

        eventPublisher.publishEvent(new AuditEvent(
                me,
                "SUBSCRIPTION_CANCELED",
                "UserSubscription",
                saved.getId(),
                "Downgraded to FREE_SCHOLAR"
        ));

        return toDto(saved, ppp);
    }

    @Transactional
    public void recordAiCreditUsage(User user) {
        if (user == null) {
            return;
        }
        UserSubscription sub = ensureSubscriptionEntity(user);
        sub.setAiCreditsUsed(sub.getAiCreditsUsed() + 1);
        subscriptionRepository.save(sub);
    }

    public PppEligibility detectPppEligibility(User user) {
        if (user == null) {
            return new PppEligibility(false, null);
        }
        String email = user.getEmail() != null ? user.getEmail().trim().toLowerCase(Locale.ROOT) : "";
        for (String suffix : PPP_EMAIL_SUFFIXES) {
            if (email.endsWith(suffix)) {
                return new PppEligibility(true, "Verified academic email domain (" + suffix + ")");
            }
        }

        University repUni = user.getRepresentedUniversity();
        if (repUni != null) {
            String uniBlob = ((repUni.getName() != null ? repUni.getName() : "") + " "
                    + (repUni.getCountry() != null ? repUni.getCountry() : "")).toLowerCase(Locale.ROOT);
            for (String marker : EMERGING_REGION_MARKERS) {
                if (uniBlob.contains(marker)) {
                    return new PppEligibility(true, "Eligible institutional affiliation (" + repUni.getName() + ")");
                }
            }
        }

        if (userProfileRepository != null) {
            UserProfile up = userProfileRepository.findByUser(user).orElse(null);
            if (up != null && up.getInstitution() != null && !up.getInstitution().isBlank()) {
                String instLower = up.getInstitution().toLowerCase(Locale.ROOT);
                for (String marker : EMERGING_REGION_MARKERS) {
                    if (instLower.contains(marker)) {
                        return new PppEligibility(true, "Eligible scholarly affiliation (" + up.getInstitution() + ")");
                    }
                }
            }
        }

        if (learnerProfileRepository != null) {
            LearnerProfile lp = learnerProfileRepository.findByUser(user).orElse(null);
            if (lp != null) {
                String learnerBlob = ((lp.getNationality() != null ? lp.getNationality() : "") + " "
                        + (lp.getEducationHistory() != null ? lp.getEducationHistory() : "")).toLowerCase(Locale.ROOT);
                for (String marker : EMERGING_REGION_MARKERS) {
                    if (learnerBlob.contains(marker)) {
                        String label = lp.getNationality() != null && !lp.getNationality().isBlank()
                                ? lp.getNationality()
                                : "Emerging-region university scholar";
                        return new PppEligibility(true, "Regional PPP eligibility verified (" + label + ")");
                    }
                }
            }
        }

        return new PppEligibility(false, null);
    }

    private UserSubscription ensureSubscriptionEntity(User user) {
        String currentMonth = YearMonth.now(ZoneOffset.UTC).toString();
        UserSubscription sub = subscriptionRepository.findByUser(user).orElseGet(() -> {
            UserSubscription created = new UserSubscription();
            created.setUser(user);
            created.setPlan(SubscriptionPlan.FREE_SCHOLAR);
            created.setBillingCycle(BillingCycle.MONTHLY);
            created.setActive(true);
            created.setAiCreditsUsed(0);
            created.setUsageMonthKey(currentMonth);
            return subscriptionRepository.save(created);
        });

        if (!currentMonth.equals(sub.getUsageMonthKey())) {
            sub.setAiCreditsUsed(0);
            sub.setUsageMonthKey(currentMonth);
            sub = subscriptionRepository.save(sub);
        }
        return sub;
    }

    private SubscriptionPerksDto toDto(UserSubscription sub, PppEligibility ppp) {
        boolean isPro = sub.isActive() && sub.getPlan() == SubscriptionPlan.RESEARCHER_PRO;
        double monthlyPrice = 0.0;
        if (isPro) {
            monthlyPrice = switch (sub.getBillingCycle()) {
                case PPP_SCHOLAR -> PRICE_PPP_USD;
                case ANNUAL -> PRICE_ANNUAL_MONTHLY_USD;
                case MONTHLY -> PRICE_MONTHLY_USD;
            };
        }

        Integer limit = isPro ? null : FREE_MONTHLY_AI_CREDITS;
        Integer remaining = isPro ? null : Math.max(0, FREE_MONTHLY_AI_CREDITS - sub.getAiCreditsUsed());

        return new SubscriptionPerksDto(
                sub.getPlan(),
                sub.getBillingCycle(),
                sub.isActive(),
                isPro,
                ppp.eligible(),
                ppp.reason(),
                monthlyPrice,
                sub.getAiCreditsUsed(),
                limit,
                remaining,
                isPro,
                isPro,
                isPro,
                isPro,
                isPro,
                sub.getActivatedAt(),
                sub.getRenewsAt(),
                isPro ? RESEARCHER_PRO_PERKS : FREE_SCHOLAR_PERKS
        );
    }

    public record PppEligibility(boolean eligible, String reason) {}
}
