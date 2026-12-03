package com.insightnest.community;

import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Component
@Order(21)
public class CommunityDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(CommunityDataSeeder.class);

    private final BlogPostRepository blogPostRepository;
    private final BlogCommentRepository blogCommentRepository;
    private final BlogLikeRepository blogLikeRepository;
    private final UserFollowRepository userFollowRepository;
    private final UserRepository userRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final CommunityService communityService;

    public CommunityDataSeeder(
            BlogPostRepository blogPostRepository,
            BlogCommentRepository blogCommentRepository,
            BlogLikeRepository blogLikeRepository,
            UserFollowRepository userFollowRepository,
            UserRepository userRepository,
            ResearchProjectRepository researchProjectRepository,
            FundingCampaignRepository fundingCampaignRepository,
            CommunityService communityService
    ) {
        this.blogPostRepository = blogPostRepository;
        this.blogCommentRepository = blogCommentRepository;
        this.blogLikeRepository = blogLikeRepository;
        this.userFollowRepository = userFollowRepository;
        this.userRepository = userRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.communityService = communityService;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (blogPostRepository.count() > 0) {
            return;
        }

        List<User> allUsers = userRepository.findAll();
        if (allUsers.isEmpty()) {
            log.info("CommunityDataSeeder skipped: no users found in database yet.");
            return;
        }

        List<User> faculty = allUsers.stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.FACULTY))
                .toList();
        List<User> learners = allUsers.stream()
                .filter(u -> u.getRoles() != null && u.getRoles().contains(Role.LEARNER))
                .toList();

        User farhan = findByEmailOrFallback(allUsers, "farhan.rahman@insightnest.com", faculty, 0);
        User sabina = findByEmailOrFallback(allUsers, "sabina.yasmin@insightnest.com", faculty, 1);
        User tasnim = findByEmailOrFallback(allUsers, "tasnim.ferdous@insightnest.com", faculty, 2);
        User anisur = findByEmailOrFallback(allUsers, "anisur.chowdhury@insightnest.com", faculty, 3);
        User nusrat = findByEmailOrFallback(allUsers, "nusrat.jahan@insightnest.com", learners, 0);
        User rafiul = findByEmailOrFallback(allUsers, "rafiul.islam@insightnest.com", learners, 1);
        User imran = findByEmailOrFallback(allUsers, "imran.chowdhury@insightnest.com", learners, 2);
        User tanjila = findByEmailOrFallback(allUsers, "tanjila.akter@insightnest.com", learners, 3);

        List<ResearchProject> projects = researchProjectRepository.findAll();
        List<FundingCampaign> campaigns = fundingCampaignRepository.findAll();

        Long floodProjectId = findProjectId(projects, "flood");
        Long nlpProjectId = findProjectId(projects, "bangla");
        Long floodCampaignId = findCampaignId(campaigns, "jamuna");
        Long ceramicCampaignId = findCampaignId(campaigns, "ceramic");

        BlogPost p1 = createPost(
                "How We Calibrate Low-Cost Ultrasonic River Gauges Against Monsoon Drift",
                "Field notes from deploying LoRaWAN flood sensors across Sirajganj — including thermal drift curves, debris outlier filtering, and open CRPS verification.",
                """
                ## Why bench accuracy fails on a monsoon river

                In a clean calibration tank, a $35 ultrasonic transducer easily reads within +/- 0.8 cm. On the Jamuna floodplain at 38 degrees Celsius and 94% relative humidity, speed-of-sound variation and floating water hyacinth quickly introduce 15 cm spikes unless your firmware handles both.

                ### Three field practices that saved our dataset
                1. **Burst median sampling:** Instead of taking one ping every ten minutes, each node bursts at 1 Hz for 30 seconds and transmits the interquartile median alongside raw variance. High variance flags debris automatically.
                2. **On-board temperature compensation:** Every enclosure carries a shielded thermistor mounted outside the solar-heated lid so acoustic velocity is corrected before distance conversion.
                3. **Rolling monsoon-year validation:** Never split river time series randomly. We evaluate every forecasting model strictly on held-out monsoon seasons using Continuous Ranked Probability Score (CRPS) so alert thresholds reflect real lead time.

                ### Open artifacts
                Every calibration script, enclosure CAD file, and station metadata table is linked to our active funding campaign so other South Asian hydrology teams can replicate the node for under $400.
                """,
                BlogCategory.METHODOLOGY,
                "climate, hydrology, sensors, open-science",
                farhan,
                "BUET · Climate Intelligence Lab",
                floodProjectId,
                floodCampaignId
        );

        BlogPost p2 = createPost(
                "What Makes a Professor Actually Reply to a Cold Research Email",
                "A candid rubric from reading 300+ prospective student messages every semester — and why reading two lab papers beats a five-page CV.",
                """
                ## The 90-second inbox reality

                Faculty inboxes peak right before fall and spring deadlines. Most generic emails fail in the first two sentences because they could have been copy-pasted to fifty different departments.

                ### The four-part structure that earns a reply
                - **Specific reading anchor:** Cite one concrete finding, limitation, or dataset table from a recent paper or uploaded lab note from that group. Show you actually read the work.
                - **Tight problem bridge:** In two sentences, connect a skill or mini-experiment you completed to an open gap in that exact paper.
                - **Focused artifact link:** Link a single clean GitHub repository, reproducible notebook, or 1-page research note rather than attaching four zip files.
                - **Low-friction ask:** Ask whether the lab expects openings for the upcoming cycle and if there is a prerequisite reading you should finish before requesting a 15-minute chat.

                ### Before you hit send
                Complete the faculty member's required readings on their Hub first. Arriving with thoughtful questions on their methodology signals immediately that you can contribute from week one.
                """,
                BlogCategory.CAREER_GUIDE,
                "grad-school, faculty-outreach, mentorship",
                sabina,
                "BRAC University · Urban Studies Centre",
                null,
                null
        );

        BlogPost p3 = createPost(
                "Building a Contamination-Free Bangla Academic NLP Evaluation Split",
                "Lessons from double-annotating 3,000 Bangla and Banglish student counseling queries with Cohen's kappa above 0.85.",
                """
                ## Code-switching is not noise — it is the real distribution

                When we began collecting real academic advising questions from undergraduates across Sylhet and Dhaka, over a third mixed Bangla syntax with English terms like *SOP*, *CGPA waiver*, *assistantship*, and *IELTS band*. Off-the-shelf translation pipelines mangled eligibility conditions in nearly 22% of cases.

                ### Designing an honest benchmark
                1. **Double blind annotation:** Every prompt is labeled independently by two trained annotators for intent, citation span, and factual constraint.
                2. **Entity-isolated test splits:** We hold out entire universities and scholarship schemes from the training set so models cannot memorize surface templates.
                3. **Fair annotator attribution:** All student annotators receive transparent per-batch stipends and formal credit in the dataset datasheet and manuscript.

                We welcome collaborators comfortable with Bangla linguistics, Python evaluation harnesses, or error analysis on hallucinated admission rules.
                """,
                BlogCategory.RESEARCH_NOTE,
                "nlp, bangla, datasets, reproducibility",
                tasnim,
                "SUST · Language Technology Lab",
                nlpProjectId,
                null
        );

        BlogPost p4 = createPost(
                "Why Disclosure-First Micro-Grants Outperform 40-Page Grant PDFs",
                "How itemized budgets, verifiable milestones, and 1-click NDA technical dossiers cut seed-funding friction without sacrificing scientific rigor.",
                """
                ## The valley of death for $10k–$25k pilot studies

                Traditional national and international grant cycles take nine to fourteen months from letter of intent to disbursement. That timeline works for multi-year consortia, but it stalls agile pilot fieldwork, ceramic water assays, and student-led dataset sprints.

                ### Transparency replaces bureaucracy
                When researchers publish a structured 4-level disclosure upfront — plain-language significance, an itemized budget with rationale, concrete phase milestones, ethics/IRB status, and pilot benchmarks — science funders can evaluate credibility in twenty minutes instead of six months.

                ### Balancing openness with IP protection
                Not every material synthesis recipe can sit on public GitHub before humanitarian licensing clears. Using a **1-click NDA Technical Dossier** lets funders verify sintering temperatures and third-party ICP-MS curves immediately while protecting university transfer terms.
                """,
                BlogCategory.OPEN_SCIENCE,
                "open-science, funding, grant-transparency",
                anisur,
                "University of Dhaka · Clean Water Materials Lab",
                null,
                ceramicCampaignId
        );

        BlogPost p5 = createPost(
                "Reproducible ML Ablations on a Student Budget: Our 6-Check Pre-Submission List",
                "How our graduate study group eliminated seed-luck variance and slashed compute spend by 60% before submitting to top venues.",
                """
                ## Stop tuning hyperparameters on the test set

                After auditing twelve undergraduate and MSc thesis repositories in our reading circle, we found the same three reproducibility bugs showing up again and again: untracked preprocessing scalers fit on the full dataset, single random seeds reported as breakthroughs, and missing compute budgets.

                ### Our lightweight lab checklist
                - Lock data splits with deterministic hashes and verify zero leakage between train/val/test.
                - Report mean and standard deviation across at least 3–5 seeds alongside a simple classical baseline (TF-IDF, logistic regression, or GBDT).
                - Log wall-clock runtime, parameter count, and peak memory so reviewers can judge practical efficiency.
                - Archive a 1-command `reproduce.sh` script that regenerates Table 1 from cached predictions.

                Classical baselines often surprise you — knowing where a fast deterministic model already scores 92% tells you exactly where extra complexity is actually warranted.
                """,
                BlogCategory.METHODOLOGY,
                "ml, reproducibility, grad-school, open-science",
                nusrat,
                "University of Dhaka · CSE Scholar",
                floodProjectId,
                null
        );

        BlogPost p6 = createPost(
                "Inside Our First 40-Household Water Filter Field Trial in Rajshahi",
                "What classroom chemical engineering never warned us about: gravity flow rates, monsoon clay moisture, and earning family trust.",
                """
                ## Lab columns don't have dinner schedules

                In the laboratory, a 1.1 L/hour filter flow rate looked completely acceptable on paper. In a rural household cooking for six people, anything slower than 1.8 L/hour gets bypassed by week three.

                ### Adapting hardware to real life
                By adjusting our sawdust porogen grain window from 120 um to 180–250 um, we raised gravity flow to 1.9 L/hour while keeping effluent arsenic under 4 ppb across 16 weeks of field sampling. Equally important was involving village potters directly in kiln firing schedules so replacement cores stay locally repairable and affordable.

                Every Lab Report update we post on InsightNest includes both the wins and the failed firings — because negative lab results save the next team months.
                """,
                BlogCategory.LAB_STORY,
                "water, fieldwork, engineering, open-science",
                tanjila,
                "Clean Water Field Fellow",
                null,
                ceramicCampaignId
        );

        // Seed likes
        seedLike(p1, nusrat);
        seedLike(p1, rafiul);
        seedLike(p1, imran);
        seedLike(p1, sabina);
        seedLike(p2, nusrat);
        seedLike(p2, rafiul);
        seedLike(p2, tanjila);
        seedLike(p3, nusrat);
        seedLike(p3, imran);
        seedLike(p4, farhan);
        seedLike(p4, rafiul);
        seedLike(p5, tasnim);
        seedLike(p5, imran);
        seedLike(p6, anisur);
        seedLike(p6, nusrat);

        // Seed comments
        seedComment(p1, nusrat, "The burst-median debris filter solved the exact noise spikes we saw on our Brahmaputra gauge dataset! Are you publishing the CAD step files for the thermistor shield too?");
        seedComment(p1, farhan, "Yes — both the STEP files and the 3D-print tolerance notes will go into the GitHub repo right after Phase 2 pier mounts are verified.");
        seedComment(p2, rafiul, "This rubric should be required reading for every final-year undergrad. Referencing one concrete limitation in a lab's latest paper doubled my response rate.");
        seedComment(p3, imran, "Really glad Banglish code-switching gets its own evaluation slice. Looking forward to testing lightweight quantized models on the dev set.");
        seedComment(p4, farhan, "Agreed — writing a 100% disclosure card took us one afternoon and gave funders way sharper visibility than a 30-page narrative PDF.");
        seedComment(p5, tasnim, "Sharing this 6-check ablation list with our Language Technology Lab students this week.");

        // Seed follow graph
        seedFollow(nusrat, farhan);
        seedFollow(nusrat, sabina);
        seedFollow(nusrat, tasnim);
        seedFollow(rafiul, farhan);
        seedFollow(rafiul, tasnim);
        seedFollow(imran, tasnim);
        seedFollow(imran, anisur);
        seedFollow(tanjila, anisur);
        seedFollow(tanjila, sabina);
        seedFollow(farhan, anisur);
        seedFollow(sabina, farhan);

        log.info("CommunityDataSeeder seeded 6 academic blog posts, comments, likes, and follow graph.");
    }

    private BlogPost createPost(
            String title,
            String summary,
            String bodyMarkdown,
            BlogCategory category,
            String tags,
            User author,
            String institution,
            Long linkedProjectId,
            Long linkedCampaignId
    ) {
        BlogPost post = new BlogPost();
        post.setTitle(title);
        post.setSummary(summary);
        post.setBodyMarkdown(bodyMarkdown.trim());
        post.setCategory(category);
        post.setTags(tags);
        post.setReadMinutes(communityService.computeReadMinutes(bodyMarkdown));
        post.setAuthor(author);
        post.setInstitution(institution);
        post.setLinkedProjectId(linkedProjectId);
        post.setLinkedCampaignId(linkedCampaignId);
        post.setLikesCount(0);
        post.setCommentsCount(0);
        return blogPostRepository.save(post);
    }

    private void seedLike(BlogPost post, User user) {
        if (post.getId() == null || user.getId() == null) {
            return;
        }
        if (!blogLikeRepository.existsByPostIdAndUserId(post.getId(), user.getId())) {
            BlogLike like = new BlogLike();
            like.setPost(post);
            like.setUser(user);
            blogLikeRepository.save(like);
            post.setLikesCount(post.getLikesCount() + 1);
            blogPostRepository.save(post);
        }
    }

    private void seedComment(BlogPost post, User author, String body) {
        BlogComment comment = new BlogComment();
        comment.setPost(post);
        comment.setAuthor(author);
        comment.setBody(body);
        blogCommentRepository.save(comment);
        post.setCommentsCount(post.getCommentsCount() + 1);
        blogPostRepository.save(post);
    }

    private void seedFollow(User follower, User target) {
        if (follower.getId() == null || target.getId() == null || follower.getId().equals(target.getId())) {
            return;
        }
        if (!userFollowRepository.existsByFollowerIdAndTargetId(follower.getId(), target.getId())) {
            UserFollow follow = new UserFollow();
            follow.setFollower(follower);
            follow.setTarget(target);
            userFollowRepository.save(follow);
        }
    }

    private User findByEmailOrFallback(List<User> allUsers, String email, List<User> preferredGroup, int index) {
        return allUsers.stream()
                .filter(u -> email.equalsIgnoreCase(u.getEmail()))
                .findFirst()
                .orElseGet(() -> {
                    if (!preferredGroup.isEmpty()) {
                        return preferredGroup.get(index % preferredGroup.size());
                    }
                    return allUsers.get(index % allUsers.size());
                });
    }

    private Long findProjectId(List<ResearchProject> projects, String keyword) {
        String kw = keyword.toLowerCase(Locale.ROOT);
        return projects.stream()
                .filter(p -> p.getTitle() != null && p.getTitle().toLowerCase(Locale.ROOT).contains(kw))
                .map(ResearchProject::getId)
                .findFirst()
                .orElse(null);
    }

    private Long findCampaignId(List<FundingCampaign> campaigns, String keyword) {
        String kw = keyword.toLowerCase(Locale.ROOT);
        return campaigns.stream()
                .filter(c -> c.getTitle() != null && c.getTitle().toLowerCase(Locale.ROOT).contains(kw))
                .map(FundingCampaign::getId)
                .findFirst()
                .orElse(null);
    }
}
