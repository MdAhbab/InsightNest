package com.insightnest.scholarship;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ScholarshipRepository extends JpaRepository<Scholarship, Long>, JpaSpecificationExecutor<Scholarship> {

    @Query("select distinct s.region from Scholarship s where s.region is not null and s.archived = false order by s.region")
    List<String> findDistinctRegions();

    @Query("select distinct s.level from Scholarship s where s.level is not null and s.archived = false order by s.level")
    List<String> findDistinctLevels();

    @Query("select distinct s.currency from Scholarship s where s.currency is not null and s.archived = false order by s.currency")
    List<String> findDistinctCurrencies();
}
