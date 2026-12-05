import { render, screen } from "@testing-library/react";
import { getPaymentStatus } from "../api/client";
import PaymentResult from "./PaymentResult";

jest.mock("../api/client", () => ({
  getPaymentStatus: jest.fn(),
}));

describe("PaymentResult", () => {
  afterEach(() => {
    jest.clearAllMocks();
    window.history.replaceState({}, "", "/");
  });

  it("announces confirmed success without requiring a trip id", () => {
    window.history.replaceState({}, "", "/payment-result?status=success");

    render(<PaymentResult navigate={() => {}} />);

    expect(screen.getByRole("heading", { name: "Thanh toán thành công" }).textContent)
      .toBe("Thanh toán thành công");
    expect(screen.getByText("Giao dịch đã được VNPay xác nhận.").textContent)
      .toBe("Giao dịch đã được VNPay xác nhận.");
  });

  it("shows a neutral message when success is not confirmed", () => {
    window.history.replaceState({}, "", "/payment-result");

    render(<PaymentResult navigate={() => {}} />);

    expect(screen.getByRole("heading", { name: "Thanh toán chưa được xác nhận" }).textContent)
      .toBe("Thanh toán chưa được xác nhận");
    expect(screen.getByText("SwiftRide chưa thể xác nhận thanh toán. Vui lòng kiểm tra lại sau.").textContent)
      .toBe("SwiftRide chưa thể xác nhận thanh toán. Vui lòng kiểm tra lại sau.");
  });

  it("reports a captured payment that needs review instead of showing it as unconfirmed", async () => {
    window.history.replaceState({}, "", "/payment-result?status=processing&tripId=trip-1");
    getPaymentStatus.mockResolvedValue({ status: "REQUIRES_REVIEW" });

    render(<PaymentResult navigate={() => {}} />);

    expect(await screen.findByRole("heading", { name: "Thanh toán đã nhận, cần rà soát" })).toBeTruthy();
    expect(screen.getByText("VNPay đã xác nhận giao dịch. SwiftRide đang rà soát thanh toán.")).toBeTruthy();
  });

  it("uses the VNPay review result without making another status request", () => {
    window.history.replaceState({}, "", "/payment-result?status=review&tripId=trip-1");

    render(<PaymentResult navigate={() => {}} />);

    expect(screen.getByRole("heading", { name: "Thanh toán đã nhận, cần rà soát" })).toBeTruthy();
    expect(getPaymentStatus).not.toHaveBeenCalled();
  });
});
