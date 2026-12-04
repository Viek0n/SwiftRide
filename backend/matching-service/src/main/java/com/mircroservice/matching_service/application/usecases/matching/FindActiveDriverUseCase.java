package com.mircroservice.matching_service.application.usecases.matching;

import java.util.Optional;

import org.springframework.stereotype.Service;

import com.mircroservice.matching_service.domain.entities.ActiveDriver;
import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;

@Service
public class FindActiveDriverUseCase {
    private final ActiveDriverRepository activeDriverRepository;

    public FindActiveDriverUseCase(ActiveDriverRepository activeDriverRepository) {
        this.activeDriverRepository = activeDriverRepository;
    }

    public Optional<ActiveDriver> execute(String userId) {
        return activeDriverRepository.findByUserId(userId);
    }
}
