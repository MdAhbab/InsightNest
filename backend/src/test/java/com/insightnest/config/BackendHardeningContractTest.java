package com.insightnest.config;

import com.insightnest.auth.AuthController;
import com.insightnest.auth.dto.RefreshRequest;
import com.insightnest.community.CommunityDataSeeder;
import com.insightnest.faculty.FacultyDataSeeder;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingDataSeeder;
import com.insightnest.funding.FundingDisclosureService;
import com.insightnest.funding.FundingLabUpdateRepository;
import com.insightnest.funding.FundingNdaAccessRepository;
import com.insightnest.funding.FundingPledgeRepository;
import com.insightnest.notification.NotificationController;
import com.insightnest.publishing.PublishingDataSeeder;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.saved.SavedItemController;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.seed.GlobalAcademicAtlasSeeder;
import com.insightnest.subscription.PersonaAndPriorityDataSeeder;
import com.insightnest.user.RefreshToken;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserController;
import com.insightnest.user.UserDetailsServiceImpl;
import com.insightnest.user.UserRepository;
import com.insightnest.user.dto.PasswordChangeRequest;
import jakarta.persistence.Column;
import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.cors.CorsConfiguration;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class BackendHardeningContractTest {

    @Test
    void applicationYamlParsesCleanlyWithCorsShowcaseEmbeddingsAndOptionalEnvImport() throws Exception {
        YamlPropertySourceLoader loader = new YamlPropertySourceLoader();
        List<PropertySource<?>> sources = loader.load("application", new ClassPathResource("application.yml"));
        assertEquals(1, sources.size());
        PropertySource<?> props = sources.get(0);

        assertEquals("optional:file:.env[.properties]", props.getProperty("spring.config.import"));
        assertEquals("${SHOWCASE_AUTH_ENABLED:true}", props.getProperty("app.showcase-auth.enabled"));
        assertEquals("${AGENT_EMBEDDINGS_LIVE_API:false}", props.getProperty("agent.embeddings.live-api"));

        String corsDefault = String.valueOf(props.getProperty("app.cors.allowed-origins"));
        assertTrue(corsDefault.contains("https://insightnest-app.vercel.app"),
                "CORS default must include https://insightnest-app.vercel.app");

        SecurityConfig fallbackConfig = new SecurityConfig(
                mock(JwtAuthenticationFilter.class),
                new ApiAbuseGuardFilter(),
                mock(UserDetailsServiceImpl.class),
                List.of()
        );
        CorsConfiguration cors = fallbackConfig.corsConfigurationSource()
                .getCorsConfiguration(new MockHttpServletRequest("GET", "/api/v1/universities"));
        assertNotNull(cors);
        assertNotNull(cors.getAllowedOriginPatterns());
        assertTrue(cors.getAllowedOriginPatterns().contains("https://insightnest-app.vercel.app"),
                "SecurityConfig fallback CORS origins must include https://insightnest-app.vercel.app");
    }

    @Test
    void seedersDeclareFreshBootSafeDependencyOrder() {
        assertEquals(5, orderOf(DemoFunderSeeder.class));
        assertEquals(20, orderOf(GlobalAcademicAtlasSeeder.class));
        assertEquals(25, orderOf(PersonaAndPriorityDataSeeder.class));
        assertEquals(35, orderOf(FundingDataSeeder.class));
        assertEquals(40, orderOf(CommunityDataSeeder.class));
        assertEquals(50, orderOf(PublishingDataSeeder.class));
        assertEquals(100, orderOf(FacultyDataSeeder.class));
    }

    @Test
    void fundingDataSeederSeedsFlagshipCampaignsAfterAtlasCampaignsAndIsIdempotent() {
        FundingCampaignRepository campaignRepo = mock(FundingCampaignRepository.class);
        FundingPledgeRepository pledgeRepo = mock(FundingPledgeRepository.class);
        FundingLabUpdateRepository labUpdateRepo = mock(FundingLabUpdateRepository.class);
        FundingNdaAccessRepository ndaRepo = mock(FundingNdaAccessRepository.class);
        SavedItemRepository savedRepo = mock(SavedItemRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        ResearchProjectRepository projectRepo = mock(ResearchProjectRepository.class);
        FundingDisclosureService disclosureService = mock(FundingDisclosureService.class);

        List<FundingCampaign> store = new ArrayList<>();
        AtomicLong seq = new AtomicLong(100L);

        // Simulate Atlas seeder (@Order(20)) having already populated atlas campaigns
        FundingCampaign atlasCampaign = new FundingCampaign();
        ReflectionTestUtils.setField(atlasCampaign, "id", 1L);
        atlasCampaign.setTitle("Atlas Pre-Seeded Robotics Campaign");
        store.add(atlasCampaign);

        User farhan = new User();
        ReflectionTestUtils.setField(farhan, "id", 10L);
        farhan.setEmail("farhan.rahman@insightnest.com");
        farhan.setFullName("Prof. Dr. Farhan Rahman");
        farhan.setRoles(Set.of(Role.FACULTY));

        User nusrat = new User();
        ReflectionTestUtils.setField(nusrat, "id", 11L);
        nusrat.setEmail("nusrat.jahan@insightnest.com");
        nusrat.setFullName("Nusrat Jahan");
        nusrat.setRoles(Set.of(Role.LEARNER));

        when(campaignRepo.findAll()).thenAnswer(inv -> new ArrayList<>(store));
        when(campaignRepo.save(any(FundingCampaign.class))).thenAnswer(inv -> {
            FundingCampaign c = inv.getArgument(0);
            if (c.getId() == null) {
                ReflectionTestUtils.setField(c, "id", seq.getAndIncrement());
                store.add(c);
            }
            return c;
        });
        when(userRepo.findAll()).thenReturn(List.of(farhan, nusrat));
        when(userRepo.findByEmail(DemoFunderSeeder.DEMO_FUNDER_EMAIL)).thenReturn(Optional.empty());
        when(projectRepo.findAll()).thenReturn(List.of());

        FundingDataSeeder seeder = new FundingDataSeeder(
                campaignRepo, pledgeRepo, labUpdateRepo, ndaRepo, savedRepo, userRepo, projectRepo, disclosureService);

        seeder.run();
        assertEquals(7, store.size(), "6 flagship campaigns must be seeded alongside existing atlas campaign");

        // Second run must insert 0 duplicates
        seeder.run();
        assertEquals(7, store.size(), "FundingDataSeeder must be idempotent on re-run");
    }

    @Test
    void voidEndpointsDeclareNoContentAndRefreshTokenColumnAllows512Chars() throws Exception {
        assertNoContent(SavedItemController.class.getMethod("delete", Long.class));
        assertNoContent(NotificationController.class.getMethod("markAllRead"));
        assertNoContent(UserController.class.getMethod("changePassword", PasswordChangeRequest.class));
        assertNoContent(AuthController.class.getMethod("logout", RefreshRequest.class));

        Field tokenField = RefreshToken.class.getDeclaredField("token");
        Column column = tokenField.getAnnotation(Column.class);
        assertNotNull(column);
        assertEquals(512, column.length());
    }

    private static int orderOf(Class<?> clazz) {
        Order order = clazz.getAnnotation(Order.class);
        assertNotNull(order, clazz.getSimpleName() + " must declare @Order");
        return order.value();
    }

    private static void assertNoContent(Method method) {
        ResponseStatus status = method.getAnnotation(ResponseStatus.class);
        assertNotNull(status, method.getName() + " must declare @ResponseStatus");
        assertEquals(HttpStatus.NO_CONTENT, status.value());
    }
}
