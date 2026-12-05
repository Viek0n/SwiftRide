import { render, screen } from "@testing-library/react";
import PaymentResult from "./PaymentResult";

describe("PaymentResult", () => {
  afterEach(() => {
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
});
