# SwiftRide Payment Service

The service owns one MongoDB `Bill` per trip. A bill embeds its payment attempts, balanced ledger journals, and outbox events so each state change can be saved atomically as one MongoDB document. The unique `tripId` index prevents duplicate bills; optimistic locking protects concurrent updates.

## Flow

1. Consume `TripCompleted` from RabbitMQ and create a pending bill using the amount fixed by Matching Service and persisted by Trip Service.
2. The rider starts a VNPay checkout. Repeating a request with the same idempotency key returns the same attempt and URL. A different attempt is allowed only after the previous attempt has a definitive failure.
3. Verify the signed VNPay IPN, merchant code, amount, and currency. A successful capture appends a balanced ledger journal and a `PaymentSettled` outbox event in the bill document.
4. Publish the outbox event to RabbitMQ. Delivery is at-least-once; Trip Service consumers must deduplicate by `eventId`.

The browser return endpoint only redirects to the configured web app. It does not settle a payment; the rider app polls the payment status endpoint while the IPN is being processed. Checkout returns to the rider app in the same browser tab so the authenticated session remains available to the status page.

## HTTP endpoints

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/payments/{tripId}/checkout` | Create or resume a VNPay checkout attempt |
| `GET` | `/payments/{tripId}` | Read payment status for the trip |
| `GET` | `/payments/vnpay/ipn` | Receive VNPay server notification |
| `GET` | `/payments/vnpay/return` | Redirect the browser to the configured web return URL |

Rider endpoints derive the rider identity from the authenticated JWT subject. Checkout also requires `Idempotency-Key` (8–120 characters). The API Gateway validates and forwards the bearer token, and direct public access to this service should remain blocked.

## RabbitMQ contract

When `RABBITMQ_ENABLED=true`, the service declares the durable `trip.exchange` direct exchange and consumes:

- Routing key: `trip.completed`
- Queue: `RIDE_COMPLETED_QUEUE` (default `payment.trip.completed`)
- Payload:

```json
{
  "tripId": "trip-id",
  "riderId": "rider-id",
  "amount": 42000,
  "currency": "VND",
  "quoteId": "matching-quote-id",
  "occurredAt": "2026-11-13T03:00:00Z"
}
```

After capture, `PaymentSettled` is published with an `eventId`, trip/rider IDs, amount, currency, gateway transaction ID, and occurrence time. Failed messages are sent to the queue's `.dlq`; this version does not automatically retry messages.

Trip Service publishes the completed-trip event and consumes the `payment.succeed` event to mark a trip paid.

## Configuration

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | Payment database URI (default `mongodb://localhost:27017/swiftride_payment`) |
| `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET` | VNPay merchant credentials |
| `VNPAY_PAYMENT_URL` | VNPay checkout endpoint (defaults to sandbox) |
| `VNPAY_RETURN_URL` | Browser-return URL through the API Gateway; set this to a publicly reachable HTTPS URL when testing VNPay |
| `WEB_RETURN_URL` | Rider web-app return URL |
| `RABBITMQ_ENABLED` | Enable event consumption and outbox publishing (default `false`) |
| `RABBITMQ_HOST`, `RABBITMQ_PORT`, `RABBITMQ_USERNAME`, `RABBITMQ_PASSWORD` | RabbitMQ connection |

Set `VNPAY_TMN_CODE` and `VNPAY_HASH_SECRET` to the sandbox merchant credentials. In the VNPay sandbox merchant settings, configure the IPN URL as `<public-api-gateway-url>/payments/vnpay/ipn`. The local default return URL uses the API Gateway at `http://localhost:8080`; it is suitable only when the browser runs on the same machine and is not reachable by VNPay's servers. For an end-to-end sandbox test, expose the gateway through an HTTPS tunnel or deploy it publicly, then set `VNPAY_RETURN_URL` and the merchant IPN URL to that public address.

This version has no COD, no automatic charge retry, no rider-attempt cap or payment expiry policy, no driver/platform payout split, and no refund execution. A second successful capture is journaled as payable-to-customer and marked `REQUIRES_REVIEW`; it is not automatically refunded.
