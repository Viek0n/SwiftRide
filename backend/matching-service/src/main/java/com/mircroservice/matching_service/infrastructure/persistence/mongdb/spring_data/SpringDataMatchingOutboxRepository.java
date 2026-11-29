package com.mircroservice.matching_service.infrastructure.persistence.mongdb.spring_data;

import java.util.List;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingOutboxDocument;

public interface SpringDataMatchingOutboxRepository
        extends MongoRepository<MatchingOutboxDocument, String> {
    List<MatchingOutboxDocument> findTop100ByStatusOrderByCreatedAtAsc(String status);
}
