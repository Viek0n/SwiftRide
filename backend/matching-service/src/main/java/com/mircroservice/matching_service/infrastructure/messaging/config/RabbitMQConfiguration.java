package com.mircroservice.matching_service.infrastructure.messaging.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.core.DirectExchange;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.amqp.support.converter.JacksonJsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;

@Configuration
public class RabbitMQConfiguration {

    public static final String EXCHANGE = "swiftride.events";
    public static final String TRIP_EXCHANGE = "trip.exchange";
    public static final String TRIP_CONFIRMED_QUEUE = "matching.trip.confirmed";
    public static final String TRIP_COMPLETED_QUEUE = "matching.trip.completed";
    public static final String OFFER_EVENTS_EXCHANGE = "matching.exchange";

    public static final String MATCHING_QUEUE =
            "matching.trip.requested";

    @Bean
    public MessageConverter rabbitMessageConverter() {
        return new JacksonJsonMessageConverter();
    }

    @Bean
    public TopicExchange swiftrideExchange() {
        return new TopicExchange(EXCHANGE, true, false);
    }

    @Bean
    public Queue matchingQueue() {
        return new Queue(MATCHING_QUEUE, true);
    }

    @Bean
    public Binding matchingBinding(
        Queue matchingQueue,
        TopicExchange swiftrideExchange
    ) {

        return BindingBuilder
                .bind(matchingQueue)
                .to(swiftrideExchange)
                .with("trip.requested");
    }

    @Bean
    public DirectExchange tripExchange() {
        return new DirectExchange(TRIP_EXCHANGE, true, false);
    }

    @Bean
    public DirectExchange matchingEventsExchange() {
        return new DirectExchange(OFFER_EVENTS_EXCHANGE, true, false);
    }

    @Bean
    public Queue tripConfirmedQueue() {
        return new Queue(TRIP_CONFIRMED_QUEUE, true);
    }

    @Bean
    public Binding tripConfirmedBinding(Queue tripConfirmedQueue, @Qualifier("tripExchange") DirectExchange tripExchange) {
        return BindingBuilder.bind(tripConfirmedQueue).to(tripExchange).with("trip.confirmed");
    }

    @Bean
    public Queue tripCompletedQueue() {
        return new Queue(TRIP_COMPLETED_QUEUE, true);
    }

    @Bean
    public Binding tripCompletedBinding(Queue tripCompletedQueue, @Qualifier("tripExchange") DirectExchange tripExchange) {
        return BindingBuilder.bind(tripCompletedQueue).to(tripExchange).with("trip.completed");
    }

    @Bean
    public Queue offerRejectedQueue() { return new Queue("matching.offer.rejected", true); }

    @Bean
    public Queue offerExpiredQueue() { return new Queue("matching.offer.expired", true); }

    @Bean
    public Queue offerAcceptedQueue() { return new Queue("matching.offer.accepted", true); }

    @Bean
    public Binding offerRejectedBinding(Queue offerRejectedQueue, @Qualifier("matchingEventsExchange") DirectExchange matchingEventsExchange) {
        return BindingBuilder.bind(offerRejectedQueue).to(matchingEventsExchange).with("offer.rejected");
    }

    @Bean
    public Binding offerExpiredBinding(Queue offerExpiredQueue, @Qualifier("matchingEventsExchange") DirectExchange matchingEventsExchange) {
        return BindingBuilder.bind(offerExpiredQueue).to(matchingEventsExchange).with("offer.expired");
    }

    @Bean
    public Binding offerAcceptedBinding(Queue offerAcceptedQueue, @Qualifier("matchingEventsExchange") DirectExchange matchingEventsExchange) {
        return BindingBuilder.bind(offerAcceptedQueue).to(matchingEventsExchange).with("offer.accepted");
    }
}
