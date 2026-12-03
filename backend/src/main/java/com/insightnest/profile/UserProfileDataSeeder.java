package com.insightnest.profile;

import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

/**
 * Idempotently seeds universal scholarly UserProfile records for demo accounts
 * across all 5 stakeholder roles (Learner, Faculty, Funder, University Rep, Admin).
 */
@Component
@Order(110)
public class UserProfileDataSeeder implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(UserProfileDataSeeder.class);

    private final UserRepository userRepository;
    private final UserProfileRepository userProfileRepository;

    public UserProfileDataSeeder(UserRepository userRepository,
                                 UserProfileRepository userProfileRepository) {
        this.userRepository = userRepository;
        this.userProfileRepository = userProfileRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        int seeded = 0;
        seeded += seedIfMissing("nusrat.jahan@insightnest.com", p -> {
            p.setAcademicTitle("MSc Research Candidate");
            p.setInstitution("Bangladesh University of Engineering and Technology (BUET)");
            p.setDepartment("Department of Computer Science and Engineering");
            p.setOrcidId("0000-0002-4189-3201");
            p.setGoogleScholarUrl("https://scholar.google.com/citations?user=nusrat_jahan_cse");
            p.setGithubUrl("https://github.com/nusrat-jahan-ml");
            p.setLinkedInUrl("https://linkedin.com/in/nusrat-jahan-research");
            p.setAcceptingStudents(false);
            p.setHIndex(3);
            p.setCitationsCount(48);
            p.setBio("Graduate researcher working on low-resource scientific NLP, hydrological forecasting, and reproducible evaluation benchmarks.");
        });

        seeded += seedIfMissing("farhan.rahman@insightnest.com", p -> {
            p.setAcademicTitle("Professor & Principal Investigator");
            p.setInstitution("Bangladesh University of Engineering and Technology (BUET)");
            p.setDepartment("Department of Civil & Water Resources Engineering");
            p.setOrcidId("0000-0001-8422-6159");
            p.setGoogleScholarUrl("https://scholar.google.com/citations?user=farhan_rahman_buet");
            p.setGithubUrl("https://github.com/buet-climate-intelligence");
            p.setWebsiteUrl("https://climate-lab.buet.ac.bd");
            p.setLinkedInUrl("https://linkedin.com/in/farhan-rahman-hydrology");
            p.setAcceptingStudents(true);
            p.setIntakeNote("Accepting 2 PhD / MSc scholars for Fall 2027 in hydrological ML and IoT river telemetry.");
            p.setOfficeHours("Tue & Thu 14:00-15:30 BST (Civil Bldg 412 / Zoom)");
            p.setHIndex(29);
            p.setCitationsCount(3140);
            p.setBio("Director of the Climate Intelligence Lab focusing on physics-guided flood forecasting, open LoRaWAN river sensing, and Bengal Delta adaptation.");
        });

        seeded += seedIfMissing("sabina.yasmin@insightnest.com", p -> {
            p.setAcademicTitle("Associate Professor");
            p.setInstitution("BRAC University");
            p.setDepartment("Urban Studies Centre & Public Health");
            p.setOrcidId("0000-0002-9104-7732");
            p.setGoogleScholarUrl("https://scholar.google.com/citations?user=sabina_yasmin_bracu");
            p.setWebsiteUrl("https://urban-studies.bracu.ac.bd");
            p.setAcceptingStudents(true);
            p.setIntakeNote("Accepting 1 MSc / Research Assistant for Dhaka micro-climate and maternal heat exposure studies.");
            p.setOfficeHours("Mon & Wed 15:00-16:30 BST (Merul Badda Campus)");
            p.setHIndex(21);
            p.setCitationsCount(1890);
            p.setBio("Epidemiologist and urban climate scientist investigating indoor heat exposure, cool-roof interventions, and equitable urban health systems.");
        });

        seeded += seedIfMissing("anisur.chowdhury@insightnest.com", p -> {
            p.setAcademicTitle("Professor of Environmental Engineering");
            p.setInstitution("University of Dhaka");
            p.setDepartment("Clean Water Materials Lab");
            p.setOrcidId("0000-0001-6539-4410");
            p.setGoogleScholarUrl("https://scholar.google.com/citations?user=anisur_chowdhury_du");
            p.setAcceptingStudents(true);
            p.setIntakeNote("Accepting 2 graduate researchers in ceramic adsorption media and rural groundwater chemistry.");
            p.setOfficeHours("Sun & Tue 11:00-12:30 BST (Curzon Hall 208)");
            p.setHIndex(26);
            p.setCitationsCount(2760);
            p.setBio("Materials chemist designing affordable clay-biochar arsenic filtration cartridges and sustainable groundwater remediation systems.");
        });

        seeded += seedIfMissing("tasnim.ferdous@insightnest.com", p -> {
            p.setAcademicTitle("Associate Professor of Computer Science");
            p.setInstitution("Shahjalal University of Science and Technology (SUST)");
            p.setDepartment("Language Technology Lab");
            p.setOrcidId("0000-0002-5408-1927");
            p.setGoogleScholarUrl("https://scholar.google.com/citations?user=tasnim_ferdous_sust");
            p.setGithubUrl("https://github.com/sust-langtech-lab");
            p.setAcceptingStudents(true);
            p.setIntakeNote("Accepting 2 BSc/MSc thesis scholars on Bangla academic NLP and multilingual citation verification.");
            p.setOfficeHours("Mon & Thu 13:30-15:00 BST (IICT 304)");
            p.setHIndex(18);
            p.setCitationsCount(1420);
            p.setBio("Lead investigator on open Bangla NLP corpora, code-switched educational dialogue systems, and grounded retrieval benchmarks.");
        });

        seeded += seedIfMissing("nazneen.sultana@insightnest.com", p -> {
            p.setAcademicTitle("Assistant Professor");
            p.setInstitution("North South University");
            p.setDepartment("Privacy & Distributed AI Group");
            p.setOrcidId("0000-0003-1182-6405");
            p.setGithubUrl("https://github.com/nsu-private-edge-ai");
            p.setAcceptingStudents(true);
            p.setIntakeNote("Accepting 1 MSc student in differentially private federated learning for rural clinical devices.");
            p.setOfficeHours("Tue 16:00-17:30 BST (SAC 912)");
            p.setHIndex(14);
            p.setCitationsCount(920);
            p.setBio("Researcher in quantized edge inference, Renyi differential privacy, and offline clinical decision support.");
        });

        seeded += seedIfMissing("kamrul.mazumder@insightnest.com", p -> {
            p.setAcademicTitle("Principal Scientist");
            p.setInstitution("Khulna Agricultural Research Consortium");
            p.setDepartment("Delta Crop Resilience Lab");
            p.setOrcidId("0000-0002-7741-5083");
            p.setAcceptingStudents(false);
            p.setIntakeNote("Currently at capacity for Spring 2027; open to collaborative datasets and visiting scholars.");
            p.setOfficeHours("Wed 11:00-12:30 BST");
            p.setHIndex(19);
            p.setCitationsCount(1580);
            p.setBio("Agronomist specializing in coastal salinity tolerance, multispectral drone phenotyping, and participatory smallholder trials.");
        });

        seeded += seedIfMissing("funder.demo@insightnest.com", p -> {
            p.setAcademicTitle("Program Director, Open Science Grants");
            p.setInstitution("Bengal Delta Science Foundation");
            p.setDepartment("Climate & Translational Research Philanthropy");
            p.setOrcidId("0000-0003-2714-889X");
            p.setWebsiteUrl("https://bengaldeltascience.org");
            p.setLinkedInUrl("https://linkedin.com/in/arif-chowdhury-grants");
            p.setOfficeHours("Wed 10:00-12:00 BST (Grantmaker Office Hours)");
            p.setFunderOrganization("Bengal Delta Science Foundation");
            p.setFunderFocusAreas("Hydrological telemetry, clean water engineering, low-resource Bangla NLP, urban heat resilience, reproducible open science");
            p.setFunderTicketRange("$2,500 - $25,000");
            p.setBio("Directing milestone-based translational micro-grants and lab sponsorships prioritizing verifiable open protocols and South Asian climate resilience.");
        });

        seeded += seedIfMissing("rep.demo@insightnest.com", p -> {
            p.setAcademicTitle("Graduate Admissions Representative");
            p.setInstitution("Bangladesh University of Engineering and Technology");
            p.setDepartment("Office of Graduate Studies & International Relations");
            p.setWebsiteUrl("https://www.buet.ac.bd");
            p.setOfficeHours("Sun-Thu 10:00-16:00 BST (Admissions Desk)");
            p.setBio("Managing graduate programme listings, fellowship nominations, and applicant dossier reviews for BUET.");
        });

        seeded += seedIfMissing("ayesha.siddika@insightnest.com", p -> {
            p.setAcademicTitle("Senior Admissions Officer");
            p.setInstitution("BRAC University");
            p.setDepartment("Office of Postgraduate Admissions");
            p.setWebsiteUrl("https://www.bracu.ac.bd");
            p.setOfficeHours("Sun-Thu 09:30-15:30 BST");
            p.setBio("Coordinating postgraduate admissions, interdisciplinary scholarships, and international applicant inquiries at BRAC University.");
        });

        seeded += seedIfMissing("admin@insightnest.com", p -> {
            p.setAcademicTitle("Platform Governance Lead");
            p.setInstitution("InsightNest Academic Council");
            p.setDepartment("Editorial & Institutional Operations");
            p.setOrcidId("0000-0002-1825-0097");
            p.setOfficeHours("Mon-Fri 09:00-17:00 UTC");
            p.setBio("Overseeing academic catalogue verification, venue curation, disclosure auditing, and community governance.");
        });

        if (seeded > 0) {
            log.info("UserProfileDataSeeder seeded {} scholarly user profile(s).", seeded);
        }
    }

    private int seedIfMissing(String email, java.util.function.Consumer<UserProfile> populator) {
        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) {
            return 0;
        }
        User user = userOpt.get();
        if (userProfileRepository.findByUser(user).isPresent()) {
            return 0;
        }
        UserProfile profile = new UserProfile();
        profile.setUser(user);
        populator.accept(profile);
        userProfileRepository.save(profile);
        return 1;
    }
}
