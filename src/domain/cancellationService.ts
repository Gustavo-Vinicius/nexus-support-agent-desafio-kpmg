import type { OrdersRepository } from "../infra/orders/ordersRepository.js";
import { OrderAccessDeniedError, OrderService } from "./orderService.js";
import type { CancellationResult, Order } from "./types.js";

export class CancellationNotAllowedError extends Error {
  constructor(orderId: string, reason: string) {
    super(`Cancelamento do pedido ${orderId} não permitido: ${reason}`);
    this.name = "CancellationNotAllowedError";
  }
}

export class CancellationService {
  private readonly orderService: OrderService;

  constructor(private readonly orders: OrdersRepository) {
    this.orderService = new OrderService(orders);
  }

  canCancel(order: Order): { ok: true } | { ok: false; reason: string } {
    if (order.status === "canceled") {
      return { ok: false, reason: "pedido já cancelado" };
    }
    if (order.status === "delivered") {
      return { ok: false, reason: "pedido já entregue" };
    }
    if (!order.canCancel) {
      return { ok: false, reason: "pedido marcado como não cancelável" };
    }
    if (order.cancellationRequestedAt) {
      return { ok: false, reason: "cancelamento já solicitado" };
    }
    return { ok: true };
  }

  /**
   * Valida posse e elegibilidade antes de pedir confirmação ao cliente.
   * Lança OrderAccessDeniedError / CancellationNotAllowedError se inválido.
   */
  checkEligibility(customerId: string, orderId: string): void {
    const order = this.orderService.getOwnedOrder(customerId, orderId);
    const eligibility = this.canCancel(order);
    if (!eligibility.ok) {
      throw new CancellationNotAllowedError(orderId, eligibility.reason);
    }
  }

  /** Registra solicitação após confirmação determinística (não é o LLM quem autoriza). */
  requestCancellation(
    customerId: string,
    orderId: string,
    now = new Date(),
  ): CancellationResult {
    this.checkEligibility(customerId, orderId);
    const order = this.orderService.getOwnedOrder(customerId, orderId);

    const recordedAt = now.toISOString();
    const updated: Order = {
      ...order,
      status: "canceled",
      canCancel: false,
      cancellationRequestedAt: recordedAt,
    };
    this.orders.save(updated);

    return { orderId, status: updated.status, recordedAt };
  }
}

export { OrderAccessDeniedError };
