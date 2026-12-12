package com.insightnest.config;

import com.insightnest.user.UserDetailsServiceImpl;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ApiAbuseGuardFilter apiAbuseGuardFilter;
    private final UserDetailsServiceImpl userDetailsService;
    private final List<String> allowedOrigins;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          UserDetailsServiceImpl userDetailsService,
                          List<String> allowedOrigins) {
        this(jwtAuthenticationFilter, new ApiAbuseGuardFilter(), userDetailsService, allowedOrigins);
    }

    @Autowired
    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
                          ApiAbuseGuardFilter apiAbuseGuardFilter,
                          UserDetailsServiceImpl userDetailsService,
                          @Value("${app.cors.allowed-origins:http://localhost:5173,http://127.0.0.1:5173,https://insightnest-app.vercel.app}") List<String> allowedOrigins) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.apiAbuseGuardFilter = apiAbuseGuardFilter != null ? apiAbuseGuardFilter : new ApiAbuseGuardFilter();
        this.userDetailsService = userDetailsService;
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .headers(headers -> headers
                        .contentTypeOptions(Customizer.withDefaults())
                        .frameOptions(frame -> frame.sameOrigin())
                        .referrerPolicy(referrer -> referrer
                                .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .addHeaderWriter(new StaticHeadersWriter(
                                "Permissions-Policy", "geolocation=(), microphone=(), camera=()")))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/v1/auth/**", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/bootstrap").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/v1/universities/**",
                                "/api/v1/programs/**",
                                "/api/v1/scholarships/**",
                                "/api/v1/research/**",
                                "/api/v1/resources/**",
                                "/api/v1/forums/**",
                                "/api/v1/webinars/**",
                                "/api/v1/faqs/**",
                                "/api/v1/discovery/**",
                                "/api/v1/faculty",
                                "/api/v1/faculty/*",
                                "/api/v1/funding/campaigns/**",
                                "/api/v1/blogs/**",
                                "/api/v1/community/network",
                                "/api/v1/community/users/*/network",
                                "/api/v1/users/*/public",
                                "/api/v1/publishing/venues/**",
                                "/api/v1/ml/vector-status",
                                "/api/v1/ml/similar/**",
                                "/api/v1/ml/clusters").permitAll()
                        .requestMatchers(HttpMethod.POST,
                                "/api/v1/contact",
                                "/api/v1/publishing/match",
                                "/api/v1/publishing/assist",
                                "/api/v1/agent/counsellor",
                                "/api/v1/ml/classify-text",
                                "/api/v1/ml/admission-readiness").permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(handling -> handling
                        .authenticationEntryPoint((request, response, ex) ->
                                writeError(request, response, HttpServletResponse.SC_UNAUTHORIZED,
                                        "Unauthorized", "Authentication required"))
                        .accessDeniedHandler((request, response, ex) ->
                                writeError(request, response, HttpServletResponse.SC_FORBIDDEN,
                                        "Forbidden", "You do not have permission to perform this action")))
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(apiAbuseGuardFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    private void writeError(HttpServletRequest request, HttpServletResponse response,
                            int status, String error, String message) throws IOException {
        ApiAbuseGuardFilter.applyBaselineSecurityHeaders(response);
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"timestamp\":\"" + Instant.now() + "\",\"status\":" + status
                + ",\"error\":\"" + ApiAbuseGuardFilter.escapeJson(error)
                + "\",\"message\":\"" + ApiAbuseGuardFilter.escapeJson(message)
                + "\",\"path\":\"" + ApiAbuseGuardFilter.escapeJson(request.getRequestURI()) + "\"}");
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder());
        return provider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        List<String> originPatterns = (allowedOrigins == null ? List.<String>of() : allowedOrigins).stream()
                .filter(Objects::nonNull)
                .flatMap(entry -> Arrays.stream(entry.split(",")))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .toList();
        if (originPatterns.isEmpty()) {
            originPatterns = List.of("http://localhost:5173", "http://127.0.0.1:5173", "https://insightnest-app.vercel.app");
        }
        configuration.setAllowedOriginPatterns(originPatterns);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setExposedHeaders(List.of("Content-Disposition", "Retry-After"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
