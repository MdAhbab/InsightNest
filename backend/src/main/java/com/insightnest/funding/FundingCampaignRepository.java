package com.insightnest.funding;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FundingCampaignRepository extends JpaRepository<FundingCampaign, Long> {

    @Override
    @EntityGraph(attributePaths = {"researcher", "linkedProject"}, type = EntityGraph.EntityGraphType.LOAD)
    List<FundingCampaign> findAll();

    @Override
    @EntityGraph(attributePaths = {"researcher", "linkedProject"}, type = EntityGraph.EntityGraphType.LOAD)
    Optional<FundingCampaign> findById(Long id);
}
