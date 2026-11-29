package com.mircroservice.trip_service.infrastructure.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.amqp.support.converter.JacksonJsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;

@Configuration
public class RabbitMQConfig {

    public static final String TRIP_EXCHANGE = "trip.exchange";
    public static final String MATCHING_EXCHANGE = "matching.exchange";
    public static final String TRIP_MATCHING_FAILED_QUEUE = "trip.matching.failed";
    public static final String TRIP_DRIVER_ACCEPTED_QUEUE = "trip.driver.accepted";
    public static final String TRIP_DRIVER_FOUND_QUEUE = "trip.driver.found";
    public static final String TRIP_PAYMENT_SETTLED_QUEUE = "trip.payment.settled";

    public static final String TRIP_CONFIRMED_QUEUE ="trip.confirmed.queue";

    public static final String TRIP_CONFIRMED_ROUTING_KEY = "trip.confirmed";

    @Bean
    public MessageConverter rabbitMessageConverter() {
        return new JacksonJsonMessageConverter();
    }

    @Bean
    public DirectExchange tripExchange() {
        return new DirectExchange(TRIP_EXCHANGE, true, false);
    }

    @Bean
    public Queue tripConfirmedQueue() {
        return new Queue(TRIP_CONFIRMED_QUEUE, true);
    }

    @Bean
    public Binding tripConfirmedBinding(
            Queue tripConfirmedQueue,
            @Qualifier("tripExchange") DirectExchange tripExchange) {

        return BindingBuilder
                .bind(tripConfirmedQueue)
                .to(tripExchange)
                .with(TRIP_CONFIRMED_ROUTING_KEY);
    }

    @Bean
    public DirectExchange matchingExchange() {
        return new DirectExchange(MATCHING_EXCHANGE, true, false);
    }

    @Bean
    public Queue tripMatchingFailedQueue() {
        return new Queue(TRIP_MATCHING_FAILED_QUEUE, true);
    }

    @Bean
    public Binding tripMatchingFailedBinding(Queue tripMatchingFailedQueue, @Qualifier("matchingExchange") DirectExchange matchingExchange) {
        return BindingBuilder.bind(tripMatchingFailedQueue).to(matchingExchange).with("matching.failed");
    }

    @Bean
    public Queue tripDriverAcceptedQueue() {
        return new Queue(TRIP_DRIVER_ACCEPTED_QUEUE, true);
    }

    @Bean
    public Binding tripDriverAcceptedBinding(Queue tripDriverAcceptedQueue, @Qualifier("matchingExchange") DirectExchange matchingExchange) {
        return BindingBuilder.bind(tripDriverAcceptedQueue).to(matchingExchange).with("driver.accepted");
    }

    @Bean
    public Queue tripDriverFoundQueue() {
        return new Queue(TRIP_DRIVER_FOUND_QUEUE, true);
    }

    @Bean
    public Binding tripDriverFoundBinding(Queue tripDriverFoundQueue, @Qualifier("matchingExchange") DirectExchange matchingExchange) {
        return BindingBuilder.bind(tripDriverFoundQueue).to(matchingExchange).with("matching.driverfound");
    }

    @Bean
    public Queue tripPaymentSettledQueue() { return new Queue(TRIP_PAYMENT_SETTLED_QUEUE, true); }

    @Bean
    public Binding tripPaymentSettledBinding(Queue tripPaymentSettledQueue, @Qualifier("tripExchange") DirectExchange tripExchange) {
        return BindingBuilder.bind(tripPaymentSettledQueue).to(tripExchange).with("payment.settled");
    }
}
