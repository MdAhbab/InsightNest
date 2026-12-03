package com.insightnest.discovery;

import com.insightnest.discovery.dto.DiscoverySearchResponse;
import com.insightnest.discovery.dto.UniversityRecommendationsDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/discovery")
public class DiscoveryController {

    private final DiscoveryService discoveryService;

    public DiscoveryController(DiscoveryService discoveryService) {
        this.discoveryService = discoveryService;
    }

    @GetMapping("/search")
    public DiscoverySearchResponse search(
            @RequestParam(name = "q", required = false, defaultValue = "") String q,
            @RequestParam(name = "type", required = false, defaultValue = "ALL") String type,
            @RequestParam(name = "limit", required = false, defaultValue = "36") Integer limit,
            @RequestParam(name = "offset", required = false, defaultValue = "0") Integer offset
    ) {
        return discoveryService.search(q, type, limit, offset);
    }

    @GetMapping("/universities/{id}/recommendations")
    public UniversityRecommendationsDto universityRecommendations(@PathVariable("id") Long id) {
        return discoveryService.getUniversityRecommendations(id);
    }
}
