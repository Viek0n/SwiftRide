package com.mircroservice.matching_service.infrastructure.persistence.mongdb.repositories;

import java.util.List;

import org.springframework.stereotype.Repository;

import com.mircroservice.matching_service.domain.repositories.MatchingOutboxRepository;
import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingOutboxDocument;
import com.mircroservice.matching_service.infrastructure.persistence.mongdb.spring_data.SpringDataMatchingOutboxRepository;

import lombok.RequiredArgsConstructor;

@Repository
@RequiredArgsConstructor
public class MatchingOutboxMongoRepository implements MatchingOutboxRepository {
    private final SpringDataMatchingOutboxRepository repository;

    @Override
    public MatchingOutboxDocument save(MatchingOutboxDocument event) {
        return repository.save(event);
    }

    @Override
    public List<MatchingOutboxDocument> findTop100ByStatusOrderByCreatedAtAsc(String status) {
        return repository.findTop100ByStatusOrderByCreatedAtAsc(status);
    }
}
