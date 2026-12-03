package com.insightnest.funding;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FundingLabUpdateRepository extends JpaRepository<FundingLabUpdate, Long> {

    @EntityGraph(attributePaths = {"author"}, type = EntityGraph.EntityGraphType.LOAD)
    List<FundingLabUpdate> findByCampaignIdOrderByCreatedAtDesc(Long campaignId);

    long countByCampaignId(Long campaignId);
}
