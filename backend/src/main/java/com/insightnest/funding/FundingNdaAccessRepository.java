package com.insightnest.funding;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FundingNdaAccessRepository extends JpaRepository<FundingNdaAccess, Long> {

    boolean existsByCampaignIdAndUserId(Long campaignId, Long userId);

    Optional<FundingNdaAccess> findByCampaignIdAndUserId(Long campaignId, Long userId);

    @EntityGraph(attributePaths = {"campaign", "campaign.researcher"}, type = EntityGraph.EntityGraphType.LOAD)
    List<FundingNdaAccess> findByUserIdOrderByAcceptedAtDesc(Long userId);
}
