package com.insightnest.funding;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FundingNdaAccessRepository extends JpaRepository<FundingNdaAccess, Long> {

    boolean existsByCampaignIdAndUserId(Long campaignId, Long userId);

    Optional<FundingNdaAccess> findByCampaignIdAndUserId(Long campaignId, Long userId);
}
