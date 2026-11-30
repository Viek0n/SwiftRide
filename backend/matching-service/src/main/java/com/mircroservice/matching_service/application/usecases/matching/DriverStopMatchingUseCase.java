package com.mircroservice.matching_service.application.usecases.matching;

import org.springframework.stereotype.Service;

import com.mircroservice.matching_service.domain.entities.ActiveDriver;
import com.mircroservice.matching_service.domain.repositories.ActiveDriverRepository;

@Service
public class DriverStopMatchingUseCase {
    private final ActiveDriverRepository activeDriverRepository;

    public DriverStopMatchingUseCase(ActiveDriverRepository activeDriverRepository) {
        this.activeDriverRepository = activeDriverRepository;
    }

    public Boolean execute(String userId) {
        ActiveDriver activeDriver = activeDriverRepository.findByUserId(userId).orElseThrow(
            () -> new IllegalArgumentException("Không tìm thấy trạng thái tài xế"));

        activeDriver.goOnline();
        return activeDriverRepository.updateStatus(userId, activeDriver.getActiveStage());
    }
}
