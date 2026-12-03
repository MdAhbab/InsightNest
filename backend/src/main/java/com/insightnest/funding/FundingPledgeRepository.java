package com.insightnest.funding;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FundingPledgeRepository extends JpaRepository<FundingPledge, Long> {

    @EntityGraph(attributePaths = {"funder"}, type = EntityGraph.EntityGraphType.LOAD)
    List<FundingPledge> findTop20ByCampaignIdOrderByCreatedAtDesc(Long campaignId);

    @EntityGraph(attributePaths = {"campaign", "campaign.researcher"}, type = EntityGraph.EntityGraphType.LOAD)
    List<FundingPledge> findByFunderIdOrderByCreatedAtDesc(Long funderId);

    long countByCampaignId(Long campaignId);
}
