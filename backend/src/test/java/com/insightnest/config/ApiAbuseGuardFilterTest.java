package com.insightnest.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class ApiAbuseGuardFilterTest {

    @Test
    void spoofedLeftmostXForwardedForCannotBypassRateLimitingBehindTrustedProxy() throws Exception {
        ApiAbuseGuardFilter filter = new ApiAbuseGuardFilter(2, 60_000L);

        // Attacker at 203.0.113.42 rotates spoofed leftmost XFF IPs behind proxy 10.0.0.5
        String[] spoofedHeaders = {
                "198.51.100.1, 203.0.113.42",
                "198.51.100.2, 203.0.113.42",
                "198.51.100.3, 203.0.113.42"
        };

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/blogs");
            req.setRemoteAddr("10.0.0.5");
            req.addHeader("X-Forwarded-For", spoofedHeaders[i]);
            MockHttpServletResponse res = new MockHttpServletResponse();

            filter.doFilter(req, res, new MockFilterChain());
            assertEquals(200, res.getStatus(), "Request " + (i + 1) + " should be allowed");
        }

        // 3rd mutation with yet another spoofed leftmost IP must still hit 429 for 203.0.113.42
        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/v1/blogs");
        blockedReq.setRemoteAddr("10.0.0.5");
        blockedReq.addHeader("X-Forwarded-For", spoofedHeaders[2]);
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();

        filter.doFilter(blockedReq, blockedRes, new MockFilterChain());
        assertEquals(429, blockedRes.getStatus());
        assertNotNull(blockedRes.getHeader("Retry-After"));

        // A genuinely different external client behind the same proxy still gets its own quota
        MockHttpServletRequest otherClientReq = new MockHttpServletRequest("POST", "/api/v1/blogs");
        otherClientReq.setRemoteAddr("10.0.0.5");
        otherClientReq.addHeader("X-Forwarded-For", "198.51.100.99, 203.0.113.77");
        MockHttpServletResponse otherClientRes = new MockHttpServletResponse();

        filter.doFilter(otherClientReq, otherClientRes, new MockFilterChain());
        assertEquals(200, otherClientRes.getStatus());
    }

    @Test
    void multiHopTrustedProxyChainResolvesRightmostNonPrivateIp() throws Exception {
        ApiAbuseGuardFilter filter = new ApiAbuseGuardFilter(1, 60_000L);

        MockHttpServletRequest req1 = new MockHttpServletRequest("POST", "/api/v1/contact");
        req1.setRemoteAddr("127.0.0.1");
        req1.addHeader("X-Forwarded-For", "1.1.1.1, 203.0.113.55, 10.20.0.3");
        MockHttpServletResponse res1 = new MockHttpServletResponse();
        filter.doFilter(req1, res1, new MockFilterChain());
        assertEquals(200, res1.getStatus());

        // Same client 203.0.113.55 with different spoofed leftmost IP and different internal proxy hop
        MockHttpServletRequest req2 = new MockHttpServletRequest("POST", "/api/v1/contact");
        req2.setRemoteAddr("127.0.0.1");
        req2.addHeader("X-Forwarded-For", "8.8.8.8, 203.0.113.55, 172.16.0.4");
        MockHttpServletResponse res2 = new MockHttpServletResponse();
        filter.doFilter(req2, res2, new MockFilterChain());
        assertEquals(429, res2.getStatus());
    }

    @Test
    void untrustedDirectClientCannotSpoofXForwardedForAndAuthEndpointsRemainSpared() throws Exception {
        ApiAbuseGuardFilter filter = new ApiAbuseGuardFilter(1, 60_000L);

        MockHttpServletRequest direct1 = new MockHttpServletRequest("POST", "/api/v1/blogs");
        direct1.setRemoteAddr("203.0.113.88");
        direct1.addHeader("X-Forwarded-For", "198.51.100.10");
        MockHttpServletResponse res1 = new MockHttpServletResponse();
        filter.doFilter(direct1, res1, new MockFilterChain());
        assertEquals(200, res1.getStatus());

        MockHttpServletRequest direct2 = new MockHttpServletRequest("POST", "/api/v1/blogs");
        direct2.setRemoteAddr("203.0.113.88");
        direct2.addHeader("X-Forwarded-For", "198.51.100.20");
        MockHttpServletResponse res2 = new MockHttpServletResponse();
        filter.doFilter(direct2, res2, new MockFilterChain());
        assertEquals(429, res2.getStatus());

        // Auth endpoints and GET requests remain spared even from the rate-limited IP
        MockHttpServletRequest authReq = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        authReq.setRemoteAddr("203.0.113.88");
        MockHttpServletResponse authRes = new MockHttpServletResponse();
        filter.doFilter(authReq, authRes, new MockFilterChain());
        assertEquals(200, authRes.getStatus());

        MockHttpServletRequest getReq = new MockHttpServletRequest("GET", "/api/v1/blogs");
        getReq.setRemoteAddr("203.0.113.88");
        MockHttpServletResponse getRes = new MockHttpServletResponse();
        filter.doFilter(getReq, getRes, new MockFilterChain());
        assertEquals(200, getRes.getStatus());
    }
}
