package com.mircroservice.payment_service.infrastructure.messaging;

import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.mircroservice.payment_service.application.dto.RideCompletedEvent;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment;

// Nhận sự kiện chuyến đi hoàn tất từ RabbitMQ để gọi tạo bill
@Component
@ConditionalOnProperty(name = "swift-ride.messaging.rabbitmq.enabled", havingValue = "true")
public class RideCompletedListener {
    private final ProcessPayment paymentService;

    public RideCompletedListener(ProcessPayment paymentService) {
        this.paymentService = paymentService;
    }

    @RabbitListener(queues = "${swift-ride.messaging.ride-completed-queue}")
    public void onRideCompleted(RideCompletedEvent event) {
        paymentService.registerCompletedRide(event);
    }
}
